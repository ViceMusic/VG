(() => {
'use strict';
const {newPort,lineStyleType,setLineStyleType,sides}=globalThis.VG['vg-reader'];
const {clamp,layout,addBend,removeBend,mirrorLine}=globalThis.VG['geometry'];
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
function showProperties(root,graph,selection,{edit,remove,duplicate}){
  const scroll=root.parentElement.scrollTop;
  const opened=new Set([...root.querySelectorAll('details[open]')].map(d=>d.dataset.key));
  root.replaceChildren();
  const selected=[...graph.nodes,...graph.edges].filter(item=>selection.has(item.id));
  function button(text,action,kind){
    const control=el('button',text);control.type='button';control.onclick=action;if(kind)control.className=kind;return control;
  }
  function group(title,parent=root){
    const fieldset=el('fieldset');fieldset.append(el('legend',title));parent.append(fieldset);return fieldset;
  }
  function row(parent){
    const r=el('div');r.className='fields';parent.append(r);return r;
  }
  function field(parent,label,value,change,options={}){
    const wrapper=el('label',label);wrapper.className='field';parent.append(wrapper);
    const control=el(options.values?'select':options.type==='textarea'?'textarea':'input');
    if(options.values){
      for(const item of options.values){
        const [key,name]=Array.isArray(item)?item:[item,item];
        const option=el('option',name);option.value=key;control.append(option);
      }
    }else if(options.type==='textarea'){control.rows=3;}
    else control.type=options.type??'text';
    if(options.type==='checkbox')control.checked=value;
    else control.value=value;
    if(options.type==='number'){
      control.step=options.step??'any';
      if(options.min!==undefined)control.min=options.min;
      if(options.max!==undefined)control.max=options.max;
    }
    wrapper.append(control);
    control.onchange=()=>{
      let next=control.value;
      if(options.type==='checkbox')next=control.checked;
      if(options.type==='number'){
        next=Number.isFinite(control.valueAsNumber)?clamp(control.valueAsNumber,options.min??-Infinity,options.max??Infinity):value;
        control.value=next;
      }
      change(next);
    };
  }
  function bind(parent,label,obj,key,options){
    field(parent,label,obj[key],value=>edit(()=>{obj[key]=value;},false),options);
  }
  const number=(parent,label,obj,key,min,max)=>bind(parent,label,obj,key,{type:'number',min,max});
  const list=(parent,label,obj,key,values)=>bind(parent,label,obj,key,{values});
  function color(parent,label,obj,key){
    const r=row(parent);
    bind(r,label,obj,key);
    const picker=el('input');
    picker.type='color';picker.setAttribute('aria-label','Pick '+label);
    picker.value=/^#[\da-f]{6}$/i.test(obj[key])?obj[key]:'#334155';
    picker.onchange=()=>{r.querySelector('input').value=picker.value;edit(()=>{obj[key]=picker.value;},false);};
    r.append(picker);
  }
  function dash(parent,obj){
    field(parent,'Dash pattern',obj.strokeDasharray.join(' '),value=>{
      const nums=value.trim()?value.trim().split(/[ ,]+/).map(Number):[];
      if(nums.every(n=>Number.isFinite(n)&&n>=0))edit(()=>{obj.strokeDasharray=nums;},false);
      else edit(()=>{},true);
    });
  }
  if(!selected.length){
    root.append(el('p','Select a module or connection to edit its properties.'));
    const g=group('Project');
    bind(g,'Description',graph.metadata,'description',{type:'textarea'});
    bind(g,'Author',graph.metadata,'author');
    const grid=group('Canvas');
    color(grid,'Background',graph.canvas,'background');
    color(grid,'Grid color',graph.canvas.grid,'color');
    number(grid,'Grid size',graph.canvas.grid,'size',1,1000);
    return;
  }
  const actions=el('div');actions.className='actions';
  if(selected.some(item=>'ports'in item))actions.append(button('Duplicate',duplicate));
  actions.append(button('Delete',remove,'danger'));root.append(actions);
  if(selected.length>1){root.append(el('p',selected.length+' items selected'));return;}
  const item=selected[0];
  if('ports' in item){
    const c=item.content,s=item.style;
    const g=group('Module');
    bind(g,'Title',c,'title');bind(g,'Description',c,'description',{type:'textarea'});
    const parent=graph.nodes.find(n=>n.id===item.parentId);
    root.querySelector('fieldset').append(el('p',parent?'Inside '+(parent.content.title||'untitled module'):'Top-level module'));
    const b=group('Geometry');
    let r=row(b);number(r,'X',item.position,'x');number(r,'Y',item.position,'y');
    r=row(b);number(r,'Width',item.size,'width',1);number(r,'Height',item.size,'height',1);
    r=row(b);number(r,'Corner radius',s,'borderRadius',0);number(r,'Layer',item,'zIndex');
    const a=group('Appearance');
    color(a,'Fill',s,'fill');color(a,'Border',s,'stroke');
    r=row(a);number(r,'Border width',s,'strokeWidth',0);number(r,'Opacity',s,'opacity',0,1);
    dash(a,s);
    bind(a,'Allow nesting',item.flags,'allowChildren',{type:'checkbox'});
    for(const [key,title] of [['titleStyle','Title style'],['bodyStyle','Body style']]){
      const details=el('details');details.dataset.key=key;details.open=opened.has(key);
      details.append(el('summary',title));root.append(details);
      const t=c[key],box=group(title,details);
      bind(box,'Font family',t,'fontFamily');
      r=row(box);number(r,'Font size',t,'fontSize',1);number(r,'Weight',t,'fontWeight',100,900);
      color(box,'Text color',t,'color');
      list(box,'Align',t,'align',['left','center','right']);
    }
    const ports=group('Ports');
    const controls=el('div');controls.className='actions';
    for(const type of ['input','output'])controls.append(button('+ '+type,()=>edit(()=>item.ports.push(newPort(type)),true)));
    ports.append(controls);
    for(const p of item.ports){
      const box=el('div');box.className='port-card';ports.append(box);
      bind(box,'Label',p,'label');
      r=row(box);list(r,'Type',p,'type',['input','output']);list(r,'Side',p,'side',sides);
      number(box,'Offset (0–1)',p,'offset',0,1);
      box.append(button('Remove port',()=>edit(()=>{
        for(const e of graph.edges)for(const end of [e.source,e.target])if(end.portId===p.id){end.portId=null;end.anchor={side:p.side,offset:p.offset};}
        item.ports=item.ports.filter(port=>port.id!==p.id);
      },true),'danger'));
    }
  }else{
    const g=group('Connection'),s=item.style,l=item.label;
    bind(g,'Label',l,'text');
    const r=row(g);number(r,'Label position',l,'position',0,1);number(r,'Label offset',l,'offset');
    number(g,'Label size',l,'fontSize',1);color(g,'Label color',l,'color');
    const routing=group('Routing');
    routing.append(el('p',item.subEdges
      ? item.subEdges.map(segment=>segment.route).join(' · ')+' · '+(item.subEdges.length-1)+' bends'
      : 'Straight'));
    const routeActions=el('div');routeActions.className='actions';
    routeActions.append(button('+ Bend',()=>edit(()=>addBend(item,layout(graph)),true)));
    if(item.subEdges){
      routeActions.append(button('− Bend',()=>edit(()=>removeBend(item),true)));
      routeActions.append(button('Mirror',()=>edit(()=>mirrorLine(item,layout(graph)),true)));
      routing.append(el('p','Drag each segment midpoint to adjust its position.'));
    }
    routing.append(routeActions);
    const a=group('Appearance');
    field(a,'Line style',lineStyleType(s),value=>edit(()=>setLineStyleType(s,value),false),{
      values:[['solid','Solid'],['arrow','Arrow'],['dashed','Dashed']]
    });
    color(a,'Stroke',s,'stroke');number(a,'Width',s,'strokeWidth',0);number(a,'Opacity',s,'opacity',0,1);
    root.append(el('p','Drag a selected connection’s endpoint to reconnect it.'));
  }
  root.parentElement.scrollTop=scroll;
}
globalThis.VG['property-panel'] = {showProperties};
})();
