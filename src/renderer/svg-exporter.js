(() => {
'use strict';
const {layout,anchorPoint,edgePoints,along,distance}=globalThis.VG['geometry'];
const {readProject}=globalThis.VG['project-protocol'];
const NS='http://www.w3.org/2000/svg';
function svg(tag,attributes={},value) {
  const el=document.createElementNS(NS,tag);
  for(const [key,val] of Object.entries(attributes)) el.setAttribute(key,val);
  if(value!==undefined) el.textContent=value.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,'�');
  return el;
}
const paint=(value,fallback='#334155')=>typeof value==='string' && /^(#[0-9a-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d.,%\s+-]+\))$/i.test(value)?value:fallback;
const family=value=>/^[\p{L}\p{N} ,_-]+$/u.test(value)?value:'sans-serif';
const measure=document.createElement('canvas').getContext('2d');
function width(value,style) {
  measure.font=style.fontWeight+' '+style.fontSize+'px '+family(style.fontFamily);
  return measure.measureText(value).width;
}
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
function wrap(text,max,style) {
  if(max<=0)return [];
  return text.split(/\r?\n/).flatMap(paragraph=>{
    const lines=[];
    let line='';
    for(const token of paragraph.match(/\s+|[^\s]+/gu)??[]){
      if(width(line+token,style)<=max){if(line||token.trim())line+=token;continue;}
      if(line.trimEnd())lines.push(line.trimEnd());
      line='';
      if(!token.trim())continue;
      if(width(token,style)<=max){line=token;continue;}
      const units=segmenter?Array.from(segmenter.segment(token),s=>s.segment):Array.from(token);
      for(const ch of units){
        if(line&&width(line+ch,style)>max){lines.push(line);line='';}
        line+=ch;
      }
    }
    lines.push(line.trimEnd());
    return lines;
  });
}
function textLines(group,text,b,style,y,bottom) {
  if(!text)return y;
  const align={left:'start',center:'middle',right:'end'}[style.align]??'start';
  const x=align==='middle'?b.x+b.width/2:align==='end'?b.x+b.width:b.x;
  const lineHeight=style.fontSize*1.3;
  const lines=wrap(text,b.width,style);
  const count=Math.max(0,Math.min(lines.length,Math.floor((bottom-y)/lineHeight)));
  const label=svg('text',{x,fill:paint(style.color),'font-family':family(style.fontFamily),'font-size':style.fontSize,'font-weight':style.fontWeight,'text-anchor':align,'xml:space':'preserve'});
  for(let i=0;i<count;i++){
    let line=lines[i];
    if(i===count-1&&count<lines.length){
      const chars=Array.from(line);
      while(chars.length&&width(chars.join('')+'…',style)>b.width)chars.pop();
      line=width('…',style)<=b.width?chars.join('')+'…':'';
    }
    label.append(svg('tspan',{x,y:y+style.fontSize+i*lineHeight},line));
  }
  if(count)group.append(label);
  return y+count*lineHeight;
}
const labelStyle=fontSize=>({fontFamily:'sans-serif',fontWeight:500,fontSize});
const rect=(b,attributes)=>svg('rect',{x:b.x,y:b.y,width:b.width,height:b.height,...attributes});
const grow=(b,p)=>({x:b.x-p,y:b.y-p,width:b.width+2*p,height:b.height+2*p});
const portLabel=(b,p)=>{
  const pos=anchorPoint(b,p);
  const x=pos.x+(p.side==='left'?-9:p.side==='right'?9:0);
  const y=pos.y+(p.side==='top'?-9:p.side==='bottom'?17:3.5);
  const align=p.side==='left'?'end':p.side==='right'?'start':'middle';
  return {...pos,labelX:x,labelY:y,align};
};
const textBounds=(text,x,y,fontSize,align)=>{
  const w=width(text,labelStyle(fontSize));
  return {x:x-(align==='middle'?w/2:align==='end'?w:0),y:y-fontSize,width:w,height:fontSize*1.35};
};
// The editor and the exported SVG share the same geometry and text layout.
function renderScene(graph,{interactive=false,selection=new Set()}={}) {
  const scene=layout(graph), defs=svg('defs'), bodies=svg('g'), edges=svg('g'), labels=svg('g'), handles=svg('g');
  const root=svg('g');root.append(defs,bodies,edges,labels,handles);
  const bounds=[];
  const markers=new Map();
  function marker(color){
    if(markers.has(color))return markers.get(color);
    const key='vg-arrow-'+markers.size;
    markers.set(color,key);
    const el=svg('marker',{id:key,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:6,markerHeight:6,orient:'auto-start-reverse'});
    el.append(svg('path',{d:'M 0 0 L 10 5 L 0 10 z',fill:color}));defs.append(el);
    return key;
  }
  for(const [index,n] of scene.ordered.entries()){
    const b=scene.box(n),s=n.style,c=n.content;
    const body=rect(b,{fill:paint(s.fill,'#e1edff'),stroke:paint(s.stroke),'stroke-width':s.strokeWidth,'stroke-dasharray':s.strokeDasharray.join(' '),rx:s.borderRadius,'fill-opacity':s.opacity});
    if(n.protocolBlock?.shadow){
      if(!defs.querySelector('#vg-block-shadow')){
        const shadow=svg('filter',{id:'vg-block-shadow',x:'-50%',y:'-50%',width:'200%',height:'200%'});
        shadow.append(svg('feDropShadow',{dx:0,dy:3,stdDeviation:4,'flood-opacity':0.25}));
        defs.append(shadow);
      }
      body.setAttribute('filter','url(#vg-block-shadow)');
      bounds.push(grow(b,16));
    }
    if(interactive)body.setAttribute('data-node',n.id);
    bodies.append(body);bounds.push(grow(b,s.strokeWidth/2));
    const clipId='vg-text-'+index;
    const clip=svg('clipPath',{id:clipId});clip.append(rect(b,{rx:s.borderRadius}));defs.append(clip);
    const content=svg('g',{'clip-path':'url(#'+clipId+')','pointer-events':'none'});
    const area={x:b.x+c.padding,width:b.width-c.padding*2};
    const y=textLines(content,c.title,area,c.titleStyle,b.y+c.padding,b.y+b.height-c.padding);
    textLines(content,c.description,area,c.bodyStyle,y+(c.title?4:0),b.y+b.height-c.padding);
    labels.append(content);
    for(const p of n.ports){
      const l=portLabel(b,p);
      const circle=svg('circle',{cx:l.x,cy:l.y,r:4.5,fill:p.type==='input'?'#ffffff':'#476ce5',stroke:'#476ce5','stroke-width':1.5});
      if(interactive){circle.setAttribute('data-node',n.id);circle.setAttribute('data-port',p.id);circle.setAttribute('class','port');}
      handles.append(circle);
      bounds.push({x:l.x-6,y:l.y-6,width:12,height:12});
      if(p.label){
        handles.append(svg('text',{x:l.labelX,y:l.labelY,'font-family':'sans-serif','font-size':10,'font-weight':500,'text-anchor':l.align,fill:'#475569','pointer-events':'none',stroke:'#fff','stroke-width':2.5,'paint-order':'stroke'},p.label));
        bounds.push(grow(textBounds(p.label,l.labelX,l.labelY,10,l.align),2));
      }
    }
    if(interactive&&selection.has(n.id)){
      handles.append(rect(grow(b,3),{class:'selection-outline',rx:s.borderRadius+2}));
      if(!n.flags.locked&&selection.size===1)handles.append(rect({x:b.x+b.width-4,y:b.y+b.height-4,width:8,height:8},{class:'resize-handle','data-resize':n.id}));
    }
  }
  for(const e of graph.edges){
    if(scene.box(scene.byId.get(e.source.nodeId)).hidden||scene.box(scene.byId.get(e.target.nodeId)).hidden)continue;
    const points=edgePoints(scene,e), s=e.style, color=paint(s.stroke);
    const visiblePoints=points.filter((p,i)=>i===0||distance(p,points[i-1])>0);
    const d=visiblePoints.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
    const attrs={d,fill:'none',stroke:color,'stroke-width':s.strokeWidth,'stroke-dasharray':s.strokeDasharray.join(' '),opacity:s.opacity,'stroke-linejoin':'round','pointer-events':'none'};
    for(const [key,value] of [['marker-start',s.markerStart],['marker-end',s.markerEnd]])if(value==='arrow'&&visiblePoints.length>1)attrs[key]='url(#'+marker(color)+')';
    if(interactive){
      if(selection.has(e.id)&&!e.subEdges)edges.append(svg('path',{d,class:'edge-selected'}));
      edges.append(svg('path',{d,class:'edge-hit','data-edge':e.id}));
      if(selection.size===1&&selection.has(e.id)){
        for(const [key,p] of [['source',points[0]],['target',points.at(-1)]])handles.append(svg('circle',{cx:p.x,cy:p.y,r:6,class:'edge-handle','data-end':key,'data-edge':e.id}));
      }
    }
    edges.append(svg('path',attrs));
    if(interactive&&selection.has(e.id)&&e.subEdges){
      const zoom=graph.canvas.viewport.zoom;
      for(const [i,segment] of e.subEdges.entries()){
        const a=points[i],b=points[i+1],horizontal=segment.route==='H';
        edges.append(svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:'selected-segment segment-tone-'+i%2,
          'stroke-width':Math.max(s.strokeWidth+1,3/zoom),'stroke-dasharray':s.strokeDasharray.join(' ')}));
        if(selection.size!==1)continue;
        const zero=distance(a,b)===0;
        const offset=zero?(11+7*i)/zoom:0;
        handles.append(svg('circle',{
          cx:(a.x+b.x)/2+(horizontal?offset:0),cy:(a.y+b.y)/2+(horizontal?0:offset),
          r:4.5/zoom,class:'segment-handle segment-'+segment.route,'data-edge':e.id,'data-segment':i
        }));
      }
    }
    const pad=s.strokeWidth*(s.markerStart==='arrow'||s.markerEnd==='arrow'?6:0.5);
    for(const p of points)bounds.push({x:p.x-pad,y:p.y-pad,width:2*pad,height:2*pad});
    if(e.label.text){
      const p=along(points,e.label.position),y=p.y-7+e.label.offset,font=e.label.fontSize;
      const label=svg('text',{x:p.x,y,'font-family':'sans-serif','font-size':font,'font-weight':500,'text-anchor':'middle',fill:paint(e.label.color),stroke:'#fff','stroke-width':3,'paint-order':'stroke','pointer-events':interactive?'auto':'none'},e.label.text);
      if(interactive)label.setAttribute('data-edge',e.id);
      labels.append(label);bounds.push(grow(textBounds(e.label.text,p.x,y,font,'middle'),2));
    }
  }
  let extent={x:0,y:0,width:1,height:1};
  if(bounds.length){
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const b of bounds){left=Math.min(left,b.x);top=Math.min(top,b.y);right=Math.max(right,b.x+b.width);bottom=Math.max(bottom,b.y+b.height);}
    extent={x:left,y:top,width:Math.max(1,right-left),height:Math.max(1,bottom-top)};
  }
  return {root,extent,scene,overlay:handles};
}
function exportVGToSVG(graph, { padding = 32, background = 'white' } = {}) {
  const {root,extent}=renderScene(readProject(graph));
  const b=grow(extent,Math.max(0,Number.isFinite(padding)?padding:32));
  const width=Math.ceil(b.width),height=Math.ceil(b.height);
  const doc=svg('svg',{viewBox:[b.x,b.y,b.width,b.height].join(' '),width,height});
  if(background!=='transparent')doc.append(rect(b,{fill:'#fff'}));
  doc.append(root);
  return new XMLSerializer().serializeToString(doc);
}
globalThis.VG['svg-exporter'] = {svg, paint, renderScene, exportVGToSVG};
})();
