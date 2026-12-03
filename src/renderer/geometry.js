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
  return routePoints(endpointPoint(scene,e.source),endpointPoint(scene,e.target),e.routing);
}
function routePoints(a,b,routing) {
  if (routing?.type!=='polyline') return [a,b];
  const mid=(a.x+b.x)/2;
  return [a,...(routing.controlPoints.length?routing.controlPoints:[{x:mid,y:a.y},{x:mid,y:b.y}]),b];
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
globalThis.VG['geometry'] = {clamp, screenToWorld, worldToScreen, worldToLocal, localToWorld, layout, contains, anchorPoint, nearestAnchor, distance, endpointPoint, edgePoints, routePoints, along, descendants};
})();
