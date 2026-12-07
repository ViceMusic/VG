(() => {
'use strict';
const {normalizeVG,sides}=globalThis.VG['vg-reader'];
const version='0.1';
const directions=[['source','start','outputs'],['target','end','inputs']];
const check=(condition,message)=>{if(!condition)throw Error(message);};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const validId=value=>typeof value==='string'&&value.trim().length>0;
const alignment=['left','center','right'];
const lineStyles=['solid','dashed','arrow'];
function validateSubEdges(segments){
  check(Array.isArray(segments)&&segments.length>=2,'An orthogonal line requires at least two segments.');
  segments.forEach((segment,index)=>{
    check(record(segment)&&['H','V'].includes(segment.route),'Invalid orthogonal segment direction.');
    check(segment.route!==segments[index-1]?.route,'Orthogonal segment directions must alternate.');
    const endpoint=index===0||index===segments.length-1;
    check(endpoint?segment.position===null:Number.isFinite(segment.position),'Invalid orthogonal segment position.');
  });
}
function blockToNode(block,parentId,nodes,anchors,order){
  check(block.format===version&&block.type==='block'&&validId(block.id),'Invalid Block protocol record.');
  check(record(block.position)&&Number.isFinite(block.position.x)&&Number.isFinite(block.position.y),'Invalid Block position.');
  const title=block.title,p=block.parameters;
  check(record(title)&&typeof title.text==='string'&&(title.color===null||typeof title.color==='string')&&Number.isFinite(title.fontSize)&&title.fontSize>0&&alignment.includes(title.position),'Invalid Block title.');
  check(record(p)&&[p.width,p.height].every(v=>Number.isFinite(v)&&v>0)&&Number.isFinite(p.borderWidth)&&p.borderWidth>=0&&Number.isFinite(p.backgroundOpacity)&&p.backgroundOpacity>=0&&p.backgroundOpacity<=1&&[p.borderColor,p.backgroundColor,p.fontColor].every(v=>typeof v==='string')&&typeof p.shadow==='boolean','Invalid Block parameters.');
  const {editor={},...extensions}=block.extensions??{};
  const content=Array.isArray(block.content)?block.content:[];
  const isBlock=item=>item?.type==='block'&&item.format===version;
  const paragraph=content.find(item=>item?.type==='text'&&item.format===version&&typeof item.text==='string');
  const node={
    id:block.id,parentId,position:block.position,zIndex:editor.zIndex??order,
    size:{width:p.width,height:p.height},
    style:{...editor.style,fill:p.backgroundColor,stroke:p.borderColor,strokeWidth:p.borderWidth,opacity:p.backgroundOpacity},
    content:{...editor.content,title:title.text,description:paragraph?.text??'',
      titleStyle:{...editor.content?.titleStyle,fontSize:title.fontSize,color:title.color??p.fontColor,align:title.position},
      bodyStyle:{color:p.fontColor,...editor.content?.bodyStyle,...paragraph?.style}},
    flags:editor.flags,ports:editor.ports??[],data:editor.data,extensions,
    protocolBlock:{shadow:p.shadow,fontColor:p.fontColor,titleColor:title.color,emptyContent:block.content===0,
      contentOrder:content.map(item=>{
        if(item===paragraph)return {kind:'text'};
        if(isBlock(item))return {kind:'block',id:item.id};
        return {kind:'opaque',value:item};
      })}
  };
  nodes.push(node);
  for(const [, ,key] of directions){
    check(Array.isArray(block[key]),'Block inputs and outputs must be arrays.');
    for(const anchor of block[key]){
      check(record(anchor)&&[anchor.id,anchor.lineId].every(validId)&&sides.includes(anchor.side)&&Number.isFinite(anchor.position)&&anchor.position>=0&&anchor.position<=1,'Invalid Block anchor.');
      check(!anchors.has(anchor.id),'Duplicate anchor ID: '+anchor.id);
      anchors.set(anchor.id,{blockId:block.id,key,anchor,node});
    }
  }
  for(const [index,child] of content.entries()){
    if(isBlock(child))blockToNode(child,block.id,nodes,anchors,index);
  }
}
function lineToEdge(line,anchors){
  check(line?.format===version&&validId(line.id)&&['straight','orthogonal'].includes(line.type),'Invalid Line protocol record.');
  const s=line.style;
  check(record(s)&&lineStyles.includes(s.type)&&typeof s.color==='string'&&Number.isFinite(s.width)&&s.width>=0,'Invalid Line style.');
  if(line.type==='orthogonal')validateSubEdges(line.subEdges);
  else check(!Object.hasOwn(line,'subEdges'),'A straight Line cannot contain subEdges.');
  const {editor={},...extensions}=line.extensions??{};
  const edge={
    id:line.id,style:{
      stroke:s.color,strokeWidth:s.width,strokeDasharray:s.type==='dashed'?(editor.dash??[7,5]):(s.type==='arrow'?editor.dash??[]:[]),
      markerStart:editor.markerStart??'none',markerEnd:s.type==='arrow'?'arrow':'none',opacity:editor.opacity??1
    },
    label:editor.label,data:editor.data,extensions
  };
  if(line.type==='orthogonal')edge.subEdges=line.subEdges;
  for(const [name,protocolName,key] of directions){
    const end=line[protocolName], entry=anchors.get(end?.anchorId);
    check(entry&&entry.blockId===end.blockId&&entry.key===key&&entry.anchor.lineId===line.id,'Invalid anchor reference on Line '+line.id);
    const portId=entry.anchor.extensions?.editor?.portId;
    const port=entry.node.ports.find(p=>p.id===portId&&p.side===entry.anchor.side&&p.offset===entry.anchor.position);
    edge[name]={nodeId:end.blockId,portId:port?.id??null,anchorId:entry.anchor.id,anchor:{side:entry.anchor.side,offset:entry.anchor.position}};
    anchors.delete(end.anchorId);
  }
  return edge;
}
function migrateLegacyEdge(edge,scene){
  if(edge.subEdges){validateSubEdges(edge.subEdges);return;}
  if(edge.routing.type!=='polyline')return;
  const {endpointPoint}=globalThis.VG.geometry;
  const start=endpointPoint(scene,edge.source),end=endpointPoint(scene,edge.target);
  const controls=edge.routing.controlPoints;
  if(!controls.length){
    edge.subEdges=[{route:'H',position:null},{route:'V',position:(start.x+end.x)/2},{route:'H',position:null}];
    return;
  }
  // Older waypoints could be diagonal. Route through them using a horizontal leg first.
  edge.subEdges=[...controls,end].flatMap((point,index)=>[
    {route:'H',position:index===0?null:controls[index-1].y},
    {route:'V',position:point===end?null:point.x}
  ]);
}
function readProject(input){
  const raw=typeof input==='string'?JSON.parse(input.replace(/^\uFEFF/,'')):input;
  if(!record(raw)||!('blocks'in raw||'lines'in raw)){
    const graph=normalizeVG(raw);
    const scene=globalThis.VG['geometry'].layout(graph);
    for(const edge of graph.edges){
      migrateLegacyEdge(edge,scene);
      delete edge.routing;
    }
    return graph;
  }
  const {blocks,lines,...project}=raw;
  check(Array.isArray(blocks)&&Array.isArray(lines),'A VG project requires blocks and lines arrays.');
  const nodes=[],anchors=new Map();
  blocks.forEach((block,index)=>blockToNode(block,null,nodes,anchors,index));
  const edges=lines.map(line=>lineToEdge(line,anchors));
  check(!anchors.size,'A Block anchor references a missing Line endpoint.');
  const graph=normalizeVG({...project,nodes,edges});
  for(const edge of graph.edges)delete edge.routing;
  return graph;
}
function makeBlock(node){
  const s=node.style,c=node.content,t=c.titleStyle,p=node.protocolBlock;
  return {
    format:version,id:node.id,type:'block',position:node.position,
    title:{text:c.title,color:p?.titleColor===null&&t.color===p.fontColor?null:t.color,fontSize:t.fontSize,position:t.align},
    content:c.description?[{format:version,type:'text',text:c.description,style:c.bodyStyle}]:[],
    inputs:[],outputs:[],
    parameters:{borderWidth:s.strokeWidth,borderColor:s.stroke,backgroundColor:s.fill,backgroundOpacity:s.opacity,fontColor:p?.fontColor??c.bodyStyle.color,shadow:p?.shadow??false,...node.size},
    extensions:{...node.extensions,editor:{zIndex:node.zIndex,ports:node.ports,flags:node.flags,data:node.data,
      style:{borderRadius:s.borderRadius,strokeDasharray:s.strokeDasharray},
      content:{padding:c.padding,titleStyle:{fontFamily:t.fontFamily,fontWeight:t.fontWeight},bodyStyle:c.bodyStyle}}}
  };
}
function writeProject(graph){
  const {nodes,edges,...project}=graph;
  const blocks=[],byId=new Map(nodes.map(node=>[node.id,makeBlock(node)]));
  for(const node of nodes){
    const block=byId.get(node.id),parent=byId.get(node.parentId);
    (parent?parent.content:blocks).push(block);
  }
  for(const node of nodes){
    const block=byId.get(node.id);
    const order=node.protocolBlock?.contentOrder;
    if(order?.length){
      const pending=new Map(block.content.map(item=>[item.id??null,item]));
      block.content=[];
      for(const item of order){
        if(item.kind==='opaque'){block.content.push(item.value);continue;}
        const key=item.kind==='text'?null:item.id;
        if(pending.has(key)){block.content.push(pending.get(key));pending.delete(key);}
      }
      block.content.push(...pending.values());
    }
    if(node.protocolBlock?.emptyContent&&!block.content.length)block.content=0;
  }
  const used=new Set(edges.flatMap(edge=>[edge.source.anchorId,edge.target.anchorId]).filter(Boolean));
  const lines=edges.map(edge=>{
    const s=edge.style,style=s.markerEnd==='arrow'?'arrow':s.strokeDasharray.length?'dashed':'solid';
    const line={format:version,id:edge.id,type:edge.subEdges?'orthogonal':'straight',
      style:{type:style,color:s.stroke,width:s.strokeWidth},
      extensions:{...edge.extensions,editor:{label:edge.label,data:edge.data,dash:s.strokeDasharray,markerStart:s.markerStart,opacity:s.opacity}}};
    if(edge.subEdges)line.subEdges=edge.subEdges;
    for(const [name,protocolName,key] of directions){
      const end=edge[name],block=byId.get(end.nodeId);
      const port=block.extensions.editor.ports.find(p=>p.id===end.portId);
      const anchor=port??end.anchor;
      let anchorId=end.anchorId;
      if(!anchorId){
        anchorId=edge.id+'-'+protocolName;
        while(used.has(anchorId))anchorId+='-anchor';
        used.add(anchorId);
      }
      block[key].push({id:anchorId,side:anchor.side,position:anchor.offset,lineId:edge.id,...(port?{extensions:{editor:{portId:port.id}}}:{})});
      line[protocolName]={blockId:block.id,anchorId};
    }
    return line;
  });
  return {...project,blocks,lines};
}
globalThis.VG['project-protocol']={readProject,writeProject};
})();
