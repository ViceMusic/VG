(() => {
'use strict';
const {newGraph,palette}=globalThis.VG['vg-reader'];
const {readProject,writeProject}=globalThis.VG['project-protocol'];
const {createStore,removeSelection,copySelection,pasteSelection}=globalThis.VG['graph-store'];
const {screenToWorld,clamp}=globalThis.VG['geometry'];
const {renderScene,exportVGToSVG,paint}=globalThis.VG['svg-exporter'];
const {showProperties}=globalThis.VG['property-panel'];
const {createInteraction}=globalThis.VG['interaction'];
const {clientPoint,center,fitView,zoomAt}=globalThis.VG['viewport'];
const {download,filename,projectFiles,rasterize,storageKey}=globalThis.VG['storage'];

const $=id=>document.getElementById(id);
const canvas=$('canvas'),world=$('world'),properties=$('properties');
let selected=new Set(),tool='select',clipboard,pasteCount=0,noticeTimer,textId;
let baseline='',initial,initialFit=false,recoveryError='';
const fingerprint=graph=>{
  const project=writeProject(graph);
  const {updatedAt,...metadata}=project.metadata;
  const {viewport,...canvas}=project.canvas;
  return JSON.stringify({...project,metadata,canvas},(_,value)=>{
    if(!value||typeof value!=='object'||Array.isArray(value))return value;
    return Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]]));
  });
};
function notice(message){
  const el=$('notice');el.textContent=message;el.hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{el.hidden=true;},5000);
}
try{
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved){initial=readProject(saved.graph);baseline=saved.graph.blocks?saved.baseline??fingerprint(initial):fingerprint(initial);}
}catch{recoveryError='The recovery copy could not be read.';}
if(!initial){
  try{
    initial=readProject(globalThis.VG.example);initialFit=true;
  }catch{initial=newGraph();}
  baseline=fingerprint(initial);
}
const store=createStore(initial,()=>sync(rebuildProperties));
const files=projectFiles(status=>{$('recovery').textContent=status;});
let rebuildProperties=true;
const dirty=()=>fingerprint(store.graph)!==baseline;
function edit(fn,rebuild=true){
  rebuildProperties=rebuild;
  try{if(!store.edit(fn)&&rebuild)inspect();}
  finally{rebuildProperties=true;}
}
const setSelection=(value,render=true)=>{
  selected=value;
  if(render){inspect();draw();}
};
const interaction=createInteraction({canvas,store,getSelection:()=>selected,setSelection,getTool:()=>tool,draw,sync,openText});
function draw(){
  const graph=store.graph,{grid,viewport:v}=graph.canvas;
  world.setAttribute('transform','translate('+v.x+' '+v.y+') scale('+v.zoom+')');
  const step=Math.max(1,grid.size*v.zoom);
  // Keep the grid legible at low magnification by displaying a coarser subdivision.
  const spacing=step*Math.max(1,2**Math.ceil(Math.log2(10/step)));
  canvas.style.backgroundColor=paint(graph.canvas.background,'#fff');
  const color=paint(grid.color,'#e2e8f0');
  canvas.style.backgroundImage=grid.visible?'radial-gradient(circle at 1px 1px, '+color+' 1px, transparent 1.25px)':'none';
  canvas.style.backgroundSize=spacing+'px '+spacing+'px';
  canvas.style.backgroundPosition=v.x%spacing-1+'px '+(v.y%spacing-1)+'px';
  const rendered=renderScene(graph,{interactive:true,selection:selected});
  interaction.overlay(rendered.scene,rendered.overlay);
  world.replaceChildren(rendered.root);
  $('reset-view').textContent=Math.round(v.zoom*100)+'%';
  $('empty').hidden=Boolean(rendered.scene.ordered.length);
  $('counts').textContent=graph.nodes.length+' modules · '+graph.edges.length+' connections'+(selected.size?' · '+selected.size+' selected':'');
  return rendered.extent;
}
function inspect(){
  showProperties(properties,store.graph,selected,{edit,remove,duplicate});
}
function sync(panel=true){
  const graph=store.graph;
  const ids=new Set([...graph.nodes,...graph.edges].map(x=>x.id));
  selected=new Set([...selected].filter(id=>ids.has(id)));
  if(document.activeElement!==$('graph-name'))$('graph-name').value=graph.metadata.name;
  $('undo').disabled=!store.canUndo;$('redo').disabled=!store.canRedo;
  $('grid').checked=graph.canvas.grid.visible;$('snap').checked=graph.canvas.grid.snap;
  $('dirty').hidden=!dirty();
  draw();if(panel)inspect();
  files.queue(writeProject(graph),baseline);
}
function pickTool(value){
  tool=value;canvas.dataset.tool=tool;
  for(const b of document.querySelectorAll('[data-tool]:is(button)'))b.setAttribute('aria-pressed',b.dataset.tool===tool);
}
for(const button of document.querySelectorAll('button[data-tool]'))button.onclick=()=>pickTool(button.dataset.tool);
for(const [i,[name,fill,stroke]] of palette.entries()){
  const button=document.createElement('button'),swatch=document.createElement('span');
  swatch.className='swatch';swatch.style.background=fill;swatch.style.borderColor=stroke;
  button.append(swatch,name);button.draggable=true;
  button.ondragstart=e=>{e.dataTransfer.setData('application/x-vg-module',i);e.dataTransfer.effectAllowed='copy';};
  button.onclick=()=>{
    const p=screenToWorld(center(canvas),store.graph.canvas.viewport);
    const offset=store.graph.nodes.length%6*14;
    interaction.addNode(i,{x:p.x-90+offset,y:p.y-50+offset},p,false);
    pickTool('select');
  };
  $('palette').append(button);
}
function remove(){
  if(!selected.size)return;
  const old=selected;selected=new Set();
  edit(g=>removeSelection(g,old));
}
function copyNodes(){
  const data=copySelection(store.graph,selected);
  if(data.nodes.length){clipboard=data;pasteCount=0;notice('Modules copied');}
}
function paste(){
  if(!clipboard)return;
  edit(g=>{selected=new Set(pasteSelection(g,clipboard,24*++pasteCount));});
}
function duplicate(){
  const data=copySelection(store.graph,selected);
  if(data.nodes.length)edit(g=>{selected=new Set(pasteSelection(g,data,24));});
}
function openText(id){
  const n=store.graph.nodes.find(item=>item.id===id);
  const dialog=$('text-editor'),form=dialog.querySelector('form');
  textId=id;dialog.returnValue='';
  form.elements.title.value=n.content.title;
  form.elements.description.value=n.content.description;
  dialog.showModal();form.elements.title.select();
}
$('text-editor').onclose=()=>{
  const dialog=$('text-editor');
  if(dialog.returnValue!=='apply')return;
  const {title,description}=dialog.querySelector('form').elements;
  edit(g=>{
    const item=g.nodes.find(n=>n.id===textId);
    if(item)Object.assign(item.content,{title:title.value,description:description.value});
  });
};
function save(){
  interaction.cancel();
  const graph=store.graph;
  download(new Blob([JSON.stringify(writeProject(graph),null,2)+'\n'],{type:'application/json;charset=utf-8'}),filename(graph)+'.vg');
  baseline=fingerprint(graph);sync(false);files.flush();notice('VG project downloaded');
}
const confirmReplace=()=>!dirty()||confirm('Replace this project? Changes since the last Save VG will be discarded.');
function replace(graph){
  interaction.cancel();selected=new Set();baseline=fingerprint(graph);pickTool('select');store.replace(graph);
}
async function open(file){
  if(!file)return;
  try{
    const graph=readProject(await file.text());
    if(!confirmReplace())return;
    replace(graph);notice('Opened '+file.name);
  }catch(error){notice('Could not open '+file.name+' · '+error.message);}
}
$('graph-name').onchange=e=>{
  const name=e.target.value.trim()||'Untitled Graph';
  e.target.value=name;edit(g=>{g.metadata.name=name;},false);
};
$('new').onclick=()=>{if(confirmReplace())replace(newGraph());};
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{open(e.target.files[0]);e.target.value='';};
$('save').onclick=save;
$('undo').onclick=()=>{interaction.cancel();store.undo();};
$('redo').onclick=()=>{interaction.cancel();store.redo();};
for(const key of ['grid','snap'])$(key).onchange=e=>edit(g=>{g.canvas.grid[key==='grid'?'visible':'snap']=e.target.checked;},false);
const isFile=e=>e.dataTransfer.types.includes('Files');
window.addEventListener('dragover',e=>{if(isFile(e)){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
window.addEventListener('drop',e=>{if(isFile(e)){e.preventDefault();open(e.dataTransfer.files[0]);}});
function exportOptions(){return {background:$('background').value,padding:clamp($('padding').valueAsNumber||0,0,1000)};}
$('export-settings').onclick=()=>$('export-dialog').showModal();
$('svg-export').onclick=()=>{
  const graph=store.graph;
  try{
    download(new Blob([exportVGToSVG(graph,exportOptions())],{type:'image/svg+xml;charset=utf-8'}),filename(graph)+'.svg');
    notice('SVG downloaded');
  }catch(error){notice(error.message);}
};
$('png-export').onclick=async()=>{
  const button=$('png-export'),graph=store.graph,name=filename(graph);
  button.disabled=true;
  try{
    download(await rasterize(exportVGToSVG(graph,exportOptions()),Number($('scale').value)),name+'.png');
    notice('PNG downloaded');
  }catch(error){notice(error.message);}
  finally{button.disabled=false;}
};
function zoom(point,factor){if(!interaction.active){zoomAt(store.graph.canvas.viewport,point,factor);sync(false);}}
$('zoom-in').onclick=()=>zoom(center(canvas),1.2);
$('zoom-out').onclick=()=>zoom(center(canvas),1/1.2);
$('reset-view').onclick=()=>{Object.assign(store.graph.canvas.viewport,{x:0,y:0,zoom:1});sync(false);};
$('fit').onclick=()=>{
  const extent=draw();
  if(!store.graph.nodes.some(n=>!n.flags.hidden)){$('reset-view').click();return;}
  fitView(store.graph.canvas.viewport,canvas,extent);sync(false);
};
canvas.addEventListener('wheel',e=>{
  if(e.target.closest('.view-tools'))return;
  e.preventDefault();
  zoom(clientPoint(canvas,e),Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1),-250,250)*0.0018));
},{passive:false});
canvas.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
window.addEventListener('keydown',e=>{
  if(e.target.closest?.('input,textarea,select,[contenteditable],dialog'))return;
  const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
  if(e.code==='Space'&&!mod&&!e.target.closest?.('button')){e.preventDefault();interaction.setSpace(true);return;}
  if(key==='escape'){if(!interaction.cancel())setSelection(new Set());return;}
  if(interaction.active)return;
  if(mod&&['s','c','v','z','y','d','a'].includes(key)){
    e.preventDefault();
    if(key==='s')save();
    if(key==='c')copyNodes();
    if(key==='v')paste();
    if(key==='d')duplicate();
    if(key==='z')e.shiftKey?store.redo():store.undo();
    if(key==='y')store.redo();
    if(key==='a')setSelection(new Set(store.graph.nodes.map(n=>n.id)));
  }else if(key==='delete'||key==='backspace'){e.preventDefault();remove();}
  else if(key==='v')pickTool('select');
});
window.addEventListener('keyup',e=>{if(e.code==='Space')interaction.setSpace(false);});
window.addEventListener('blur',()=>interaction.setSpace(false));
sync();
if(initialFit)$('fit').click();
if(recoveryError)notice(recoveryError);
})();
