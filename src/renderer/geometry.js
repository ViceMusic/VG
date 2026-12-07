(() => {
'use strict';
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
const screenToWorld = (p,v) => ({x:(p.x-v.x)/v.zoom,y:(p.y-v.y)/v.zoom});
const worldToScreen = (p,v) => ({x:p.x*v.zoom+v.x,y:p.y*v.zoom+v.y});
const worldToLocal = (p,parent) => ({x:p.x-(parent?.x??0),y:p.y-(parent?.y??0)});
const localToWorld = (p,parent) => ({x:p.x+(parent?.x??0),y:p.y+(parent?.y??0)});
function layout(graph) {
  const byId = new Map(graph.nodes.map(n=>[n.id,n]));
  const boxes = new Map();
  function box(n) {
    if (boxes.has(n.id)) return boxes.get(n.id);
    const parent = n.parentId ? box(byId.get(n.parentId)) : null;
    const b = {...localToWorld(n.position,parent),...n.size,hidden:n.flags.hidden||Boolean(parent?.hidden)};
    boxes.set(n.id,b);
    return b;
  }
  const children = new Map();
  for (const n of graph.nodes) {
    if (!children.has(n.parentId)) children.set(n.parentId,[]);
    children.get(n.parentId).push(n);
  }
  const ordered = [];
  function visit(parent) {
    const group = children.get(parent) ?? [];
    for (const n of group.sort((a,b)=>a.zIndex-b.zIndex)) {
      if (!box(n).hidden) {ordered.push(n); visit(n.id);}
    }
  }
  visit(null);
  return {boxes,byId,ordered,box};
}
const contains = (b,p) => p.x>=b.x && p.x<=b.x+b.width && p.y>=b.y && p.y<=b.y+b.height;
function anchorPoint(b,{side,offset}) {
  if (side==='top'||side==='bottom') return {x:b.x+b.width*offset,y:b.y+(side==='bottom'?b.height:0)};
  return {x:b.x+(side==='right'?b.width:0),y:b.y+b.height*offset};
}
function nearestAnchor(b,p) {
  const x=clamp((p.x-b.x)/b.width,0,1), y=clamp((p.y-b.y)/b.height,0,1);
  return [{side:'left',offset:y},{side:'right',offset:y},{side:'top',offset:x},{side:'bottom',offset:x}].sort((a,c)=>distance(anchorPoint(b,a),p)-distance(anchorPoint(b,c),p))[0];
}
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
function endpointPoint(scene,end) {
  const n=scene.byId.get(end.nodeId);
  return anchorPoint(scene.box(n),n.ports.find(p=>p.id===end.portId)??end.anchor);
}
function edgePoints(scene,e) {
  return routePoints(endpointPoint(scene,e.source),endpointPoint(scene,e.target),e);
}
const axis = route => route==='H'?'y':'x';
const opposite = route => route==='H'?'V':'H';
function routePoints(start,end,line) {
  if (!line?.subEdges) return [start,end];
  const segments=line.subEdges;
  const positions=segments.map(({route,position},i)=>{
    if(i===0)return start[axis(route)];
    if(i===segments.length-1)return end[axis(route)];
    return position;
  });
  const points=[start];
  for(let i=1;i<segments.length;i++){
    points.push(segments[i].route==='H'
      ? {x:positions[i-1],y:positions[i]}
      : {x:positions[i],y:positions[i-1]});
  }
  return [...points,end];
}
const initialSubEdges = () => [{route:'H',position:null},{route:'V',position:null}];
function addBend(line,scene) {
  if(!line.subEdges){line.subEdges=initialSubEdges();return;}
  const points=edgePoints(scene,line),last=line.subEdges.at(-1);
  const a=points.at(-3),b=points.at(-2),key=axis(last.route);
  last.position=(a[key]+b[key])/2+(distance(a,b)===0?20:0);
  line.subEdges.push({route:opposite(last.route),position:null});
}
function removeBend(line) {
  if(line.subEdges.length===2){delete line.subEdges;return;}
  line.subEdges.pop();
  line.subEdges.at(-1).position=null;
}
function mirrorLine(line,scene) {
  const start=endpointPoint(scene,line.source),end=endpointPoint(scene,line.target);
  for(const segment of line.subEdges){
    const from=axis(segment.route);
    segment.route=opposite(segment.route);
    if(segment.position===null)continue;
    const to=axis(segment.route);
    const span=end[from]-start[from],newSpan=end[to]-start[to];
    segment.position=span&&newSpan
      ? start[to]+(segment.position-start[from])/span*newSpan
      : (start[to]+end[to])/2+segment.position-(start[from]+end[from])/2;
  }
}
function along(points,fraction) {
  const lengths=points.slice(1).map((p,i)=>distance(points[i],p));
  let remaining=lengths.reduce((a,b)=>a+b,0)*fraction;
  for (const [i,length] of lengths.entries()) {
    if (length && remaining<=length) {
      const a=points[i],b=points[i+1],t=remaining/length;
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
    }
    remaining-=length;
  }
  return points.at(-1);
}
function descendants(graph,ids) {
  const result=new Set(ids);
  for (const n of layout(graph).ordered) if (result.has(n.parentId)) result.add(n.id);
  let size;
  do {
    size=result.size;
    for(const n of graph.nodes) if(result.has(n.parentId)) result.add(n.id);
  } while(size!==result.size);
  return result;
}
globalThis.VG['geometry'] = {clamp, screenToWorld, worldToScreen, worldToLocal, localToWorld, layout, contains, anchorPoint, nearestAnchor, distance, endpointPoint, edgePoints, routePoints, initialSubEdges, addBend, removeBend, mirrorLine, along, descendants};
})();
