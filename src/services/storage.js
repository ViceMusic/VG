(() => {
'use strict';
const storageKey='vg-project-v1';
function download(blob,name) {
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
const filename=graph=>(graph.metadata.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,100)||'graph');
function projectFiles(onStatus) {
  let timer, pending;
  function flush(){
    clearTimeout(timer);
    if(!pending)return;
    try{localStorage.setItem(storageKey,JSON.stringify(pending));onStatus('Recovery saved');}
    catch{onStatus('Recovery unavailable');}
    pending=null;
  }
  window.addEventListener('pagehide',flush);
  return {queue(graph,baseline){pending={graph:structuredClone(graph),baseline};clearTimeout(timer);onStatus('Saving recovery…');timer=setTimeout(flush,350);},flush};
}
async function rasterize(svg,scale) {
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const img=new Image();img.src=url;await img.decode();
    const width=img.naturalWidth*scale,height=img.naturalHeight*scale;
    if(!width||!height||width>16384||height>16384||width*height>67108864)throw Error('PNG is too large. Choose a lower scale or export SVG.');
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    canvas.getContext('2d').drawImage(img,0,0,width,height);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Browser could not generate the PNG.')),'image/png'));
  }finally{URL.revokeObjectURL(url);}
}
globalThis.VG['storage'] = {storageKey, download, filename, projectFiles, rasterize};
})();
