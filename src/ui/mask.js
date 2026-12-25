"use strict";
// Mask alpha stays in native image coordinates, independently of the viewport.
class MaskCanvas{
 constructor(host,w,h,changed){
  this.host=host;this.canvas=host.querySelector('canvas');this.changed=changed;
  this.canvas.width=w;this.canvas.height=h;
  this.ctx=this.canvas.getContext('2d',{willReadFrequently:true});
  this.tool='brush';this.size=64;this.hardness=.9;this.opacity=1;
  this.undo=[];this.redo=[];this.zoom=1;this.x=0;this.y=0;
  this.frame=host.querySelector('.img-plane');this.ring=host.querySelector('.img-ring');
  this.observer=new ResizeObserver(()=>this.fit());this.observer.observe(host);
  host.onwheel=e=>{
   e.preventDefault();const b=host.getBoundingClientRect();
   this.scale(this.zoom*Math.exp(-e.deltaY*.0015),e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2)
  };
  host.onpointerdown=e=>this.start(e);host.onpointermove=e=>this.move(e);
  host.onpointerup=e=>this.end(e);host.onpointercancel=e=>this.end(e);
  host.onpointerleave=()=>this.ring.hidden=true;
  host.oncontextmenu=e=>e.preventDefault();
  this.fit()
 }
 destroy(){this.observer.disconnect()}
 fit(){
  const h=this.host,c=this.canvas;
  this.factor=Math.max(.001,Math.min((h.clientWidth-32)/c.width,(h.clientHeight-32)/c.height))*this.zoom;
  const w=c.width*this.factor,y=c.height*this.factor;
  this.x=Math.max(-w/2,Math.min(w/2,this.x));this.y=Math.max(-y/2,Math.min(y/2,this.y));
  Object.assign(this.frame.style,{width:w+'px',height:y+'px',transform:`translate(calc(-50% + ${this.x}px),calc(-50% + ${this.y}px))`});
  $('#imZoom').textContent=Math.round(this.factor*100)+'%'
 }
 scale(z,x=0,y=0){
  const n=Math.min(32,Math.max(.1,z));
  this.x=x-(x-this.x)*n/this.zoom;this.y=y-(y-this.y)*n/this.zoom;
  this.zoom=n;this.fit()
 }
 reset(){this.zoom=1;this.x=this.y=0;this.fit()}
 point(e){
  const b=this.frame.getBoundingClientRect();
  return [(e.clientX-b.left)*this.canvas.width/b.width,(e.clientY-b.top)*this.canvas.height/b.height]
 }
 start(e){
  if(this.drag||e.button>2||e.target.closest('button,input'))return;
  e.preventDefault();this.host.setPointerCapture(e.pointerId);
  const tool=e.button===1||this.space||this.canvas.hidden?'pan':e.button===2?'erase':this.tool;
  this.drag={id:e.pointerId,tool,x:e.clientX,y:e.clientY,tx:this.x,ty:this.y,points:[this.point(e)]};
  if(tool!=='pan'){
   this.drag.before=this.snapshot();
   if(tool==='brush'||tool==='erase')this.line(this.drag.points[0],this.drag.points[0],tool==='erase')
  }
 }
 move(e){
  const d=this.drag,b=this.host.getBoundingClientRect(),s=this.size*this.factor;
  this.ring.hidden=this.canvas.hidden||!['brush','erase'].includes(this.tool)||this.space;
  Object.assign(this.ring.style,{width:s+'px',height:s+'px',left:e.clientX-b.left+'px',top:e.clientY-b.top+'px'});
  if(!d||d.id!==e.pointerId)return;
  if(d.tool==='pan'){this.x=d.tx+e.clientX-d.x;this.y=d.ty+e.clientY-d.y;this.fit();return}
  const p=this.point(e),a=d.points[0],ctx=this.ctx;
  if(d.tool==='brush'||d.tool==='erase')this.line(d.points.at(-1),p,d.tool==='erase');
  else{
   ctx.putImageData(d.before,0,0);
   ctx.save();ctx.globalAlpha=this.opacity;ctx.fillStyle='#7156ff';
   if(d.tool==='rect')ctx.fillRect(...a,p[0]-a[0],p[1]-a[1]);
   else{
    ctx.beginPath();ctx.moveTo(...a);for(const q of d.points)ctx.lineTo(...q);
    ctx.lineTo(...p);ctx.closePath();ctx.fill()
   }
   ctx.restore()
  }
  d.points.push(p)
 }
 line(a,b,erase){
  const ctx=this.ctx,r=this.size/2;
  ctx.save();ctx.globalAlpha=this.opacity;ctx.globalCompositeOperation=erase?'destination-out':'source-over';
  const n=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/Math.max(1,r*.28)));
  for(let i=1;i<=n;i++){
   const x=a[0]+(b[0]-a[0])*i/n,y=a[1]+(b[1]-a[1])*i/n;
   let fill='#7156ff';
   if(this.hardness<1){
    fill=ctx.createRadialGradient(x,y,r*this.hardness,x,y,r);
    fill.addColorStop(0,'#7156ff');fill.addColorStop(1,'#7156ff00')
   }
   ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
  }
  ctx.restore()
 }
 end(e){
  if(!this.drag||this.drag.id!==e.pointerId)return;
  const {before}=this.drag;this.drag=null;if(before)this.record(before)
 }
 snapshot(){return this.ctx.getImageData(0,0,this.canvas.width,this.canvas.height)}
 record(before){
  this.redo=[];this.undo.push(before);
  while(this.undo.length>Math.max(1,Math.min(32,Math.floor(160000000/before.data.byteLength))))this.undo.shift();
  this.changed()
 }
 history(back){
  const from=back?this.undo:this.redo,to=back?this.redo:this.undo;
  if(!from.length)return;to.push(this.snapshot());this.ctx.putImageData(from.pop(),0,0);this.changed()
 }
 clear(invert=false){
  const before=this.snapshot(),ctx=this.ctx;
  if(invert){
   ctx.save();ctx.globalCompositeOperation='xor';ctx.fillStyle='#7156ff';
   ctx.fillRect(0,0,this.canvas.width,this.canvas.height);ctx.restore()
  }else ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
  this.record(before)
 }
 async load(url,record=false){
  const img=new Image();img.src=url;await img.decode();
  const before=record?this.snapshot():null,ctx=this.ctx;
  ctx.clearRect(0,0,this.canvas.width,this.canvas.height);ctx.drawImage(img,0,0);
  ctx.save();ctx.globalCompositeOperation='source-in';ctx.fillStyle='#7156ff';
  ctx.fillRect(0,0,this.canvas.width,this.canvas.height);ctx.restore();
  if(before)this.record(before)
 }
}
