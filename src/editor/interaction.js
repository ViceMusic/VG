(() => {
'use strict';
const {newEdge,newNode}=globalThis.VG['vg-reader'];
const {layout,contains,descendants,worldToLocal,screenToWorld,nearestAnchor,anchorPoint,distance,endpointPoint,routePoints,initialSubEdges,clamp}=globalThis.VG['geometry'];
const {clientPoint}=globalThis.VG['viewport'];
const {svg}=globalThis.VG['svg-exporter'];
const SNAP_RADIUS_PX=5;
const TOUCH_HANDLE_RADIUS_PX=18;
function createInteraction({canvas,store,getSelection,setSelection,getTool,draw,sync,openText}){
  let active,space=false,dropParent,lastClick;
  const graph=()=>store.graph;
  const view=()=>graph().canvas.viewport;
  const world=e=>screenToWorld(clientPoint(canvas,e),view());
  const snap=p=>{
    const {snap,size}=graph().canvas.grid;
    return snap?{x:Math.round(p.x/size)*size,y:Math.round(p.y/size)*size}:p;
  };
  const parentAt=(scene,p,excluded=new Set())=>[...scene.ordered].reverse().find(n=>!excluded.has(n.id)&&!n.flags.locked&&n.flags.allowChildren&&contains(scene.box(n),p));
  function addNode(color,p,parentPoint=p,allowNest=true){
    const scene=layout(graph()),parent=allowNest?parentAt(scene,parentPoint):null;
    const n=newNode(snap(worldToLocal(p,parent?scene.box(parent):null)),color);
    n.parentId=parent?.id??null;
    setSelection(new Set([n.id]),false);
    store.edit(g=>g.nodes.push(n));
  }
  function endpoint(scene,p,type,{nodeId,exclude}={}){
    const ordered=nodeId?[scene.byId.get(nodeId)].filter(Boolean):[...scene.ordered].reverse();
    const radius=SNAP_RADIUS_PX/view().zoom;
    let best=null,nearest=Infinity;
    function consider(node,anchor,portId=null){
      const d=distance(p,anchorPoint(scene.box(node),anchor));
      if(d>radius||d>=nearest)return;
      best={nodeId:node.id,portId,anchor};nearest=d;
    }
    for(const n of ordered){
      if(n.id===exclude)continue;
      if(!n.ports.length)consider(n,nearestAnchor(scene.box(n),p));
      for(const port of n.ports){
        if(port.type===type)consider(n,{side:port.side,offset:port.offset},port.id);
      }
    }
    return best;
  }
  function connectionCandidate(drag,p){
    const type=drag.end==='source'?'output':'input';
    const scene=layout(graph());
    const candidate=endpoint(scene,p,type,{exclude:drag.fixed.nodeId});
    if(!drag.edge)return candidate;
    const original=drag.edge[drag.end];
    const box=scene.box(scene.byId.get(original.nodeId));
    const anchor=nearestAnchor(box,p);
    const ownDistance=distance(p,anchorPoint(box,anchor));
    if(candidate&&(ownDistance>SNAP_RADIUS_PX/view().zoom||distance(p,endpointPoint(scene,candidate))<=ownDistance)){
      if(candidate.nodeId===original.nodeId&&original.anchorId)candidate.anchorId=original.anchorId;
      return candidate;
    }
    if(ownDistance>SNAP_RADIUS_PX/view().zoom)return null;
    return {...original,portId:null,anchor};
  }
  const bounds=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)});
  function overlay(scene,group){
    const parent=active?.parent??dropParent;
    if(parent&&scene.boxes.has(parent)){
      const {x,y,width,height}=scene.boxes.get(parent);
      group.append(svg('rect',{x,y,width,height,rx:8,class:'drop-target'}));
    }
    if(active?.type==='box')group.append(svg('rect',{...bounds(active.start,active.point),class:'marquee'}));
    if(active?.type==='edge'){
      const fixed=endpointPoint(scene,active.fixed);
      const moving=active.candidate?endpointPoint(scene,active.candidate)
        : active.edge?endpointPoint(scene,active.edge[active.end]):active.point;
      const [source,target]=active.end==='source'?[moving,fixed]:[fixed,moving];
      const points=routePoints(source,target,active.edge??(active.kind==='orthogonal'?{subEdges:initialSubEdges()}:null));
      const d=points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
      group.append(svg('path',{d,class:'connection-preview'}));
      if(active.candidate)group.append(svg('circle',{cx:moving.x,cy:moving.y,r:SNAP_RADIUS_PX/view().zoom,class:'connection-snap'}));
    }
  }
  const onControl=e=>Boolean(e.target.closest('.view-tools'));
  function touchHandle(e){
    let nearest=TOUCH_HANDLE_RADIUS_PX,best;
    for(const handle of canvas.querySelectorAll('[data-end][data-edge],[data-segment][data-edge]')){
      const rect=handle.getBoundingClientRect();
      const gap=Math.hypot(e.clientX-(rect.left+rect.width/2),e.clientY-(rect.top+rect.height/2));
      if(gap>nearest||(gap===nearest&&best))continue;
      nearest=gap;best=handle.dataset;
    }
    return best;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(active||onControl(e)||![0,1].includes(e.button))return;
    canvas.focus({preventScroll:true});
    const p=world(e),s=clientPoint(canvas,e),kind=getTool(),scene=layout(graph());
    const nearby=e.pointerType==='touch'&&kind!=='pan'?touchHandle(e):null;
    const target=nearby??e.target.closest('[data-node],[data-edge],[data-resize]')?.dataset??{};
    if(e.button===1||space||kind==='pan'){
      active={type:'pan',screen:s,origin:{...view()}};canvas.classList.add('panning');
    }else if(target.segment!==undefined){
      const edge=graph().edges.find(item=>item.id===target.edge);
      const index=Number(target.segment),segment=edge.subEdges[index];
      const end=index===0?'source':index===edge.subEdges.length-1?'target':null;
      const endpoint=end?edge[end]:null;
      const node=endpoint?scene.byId.get(endpoint.nodeId):null;
      const port=node?.ports.find(port=>port.id===endpoint.portId);
      const anchor=port?{side:port.side,offset:port.offset}:endpoint?.anchor;
      active={type:'segment',edge,segment,end,anchor,original:endpoint,box:node?scene.box(node):null,
        start:p,position:segment.position,before:store.snapshot()};
    }else if(target.end){
      const edge=graph().edges.find(item=>item.id===target.edge);
      active={type:'edge',edge,end:target.end,fixed:edge[target.end==='source'?'target':'source'],start:p,point:p};
    }else if(target.port||(kind!=='select'&&target.node)){
      const port=scene.byId.get(target.node)?.ports.find(item=>item.id===target.port);
      const end=port?.type==='input'?'source':'target';
      const fixed=port
        ? {nodeId:target.node,portId:port.id,anchor:{side:port.side,offset:port.offset}}
        : endpoint(scene,p,'output',{nodeId:target.node});
      if(fixed)active={type:'edge',end,fixed,point:p,kind:kind==='select'?'arrow':kind};
    }else if(target.resize){
      const n=scene.byId.get(target.resize);
      active={type:'resize',n,start:p,size:{...n.size},before:store.snapshot()};
    }else if(target.edge||target.node){
      const key=target.edge??target.node;
      const selection=new Set(e.shiftKey||getSelection().has(key)?getSelection():[]);
      const toggledOff=e.shiftKey&&selection.has(key);
      if(toggledOff)selection.delete(key);
      else selection.add(key);
      setSelection(selection);
      if(target.node&&!toggledOff&&!scene.byId.get(key).flags.locked){
        const nodes=[...selection].map(k=>scene.byId.get(k)).filter(n=>{
          if(!n||n.flags.locked)return false;
          for(let p=n.parentId;p;p=scene.byId.get(p).parentId)if(selection.has(p)&&!scene.byId.get(p).flags.locked)return false;
          return true;
        });
        active={type:'move',start:p,screen:s,before:store.snapshot(),nodes:nodes.map(n=>({n,box:{...scene.box(n)},parentId:n.parentId})),excluded:descendants(graph(),nodes.map(n=>n.id)),key};
      }
    }else if(kind==='select'){
      const initial=new Set(e.shiftKey?getSelection():[]);
      if(!e.shiftKey)setSelection(initial);
      active={type:'box',start:p,point:p,initial};
    }
    if(active){active.pointer=e.pointerId;canvas.setPointerCapture(e.pointerId);e.preventDefault();}
  });
  function moveSegment(drag,p){
    const horizontal=drag.segment.route==='H';
    const delta=horizontal?p.y-drag.start.y:p.x-drag.start.x;
    if(!drag.end){
      drag.segment.position=drag.position+delta;
      return;
    }
    const verticalSide=['left','right'].includes(drag.anchor.side);
    if(horizontal!==verticalSide)return;
    const offset=clamp(drag.anchor.offset+delta/(horizontal?drag.box.height:drag.box.width),0,1);
    drag.edge[drag.end]=offset===drag.anchor.offset?drag.original
      : {...drag.original,portId:null,anchor:{side:drag.anchor.side,offset}};
  }
  function update(e){
    const p=world(e),screen=clientPoint(canvas,e),a=active;
    if(a.type==='pan'){
      view().x=a.origin.x+screen.x-a.screen.x;view().y=a.origin.y+screen.y-a.screen.y;
    }else if(a.type==='box')a.point=p;
    else if(a.type==='segment')moveSegment(a,p);
    else if(a.type==='edge'){
      a.point=p;a.candidate=connectionCandidate(a,p);
    }else if(a.type==='resize'){
      const size=snap({x:a.size.width+p.x-a.start.x,y:a.size.height+p.y-a.start.y});
      a.n.size.width=Math.max(28,size.x);a.n.size.height=Math.max(24,size.y);
    }else if(a.type==='move'&&(a.moved||distance(screen,a.screen)>3)){
      a.moved=true;
      const scene=layout(graph()),dx=p.x-a.start.x,dy=p.y-a.start.y;
      const origin=a.nodes.find(({n})=>n.id===a.key)??a.nodes[0];
      const adjusted=snap({x:origin.box.x+dx,y:origin.box.y+dy});
      const delta={x:adjusted.x-origin.box.x,y:adjusted.y-origin.box.y};
      for(const {n,box,parentId} of a.nodes)n.position=worldToLocal({x:box.x+delta.x,y:box.y+delta.y},parentId?scene.box(scene.byId.get(parentId)):null);
      a.parent=parentAt(scene,p,a.excluded)?.id;
    }
    draw();
  }
  canvas.addEventListener('pointermove',e=>{if(active?.pointer===e.pointerId)update(e);});
  canvas.addEventListener('pointerup',e=>{
    if(active?.pointer!==e.pointerId)return;
    const a=active;active=null;
    if(a.type==='edge')a.candidate=a.edge&&distance(a.start,world(e))<1/view().zoom?null:connectionCandidate(a,world(e));
    canvas.classList.remove('panning');
    if(a.type==='move'&&a.moved){
      const scene=layout(graph()),parent=a.parent?scene.box(scene.byId.get(a.parent)):null;
      for(const {n} of a.nodes){
        const b=scene.box(n);
        n.position=worldToLocal(b,parent);n.parentId=a.parent??null;
      }
      store.commit(a.before);
    }else if(a.type==='move'){
      const now=performance.now();
      if(!e.shiftKey&&lastClick?.id===a.key&&now-lastClick.time<420&&distance(a.screen,lastClick.screen)<6){
        lastClick=null;openText(a.key);
      }else lastClick={id:a.key,time:now,screen:a.screen};
    }else if(a.type==='segment'){
      moveSegment(a,world(e));store.commit(a.before);
    }else if(a.type==='resize')store.commit(a.before);
    else if(a.type==='pan')sync(false);
    else if(a.type==='box'){
      const area=bounds(a.start,a.point),scene=layout(graph()),selected=a.initial;
      if(area.width&&area.height)for(const n of scene.ordered){
        const b=scene.box(n);
        if(contains(area,b)&&contains(area,{x:b.x+b.width,y:b.y+b.height}))selected.add(n.id);
      }
      setSelection(selected);
    }else if(a.type==='edge'&&a.candidate){
      if(a.edge)store.edit(()=>{a.edge[a.end]=a.candidate;});
      else {
        const edge=newEdge(a.end==='source'?a.candidate:a.fixed,a.end==='target'?a.candidate:a.fixed,a.kind);
        if(a.kind==='orthogonal')edge.subEdges=initialSubEdges();
        setSelection(new Set([edge.id]),false);
        store.edit(g=>g.edges.push(edge));
      }
    }
    draw();
  });
  function cancel(){
    if(!active)return false;
    const a=active;active=null;canvas.classList.remove('panning');
    if(canvas.hasPointerCapture(a.pointer))canvas.releasePointerCapture(a.pointer);
    if(a.before)store.cancel(a.before);
    if(a.type==='pan')Object.assign(view(),a.origin);
    draw();
    return true;
  }
  canvas.addEventListener('pointercancel',e=>{if(active?.pointer===e.pointerId)cancel();});
  canvas.addEventListener('lostpointercapture',e=>{if(e.target===canvas&&active?.pointer===e.pointerId)cancel();});
  canvas.addEventListener('dragover',e=>{
    if(!e.dataTransfer.types.includes('application/x-vg-module'))return;
    e.preventDefault();e.dataTransfer.dropEffect='copy';
    dropParent=parentAt(layout(graph()),world(e))?.id;draw();
  });
  canvas.addEventListener('dragleave',e=>{
    if(e.relatedTarget&&canvas.contains(e.relatedTarget))return;
    if(dropParent){dropParent=null;draw();}
  });
  canvas.addEventListener('drop',e=>{
    const value=e.dataTransfer.getData('application/x-vg-module');
    if(value==='')return;
    e.preventDefault();dropParent=null;
    const p=world(e);addNode(Number(value),{x:p.x-90,y:p.y-28},p);
  });
  return {addNode,overlay,cancel,setSpace(value){space=value;canvas.classList.toggle('space',value);},get active(){return Boolean(active);}};
}
globalThis.VG['interaction'] = {createInteraction};
})();
