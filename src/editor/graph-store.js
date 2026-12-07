(() => {
'use strict';
const {copy,id}=globalThis.VG['vg-reader'];
const {descendants,layout}=globalThis.VG['geometry'];
function createStore(initial,changed) {
  let graph=initial;
  const past=[],future=[];
  return {
    get graph(){return graph;}, get canUndo(){return past.length>0;},get canRedo(){return future.length>0;},
    replace(next){graph=next;past.length=0;future.length=0;changed();},
    snapshot(){return copy(graph);},
    commit(before){
      if (JSON.stringify(before)===JSON.stringify(graph)) return false;
      past.push(before);if(past.length>80)past.shift();
      future.length=0;graph.metadata.updatedAt=new Date().toISOString();changed();return true;
    },
    edit(fn){const before=copy(graph);fn(graph);return this.commit(before);},
    cancel(before){graph=before;changed();},
    undo(){if(past.length){const view=graph.canvas.viewport;future.push(graph);graph=past.pop();graph.canvas.viewport={...view};changed();}},
    redo(){if(future.length){const view=graph.canvas.viewport;past.push(graph);graph=future.pop();graph.canvas.viewport={...view};changed();}}
  };
}
function removeSelection(graph,selection) {
  const nodes=descendants(graph,selection);
  graph.nodes=graph.nodes.filter(n=>!nodes.has(n.id));
  graph.edges=graph.edges.filter(e=>!selection.has(e.id)&&!nodes.has(e.source.nodeId)&&!nodes.has(e.target.nodeId));
}
function copySelection(graph,selection) {
  const nodes=descendants(graph,selection),scene=layout(graph);
  return copy({nodes:graph.nodes.filter(n=>nodes.has(n.id)).map(n=>nodes.has(n.parentId)?n:{...n,parentId:null,position:{x:scene.box(n).x,y:scene.box(n).y}}),edges:graph.edges.filter(e=>nodes.has(e.source.nodeId)&&nodes.has(e.target.nodeId))});
}
function pasteSelection(graph,clipboard,offset) {
  const keys=new Map();
  for(const n of clipboard.nodes){keys.set(n.id,id());for(const p of n.ports)keys.set(p.id,id());}
  const delta={x:offset,y:offset};
  const roots=[];
  for(const n of copy(clipboard.nodes)){
    n.id=keys.get(n.id);n.parentId=keys.get(n.parentId)??null;
    for(const p of n.ports)p.id=keys.get(p.id);
    for(const entry of n.protocolBlock?.contentOrder??[])if(entry.kind==='block')entry.id=keys.get(entry.id);
    if(!n.parentId){n.position.x+=delta.x;n.position.y+=delta.y;roots.push(n.id);}
    graph.nodes.push(n);
  }
  for(const e of copy(clipboard.edges)){
    e.id=id();
    for(const end of [e.source,e.target]){
      end.nodeId=keys.get(end.nodeId);end.portId=keys.get(end.portId)??null;
      delete end.anchorId;
    }
    for(const segment of e.subEdges??[])if(segment.position!==null)segment.position+=offset;
    graph.edges.push(e);
  }
  return roots;
}
globalThis.VG['graph-store'] = {createStore, removeSelection, copySelection, pasteSelection};
})();
