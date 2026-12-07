(() => {
'use strict';
globalThis.VG = {};
const sides = ['top', 'right', 'bottom', 'left'];
const copy = value => structuredClone(value);
const id = () => globalThis.crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
const textStyle = (fontSize, fontWeight) => ({fontFamily:'sans-serif',fontSize,fontWeight,color:'#24334d',align:'left'});
function newGraph() {
  const now = new Date().toISOString();
  return {
    format: 'VG',
    schemaVersion: '1.0.0',
    metadata: {
      id: id(),
      name: 'Untitled Graph',
      description: '',
      author: '',
      createdAt: now,
      updatedAt: now,
      tags: [],
      extensions: {}
    },
    canvas: {
      background: '#ffffff',
      grid: { visible: true, size: 20, color: '#e2e8f0', snap: false },
      viewport: { x: 0, y: 0, zoom: 1 }
    },
    nodes: [],
    edges: [],
    assets: {},
    extensions: {}
  };
}
const palette = [['Blue','#e1edff','#8cacf0'],['Mint','#dcf5ea','#64b89a'],['Violet','#efe7ff','#ad96e5'],['Peach','#ffeadc','#e7a376'],['Rose','#ffe6ed','#e597ad'],['Slate','#edf0f5','#a0aec2']];
function newNode(position = {x:0,y:0}, color = 0) {
  const [,fill,stroke] = palette[color] ?? palette[0];
  return {id:id(),type:'rectangle',parentId:null,position,size:{width:180,height:100},zIndex:0,style:{fill,stroke,strokeWidth:1.5,strokeDasharray:[],borderRadius:10,opacity:1},content:{title:'New module',description:'',padding:12,titleStyle:textStyle(15,650),bodyStyle:textStyle(13,400)},ports:[],flags:{locked:false,hidden:false,allowChildren:true},data:{},extensions:{}};
}
const newPort = (type='input') => ({id:id(),type,label:type==='input'?'Input':'Output',side:type==='input'?'left':'right',offset:0.5,dataType:null,extensions:{}});
function lineStyleType(style) {
  if(style.markerEnd==='arrow')return 'arrow';
  return style.strokeDasharray.length?'dashed':'solid';
}
function setLineStyleType(style,type) {
  if(lineStyleType(style)===type)return;
  style.strokeDasharray=type==='dashed'?[7,5]:[];
  style.markerStart='none';
  style.markerEnd=type==='arrow'?'arrow':'none';
}
function newEdge(source,target,styleType='solid') {
  const style={stroke:'#60738e',strokeWidth:2,strokeDasharray:[],markerStart:'none',markerEnd:'none',opacity:1};
  setLineStyleType(style,styleType);
  return {id:id(),type:'connection',source,target,routing:{type:'straight',controlPoints:[]},style,
    label:{text:'',position:0.5,offset:0,fontSize:12,color:'#374151'},data:{},extensions:{}};
}
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);

// Fill known fields while retaining keys added by extensions or later versions.
function defaults(base, input, path) {
  if (input === undefined || base === null) return input === undefined ? base : input;
  if (object(base)) {
    if (!object(input)) throw Error(path+' must be an object.');
    const result = {...input};
    for (const [key,value] of Object.entries(base)) Object.defineProperty(result,key,{value:defaults(value,Object.hasOwn(input,key)?input[key]:undefined,path+'.'+key),enumerable:true,writable:true,configurable:true});
    return result;
  }
  if (Array.isArray(base) ? !Array.isArray(input) : typeof base !== typeof input || (typeof base==='number' && !Number.isFinite(input))) throw Error(path+' has an invalid value.');
  return input;
}
function migrateVG(input) {
  if (!object(input) || input.format !== 'VG') throw Error('Expected a VG project.');
  if (!/^1\.0\.\d+$/.test(input.schemaVersion)) throw Error('Unsupported VG version: '+input.schemaVersion);
  return input;
}
function normalizeVG(input) {
  const original = migrateVG(input);
  if (!Array.isArray(original.nodes) || !Array.isArray(original.edges)) throw Error('VG requires nodes and edges arrays.');
  const graph = defaults(newGraph(),original,'VG');
  const used = new Set();
  function unique(value) {
    if (typeof value !== 'string' || !value.trim() || used.has(value)) throw Error('Missing or duplicate ID: '+value);
    used.add(value);
  }
  function anchor(a) {
    if (!sides.includes(a.side) || a.offset<0 || a.offset>1) throw Error('Invalid anchor side or offset.');
  }
  function stroke(s) {
    if (s.strokeWidth<0 || s.opacity<0 || s.opacity>1 || s.strokeDasharray.some(n=>!Number.isFinite(n)||n<0)) throw Error('Invalid stroke or opacity.');
  }
  unique(graph.metadata.id);
  if (graph.canvas.grid.size<=0 || graph.canvas.viewport.zoom<=0) throw Error('Grid size and zoom must be positive.');
  graph.nodes = original.nodes.map(raw => {
    unique(raw?.id);
    const n = defaults(newNode(),raw,'Node '+raw.id);
    if (n.size.width<=0 || n.size.height<=0 || n.style.borderRadius<0 || n.content.padding<0 || n.content.titleStyle.fontSize<=0 || n.content.bodyStyle.fontSize<=0) throw Error('Invalid node dimensions: '+n.id);
    stroke(n.style);
    n.ports = n.ports.map(rawPort=>{
      unique(rawPort?.id);
      const p = defaults(newPort(rawPort.type),rawPort,'Port '+rawPort.id);
      anchor(p);
      if (!['input','output'].includes(p.type)) throw Error('Invalid port type.');
      return p;
    });
    return n;
  });
  const nodes = new Map(graph.nodes.map(n=>[n.id,n]));
  for (const n of graph.nodes) {
    const seen = new Set([n.id]);
    for (let p=n.parentId; p!==null; p=nodes.get(p).parentId) {
      if (!nodes.has(p) || seen.has(p)) throw Error('Missing parent or nesting cycle at '+n.id);
      seen.add(p);
    }
  }
  graph.edges = original.edges.map(raw=>{
    unique(raw?.id);
    const endpoint = {nodeId:'',portId:null,anchor:{side:'right',offset:0.5}};
    const e = defaults(newEdge(endpoint,{...endpoint,anchor:{side:'left',offset:0.5}},'arrow'),raw,'Edge '+raw.id);
    for (const end of [e.source,e.target]) {
      const n = nodes.get(end.nodeId);
      if (!n || (end.portId!==null && !n.ports.some(p=>p.id===end.portId))) throw Error('Invalid endpoint reference on '+e.id);
      anchor(end.anchor);
    }
    stroke(e.style);
    if (e.routing.controlPoints.some(p=>!Number.isFinite(p?.x)||!Number.isFinite(p?.y)) || e.label.position<0 || e.label.position>1 || e.label.fontSize<=0) throw Error('Invalid routing or label on '+e.id);
    return e;
  });
  return graph;
}
// File imports, bundled examples and browser recovery enter through this function.
function readVG(input) {
  if(globalThis.VG['project-protocol'])return globalThis.VG['project-protocol'].readProject(input);
  if (typeof input === 'string') {
    return normalizeVG(JSON.parse(input.replace(/^\uFEFF/, '')));
  }
  return normalizeVG(input);
}

globalThis.VG['vg-reader'] = {
  readVG, normalizeVG, migrateVG, newGraph, newNode, newPort, newEdge, lineStyleType, setLineStyleType, sides, palette, copy, id
};
})();
