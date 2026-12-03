(() => {
'use strict';
const {screenToWorld,clamp}=globalThis.VG['geometry'];
const clientPoint=(canvas,event)=>{
  const rect=canvas.getBoundingClientRect();
  return {x:event.clientX-rect.left,y:event.clientY-rect.top};
};
const center=canvas=>({x:canvas.clientWidth/2,y:canvas.clientHeight/2});
function zoomAt(view,p,factor){
  const w=screenToWorld(p,view),zoom=clamp(view.zoom*factor,0.02,6);
  Object.assign(view,{x:p.x-w.x*zoom,y:p.y-w.y*zoom,zoom});
}
function fitView(view,canvas,b){
  const p=center(canvas),pad=Math.min(62,p.x/3,p.y/3);
  const zoom=clamp(Math.min((canvas.clientWidth-2*pad)/b.width,(canvas.clientHeight-2*pad)/b.height),0.02,1.35);
  Object.assign(view,{x:p.x-(b.x+b.width/2)*zoom,y:p.y-(b.y+b.height/2)*zoom,zoom});
}
globalThis.VG['viewport'] = {clientPoint, center, zoomAt, fitView};
})();
