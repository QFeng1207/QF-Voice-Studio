"use strict";
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=x=>String(x??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const last=x=>String(x||'').split(/[\\/]/).pop(), copy=structuredClone;
const icons={
pause:'M8 5v14M16 5v14',loop:'M17 2l4 4-4 4M21 6H7a4 4 0 0 0-4 4v2m4 10-4-4 4-4M3 18h14a4 4 0 0 0 4-4v-2',
volume:'M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12',muted:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
undo:'M4 4v6h6M4 10a8 8 0 1 1 1 7',hint:'M12 3a9 9 0 1 0 .1 0M9 9c0-4 6-4 6 0 0 2-3 2-3 5m0 3h.1',
search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
minimize:'M5 12h14',maximize:'M7 5h10q2 0 2 2v10q0 2-2 2H7q-2 0-2-2V7q0-2 2-2Z',
restore:'M8 8V6q0-2 2-2h8q2 0 2 2v8q0 2-2 2h-2M6 8h8q2 0 2 2v8q0 2-2 2H6q-2 0-2-2v-8q0-2 2-2Z',
home:'M3 10l9-7 9 7v10H15v-7H9v7H3Z',clone:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8',
voices:'M10 3a4 4 0 1 0 .1 0M3 21v-2c0-6 14-6 14 0v2M18 7q3 2 0 5M21 4q4 5 0 11',
design:'M4 7h3m6 0h7M4 17h7m6 0h3M10 4a3 3 0 1 0 .1 0M14 14a3 3 0 1 0 .1 0',
multi:'M8 4a4 4 0 1 0 .1 0M2 21v-2c0-6 13-6 13 0v2M16 4a4 4 0 0 1 0 8M18 15q4 1 4 6',
srt:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M6 12h3m3 0h6M6 16h8m3 0h1',
queue:'M3 6l2 2 3-4M11 6h10M3 13l2 2 3-4M11 13h10M3 20h5m3 0h10',
engine:'M5 3a3 3 0 1 0 .1 0M19 3a3 3 0 1 0 .1 0M12 15a3 3 0 1 0 .1 0M8 6h8M6 9l5 6m7-6-5 6',api:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6',
settings:'M9 3h6l.7 2.7 2.5 1.5 2.3-.2 2 5-2.1 2-.5 3-3.4 3-2.2-.7L12 22l-3-2-2.5.1L3 17l.4-3L1 12l2-5 2.8.1L8 5.7Z M12 9a3.4 3.4 0 1 0 .1 0',
menu:'M3 6h18M3 12h18M3 18h13',plus:'M5 12h14M12 5v14',folder:'M2 6V4h7l3 3h10v13H2Z M2 10h20',
arrow:'M5 12h14m-6-6 6 6-6 6',file:'M6 2h8l5 5v15H6zM13 2v6h6M9 13h7m-7 4h5',
sound:'M2 10v4m4-8v12m4-16v20m4-16v12m4-10v8m4-6v4',save:'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M8 21v-7h8v7',
play:'M6 4v16l13-8Z',stop:'M5 5h14v14H5Z',close:'M6 6l12 12M6 18 18 6',clock:'M12 3a9 9 0 1 0 .1 0M12 7v5l3 2',log:'M3 4h18v16H3zM6 9l3 3-3 3m6 0h5',
down:'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',up:'M12 16V3m-5 5 5-5 5 5M4 17v4h16v-4',
chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
check:'M4 12l5 5L20 6',star:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',refresh:'M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6',
edit:'M4 16 16 4l4 4L8 20H4zM14 6l4 4M12 20h9',tool:'M6 4a3 3 0 1 0 .1 0M6 15a3 3 0 1 0 .1 0M8 9l13 11M8 16 21 4'
};
const ico=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[n]||icons.sound}"/></svg>`;
const btn=(cmd,label,ic='',cls='',val='')=>`<button type="button" data-do="${cmd}" data-v="${esc(val)}" class="${cls}" title="${esc(label)}">${ic?ico(ic):''}${esc(label)}</button>`;
const opt=(a,v)=>Object.entries(a).map(([k,label])=>`<option value="${esc(k)}" ${String(v)===k?'selected':''}>${esc(label)}</option>`).join('');
const field=(label,s)=>`<label class="field"><span>${label}</span>${s}</label>`;
const check=(id,label,v)=>`<label><input id="${id}" type="checkbox" ${v?'checked':''}>${esc(label)}</label>`;
const empty=(i,t)=>`<div class="empty">${ico(i)}${t}</div>`;
const pill=(t,ok)=>`<span class="pill ${ok?'ok':'warn'}">${esc(t)}</span>`;
const mediaFilter='音频|*.wav;*.mp3;*.flac;*.m4a;*.ogg;*.aac;*.opus';
const voicePages={clone:'克隆配音',voices:'音色管理',community:'音色社区',design:'声音设计',multi:'多角色配音',srt:'SRT 字幕配音'};
const management={queue:'队列详情',api:'API 服务',engine:'引擎',settings:'设置'};
const sidebar={home:'首页',sound:'声音克隆',image:'图片生成',...management};
const pages={home:sidebar.home,...voicePages,image:sidebar.image,...management};
const inVoice=id=>Object.hasOwn(voicePages,id);
const modes={advanced:'高级克隆',basic:'基础克隆',multi:'多角色配音',srt:'字幕配音',design:'声音设计',asr:'音色转录',image:'高分局部编辑'};
const apiPending=new Map(), act={};
let seq=0, C, S, page='home',timer,dirty=false,doc,path='',lastJobs='',modalEnd,selectedJob=0,working=false;
window.faults=[];
function api(cmd,args={}){return new Promise((resolve,reject)=>{const id=++seq;apiPending.set(id,{resolve,reject});chrome.webview.postMessage({id,cmd,args})})}
chrome.webview.addEventListener('message',({data:m})=>{
 if(m==='close'||m==='quit')return closeApp(m==='quit');
 if(m==='caption:max'||m==='caption:normal'){
  const max=m==='caption:max',button=$('#maximize');
  button.title=max?'还原':'最大化';
  button.setAttribute('aria-label',button.title);
  button.innerHTML=ico(max?'restore':'maximize');
  $('#caption').hidden=false;
  document.body.classList.add('integrated');
  captionBounds();
  return
 }
 const cb=apiPending.get(m.id);if(!cb)return;
 apiPending.delete(m.id);m.error?cb.reject(Error(m.error)):cb.resolve(m.data)
});
function toast(t){
 if($('dialog').open){const e=$('#note');if(e){e.textContent=t;return}}
 clearTimeout(timer);$('#toast').textContent=t;$('#toast').style.display='block';timer=setTimeout(()=>$('#toast').style.display='none',4700)
}
function err(e){const t=e?.message||String(e);window.faults.push(t);toast(t)}
window.onerror=(m,s,l)=>err(m+' · '+l);
window.onunhandledrejection=e=>err(e.reason);
function modal(title,body,actions=[['ok','确定','primary'],['','取消']],wide=false){
 const d=$('dialog');if(d.open)finish('');
 d.className=wide?'wide':'';
 d.innerHTML=`<div class="stack"><div class="spread"><h3>${esc(title)}</h3><button data-modal="" class="link" aria-label="关闭">${ico('close')}</button></div>${body}<div class="error small" id="note"></div><div class="row actions">${actions.map(([k,label,c])=>`<button data-modal="${esc(k)}" class="${c||''}">${esc(label)}</button>`).join('')}</div></div>`;
 d.oncancel=e=>{e.preventDefault();finish('')};d.showModal();return new Promise(r=>modalEnd=r)
}
function finish(v){$('dialog').querySelectorAll('audio').forEach(a=>a.pause());$('dialog').close();modalEnd?.(v);modalEnd=null}
document.addEventListener('play',e=>{
 if(e.target instanceof HTMLMediaElement)$$('audio').forEach(a=>{if(a!==e.target&&!a.paused)a.pause()})
},true);
function ask(title,t){return modal(title,`<p>${esc(t)}</p>`)}
async function inputName(t,value=''){
 if(!await modal(t,`<input id="named" value="${esc(value)}" maxlength="80" placeholder="请输入名称">`))return '';
 return $('#named').value.trim()
}
document.addEventListener('click',async e=>{
 let item=e.target.closest('[data-modal]');if(item)return finish(item.dataset.modal);
 item=e.target.closest('[data-do]');if(!item||item.disabled)return;
 const cmd=item.dataset.do;
 try{await act[cmd](item.dataset.v,item)}catch(ex){err(ex)}
});
const pick=(filter=mediaFilter)=>api('@pick',{filter}),folder=(path='')=>api('@folder',{path});
const ready=()=>S.models.shared.ok&&(S.models.int8.ok||S.models.bf16.ok);
const modelName=()=>ready()?modelManager.name():'等待配置';
const isEditor=()=>['clone','multi','design','srt'].includes(page);
const active=()=>S.jobs.find(j=>j.id===S.active);
const pageMode=m=>['advanced','basic'].includes(m)?'clone':m;
async function sync(){C=await api('config');S=await api('status')}
const meterHistory=[];
function metric(label,key,value,tip=''){
 const points=meterHistory.map((sample,i)=>{
  const v=sample[key];
  return Number.isFinite(v)?`${Math.round(46*i/Math.max(1,meterHistory.length-1))},${(15-.14*v).toFixed(2)}`:''
 }).join(' ');
 return `<span class="meter" title="${esc(tip||label)}">${label} <b>${esc(value)}</b><svg viewBox="0 0 46 16" aria-hidden="true"><polyline points="${points}"/></svg></span>`
}
function frame(){
 const cur=active(),g=S.meter.gpu||{},ok=S.engine==='已就绪';
 $('footer').hidden=C.opts.metrics===false;
 const m=S.meter,vram=g.total?g.total-g.free:null;
 if(m.stamp&&meterHistory.at(-1)?.stamp!==m.stamp){
  meterHistory.push({stamp:m.stamp,cpu:m.cpu,ram:m.ram,gpu:g.load,vram:g.total?100*vram/g.total:null});
  if(meterHistory.length>24)meterHistory.shift()
 }
 const pct=n=>Number.isFinite(n)?n+'%':'—',gb=(n,total)=>(n/1024).toFixed(1)+' / '+(total/1024).toFixed(1)+' GB';
 const memory=m.ramTotal?gb(m.ramUsed/1048576,m.ramTotal/1048576):'';
 const memoryText=pct(m.ram)+(memory&&innerWidth>=1400?' · '+memory:'');
 $('footer').innerHTML=`<span class="ell"><i class="dot ${ok?'ok':''}"></i>引擎 ${esc(S.engine)}</span><span class="grow ell">${esc(g.name||'正在检测显卡')}</span>
 ${metric('CPU','cpu',pct(m.cpu))}${metric('内存','ram',memoryText,memory?'系统内存 '+memory:'系统内存')}${metric('GPU','gpu',pct(g.load))}${metric('显存','vram',g.total?gb(vram,g.total):'—')}`;
 $('#activity').innerHTML=cur?`<div class="spread">${ico(cur.mode==='image'?'image':'sound')} 正在处理 <strong class="ell">${esc(cur.name)}</strong><progress class="grow" ${cur.mode==='image'?'':'value="'+cur.done+'"'} max="${cur.total}"></progress> ${cur.mode==='image'?'图像编辑':cur.done+' / '+cur.total}　查看队列 ${ico('arrow')}</div>`:'';
 $('#activity').onclick=()=>nav('queue');
 if($('#engineBadge'))$('#engineBadge').innerHTML=pill((page==='api'?'引擎 ':'')+S.engine,ok);
 if(page==='settings')preferences.refresh();
 if($('#runtimeNotice'))$('#runtimeNotice').hidden=S.runtime;
 updateFrame();
 if(page==='engine'&&ok&&!$('#comfy'))draw();
 if(page==='home'&&$('#taskInfo'))$('#taskInfo').innerHTML=taskInfo();
 if(page==='queue')queueRefresh(false)
}
async function tick(){
 if(working)return;working=true;
 try{
  const prev=S;S=await api('status',page==='queue'?{history:historyLimit,category:historyCategory}:{service:page==='api'});frame();
  if(page==='api'&&S.service.stats)speechLive(S.service);
  if(page==='image')imageDesk.live();
  if(S.jobs.some(j=>j.state==='done'&&j.mode==='asr'&&prev.jobs.some(b=>b.id===j.id&&b.state!=='done'))){C=await api('config');toast('转录已完成，音色库已更新');if(page==='voices'&&!$('dialog').open)draw()}
  if(selectedJob){
   const j=S.jobs.find(i=>i.id===selectedJob);
   if(j&&['done','failed','cancelled'].includes(j.state)){
    selectedJob=0;
    if(j.state==='failed')toast(j.error);
    if(j.state==='done')await onResult(j)
   }
  }
 }finally{working=false}
}
function brandWave(){
 let paths='',bars='';
 for(let i=0;i<18;i++){
  let pts=[];
  for(let x=0;x<=600;x+=3){
   let y=118+Math.sin(x/64+i*.117)*Math.sin(x/135)*42+Math.sin(x/97-i*.12)*15;
   pts.push((x?'L':'M')+x+' '+y.toFixed(1))
  }
  paths+=`<path d="${pts.join('')}" stroke="url(#fade)" stroke-width=".8" fill="none" opacity=".38"/>`
 }
 for(let i=0;i<86;i++){
  let x=66+6.3*i,y=(Math.cos(i*2.73)+1.9)*(7+25*Math.sin(i*.107)**2)*Math.sin(i/86*Math.PI)+3;
  bars+=`<rect x="${x}" y="${118-y}" width="3.7" height="${2*y}" rx="2" opacity="${.5+Math.sin(i/86*Math.PI)*.5}"/>`
 }
 return `<svg class="wave" viewBox="0 0 600 236" preserveAspectRatio="none"><defs><linearGradient id="fade"><stop stop-color="#729cfb" stop-opacity="0"/><stop offset=".38" stop-color="#5b89ff"/><stop offset=".7" stop-color="#7151f4"/><stop offset="1" stop-color="#b372f2" stop-opacity=".38"/></linearGradient></defs>${paths}<g fill="url(#fade)">${bars}</g></svg>`
}
function taskInfo(){
 const j=active(),n=S.jobs.filter(j=>j.state==='queued').length;
 return `<div class="item"><span class="ic mint">${ico('engine')}</span><div class="grow">本地引擎<p class="small">ComfyUI</p></div>${pill(S.engine,S.engine==='已就绪')}</div>
 <div class="item"><span class="ic violet">${ico('chip')}</span><div class="grow">语音模型<p class="small">${modelName()}</p></div>${btn('prefPage',ready()?'管理':'去配置','','tiny '+(ready()?'':'soft'),'models')}</div>
 <div class="item"><span class="ic sky">${ico('queue')}</span><div class="grow">任务队列<p class="small">${j?'正在生成 '+esc(j.name):'当前空闲'} · ${n} 项等待</p></div>${btn('nav','查看','','tiny','queue')}</div>`
}
function home(){
 return `<div class="container stack home">
 <div class="hero glass">${brandWave()}<div class="eyebrow">${ico('sound')} CREATIVE WORKSPACE</div>
 <h2>欢迎使用 <b>QF STUDIO</b></h2><p>从一段台词、一份字幕或一张图片开始创作。</p>
 <div class="row">${btn('new','新建工程','plus','primary')}${btn('open','打开工程','folder')}${btn('srtImport','导入字幕','up')}</div></div>
 <div class="section"><h3>开始创作</h3><div class="four">${[['clone','sky','根据参考录音还原声音'],['design','violet','用文字描述想要的声音'],['multi','pink','为每句台词分配角色'],['srt','mint','按时间轴同步生成配音']].map(([id,c,t])=>`<button class="tile ${c}" data-do="nav" data-v="${id}"><span class="box glass card-face"><span class="ic">${ico(id)}</span><div><strong>${pages[id]}</strong><p>${t}</p></div><span class="arrow">${ico('arrow')}</span></span></button>`).join('')}</div></div>
 <div class="dashboard"><div class="box glass"><div class="spread"><h3>最近工程</h3>${btn('open','浏览文件','folder','link small')}</div>
 ${C.recent.slice(0,5).map(r=>`<div class="item"><span class="ic">${ico('file')}</span><div class="grow"><strong class="ell">${esc(last(r.path))}</strong><p class="small">${new Date(r.stamp*1000).toLocaleString()}</p></div>${btn('open','打开','arrow','tiny',r.path)}</div>`).join('')||empty('folder','还没有最近工程。保存后可从这里继续编辑。')}
 ${C.recovery.length?btn('recover','查看自动备份','clock','link small'):''}</div>
 <div class="box glass"><div class="spread"><h3>工作室状态</h3>${btn('nav','设置','settings','link small','settings')}</div><div id="taskInfo">${taskInfo()}</div></div></div></div>`
}
// The button stays still for hit-testing. Only the card face tilts.
const canTilt=matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');
const surfaceLight=document.createElement('span');
surfaceLight.className='surface-light';surfaceLight.setAttribute('aria-hidden','true');
let hoverCard=null,tiltFrame=0,pointerX=0,pointerY=0,tracking=false;
function releaseCard(){
 cancelAnimationFrame(tiltFrame);tiltFrame=0;
 surfaceLight.remove();
 if(hoverCard)for(const key of ['--pitch','--yaw','--light-x','--light-y'])hoverCard.style.removeProperty(key);
 hoverCard=null
}
function trackLight(){
 if(tracking&&canTilt.matches&&!document.documentElement.classList.contains('still')&&!tiltFrame)tiltFrame=requestAnimationFrame(tiltCard)
}
function tiltCard(){
 tiltFrame=0;
 // Re-test the visible element after scrolling or replacing a panel under a stationary mouse.
 const hit=document.elementFromPoint(pointerX,pointerY);
 const card=hit?.closest('.tile:enabled,.voice-face,.picker-grid:not(.as-list) .pick-person,.rlist:not(.list) .person:enabled,aside button:enabled,.glass:not(.card-face)');
 if(card!==hoverCard)releaseCard();
 if(!card||($('dialog').open&&!card.closest('dialog')))return releaseCard();
 hoverCard=card;
 const b=card.getBoundingClientRect();
 if(!b.width||!b.height)return releaseCard();
 const x=Math.max(0,Math.min(1,(pointerX-b.left)/b.width));
 const y=Math.max(0,Math.min(1,(pointerY-b.top)/b.height));
 card.style.setProperty('--light-x',(100*x).toFixed(2)+'%');
 card.style.setProperty('--light-y',(100*y).toFixed(2)+'%');
 if(card.matches('.glass')){
  if(surfaceLight.parentNode!==card)card.append(surfaceLight);
  surfaceLight.style.setProperty('--px',pointerX-b.left-card.clientLeft+'px');
  surfaceLight.style.setProperty('--py',pointerY-b.top-card.clientTop+'px');
  return
 }
 card.style.setProperty('--pitch',(4-8*y).toFixed(2)+'deg');
 card.style.setProperty('--yaw',(8*x-4).toFixed(2)+'deg')
}
function stopTracking(){tracking=false;releaseCard()}
document.addEventListener('pointermove',e=>{
 if(!canTilt.matches||e.pointerType!=='mouse'||e.buttons)return;
 tracking=true;pointerX=e.clientX;pointerY=e.clientY;trackLight()
},{passive:true});
document.addEventListener('pointerout',e=>{if(!e.relatedTarget)stopTracking()});
document.addEventListener('scroll',trackLight,{passive:true,capture:true});
document.addEventListener('animationend',trackLight);
for(const type of ['dragstart','pointercancel'])document.addEventListener(type,stopTracking);
window.addEventListener('blur',stopTracking);
window.addEventListener('resize',trackLight);
canTilt.addEventListener('change',stopTracking);
new MutationObserver(trackLight).observe($('dialog'),{attributes:true,attributeFilter:['open']});

const drafts={},voicePositions={};
let lastVoicePage='clone';
try{
 const saved=localStorage.getItem('lastVoicePage');
 if(inVoice(saved))lastVoicePage=saved
}catch{} // The current session still remembers the page if storage is disabled.
function setupNavigation(){
 $('nav').innerHTML=Object.entries(sidebar).map(([id,n])=>(id==='sound'?'<div class="groupTitle">创作工具</div>':id==='queue'?'<div class="groupTitle">管理</div>':'')+`<button title="${n}" data-do="nav" data-v="${id}">${ico(id)}<span>${n}</span></button>`).join('');
 $('#bottom').innerHTML=`<button data-do="tools" title="音频工具">${ico('tool')}<span>音频工具</span></button><button data-do="logs" title="日志与终端">${ico('log')}<span>日志与终端</span></button>`;
 const strip=$('.voice-strip');
 strip.innerHTML=Object.entries(voicePages).map(([id,n])=>`<button id="tab-${id}" role="tab" aria-controls="voicePanel" data-do="nav" data-v="${id}">${ico(id)}<span>${n}</span></button>`).join('');
 strip.style.setProperty('--count',strip.childElementCount);
 strip.onkeydown=e=>{
  const tabs=Array.from(strip.children),i=tabs.indexOf(e.target),n=tabs.length;
  const next={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];
  if(next==null||e.altKey||e.ctrlKey||e.metaKey)return;
  e.preventDefault();tabs[next].focus({preventScroll:true});tabs[next].click()
 };
 new ResizeObserver(revealVoiceTab).observe($('#voiceTabs'))
}
function revealVoiceTab(){
 const bar=$('#voiceTabs');
 if(!bar.hidden&&bar.scrollWidth>bar.clientWidth)$('#tab-'+page)?.scrollIntoView({block:'nearest',inline:'nearest'})
}
function updateNavigation(){
 const voice=inVoice(page),section=voice?'sound':page;
 const old=$('nav .sel'),current=$(`nav [data-v="${section}"]`);
 if(old!==current){
  const from=old?.offsetTop;
  old?.classList.remove('sel','enter');old?.removeAttribute('aria-current');
  current.classList.add('sel');current.setAttribute('aria-current','page');
  if(old){
   current.style.setProperty('--from-y',(from-current.offsetTop)+'px');
   current.classList.add('enter')
  }
 }
 $('#pageName').textContent=sidebar[section];
 $('#voiceTabs').hidden=!voice;
 if(!voice)return;
 const strip=$('.voice-strip');
 for(const [i,tab] of Array.from(strip.children).entries()){
  const selected=tab.dataset.v===page;
  tab.setAttribute('aria-selected',selected);tab.tabIndex=selected?0:-1;
  if(selected)strip.style.setProperty('--active',i)
 }
 revealVoiceTab()
}
const voiceScrollAreas=['main','#script','.cast-rows','.clips','.rlist','#marketRows'];
function saveVoicePosition(){
 const scroll={};
 for(const key of voiceScrollAreas)if($(key))scroll[key]=$(key).scrollTop;
 voicePositions[page]={scroll,open:$$('.controls details').map(d=>d.open)}
}
function restoreVoicePosition(){
 const state=voicePositions[page];
 if(!state)return;
 $$('.controls details').forEach((d,i)=>d.open=!!state.open[i]);
 for(const [key,top] of Object.entries(state.scroll))if($(key))$(key).scrollTop=top;
 delete voicePositions[page]
}
function nav(id){
 if(page==='image'&&id!=='image')imageDesk.leave();
 if(id==='sound')id=lastVoicePage;
 if(!Object.hasOwn(pages,id))return;
 const changed=id!==page||!$('main>.container');
 if(changed&&inVoice(page))saveVoicePosition();
 if(inVoice(id)&&id!==lastVoicePage){
  lastVoicePage=id;
  try{localStorage.setItem('lastVoicePage',id)}catch{}
 }
 if(['clone','design','multi','srt'].includes(id)&&(!doc||pageMode(doc.mode)!==id)){
  if(doc){remember();if(dirty)autosave().catch(err)}
  doc=drafts[id]?.doc||fresh(id);path=drafts[id]?.path||'';dirty=!!drafts[id]?.dirty
 }
 if(changed&&id==='api'){speechCfg=null;speechDetail=null}
 if(id!=='queue')historyLimit=250;
 page=id;draw();$('main').scrollTop=0;
 try{localStorage.setItem('lastStudioPage',id)}catch{}
 if(inVoice(id)&&id!=='community')restoreVoicePosition();
 if(changed&&id!=='engine')$('main>.container').classList.add('enter')
}
function draw(){
 releaseCard();
 updateNavigation();
 $('#project').innerHTML=isEditor()?`<input id="pname" aria-label="工程名" value="${esc(doc.name)}" title="点击修改工程名"><small id="saved" title="${esc(path)}">${dirty?'尚未保存':path?'已保存':'本地工程'}</small>`:'';
 $('#head').innerHTML=isEditor()?btn('new','新建','plus','link')+btn('open','打开','folder','link')+btn('save','保存','save','link')+btn('saveAs','另存为','file','link')+btn('export','导出','down','primary'):`<span id="engineBadge">${pill((page==='api'?'引擎 ':'')+S.engine,S.engine==='已就绪')}</span>${btn('nav','音色库','voices','', 'voices')}`;
 $('main').innerHTML=page==='image'?imageDesk.page():page==='community'?communityPage():page==='home'?home():isEditor()?editor():page==='queue'?queue():page==='api'?speechPage():page==='settings'?settings():page==='engine'?enginePage():voices();
 if(page==='image')imageDesk.init();
 if(page==='settings')preferences.init();
 if(inVoice(page)){
  const panel=$('main>.container');
  panel.id='voicePanel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','tab-'+page)
 }
 if(isEditor())editorInit();if(page==='voices')voicesInit();if(page==='queue')queueInit();if(page==='api')speechInit();
 renderPlayer();
 trackLight()
}
Object.assign(act,{
 nav:id=>{if(id!==page&&!(id==='sound'&&inVoice(page)))nav(id)},reveal:path=>api('@reveal',{path}),
 play:async (file,label)=>{
   const title=typeof label==='string'?label:last(file);
  const url=await api('@media',{path:file});
  if(C.opts.bottomPlayer===false){
   if($('dialog').open)return toast('有新的试听音频，请关闭当前窗口后到对应页面试听');
   modal('试听',`<p class="ell">${esc(title)}</p><audio id="temporaryAudio" controls src="${esc(url)}"></audio>`,[['','关闭']]);
   return $('#temporaryAudio').play().catch(e=>{if(e.name!=='AbortError')throw e})
  }
  $('#playing').hidden=false;$('#playing').innerHTML=`<div class="spread">${ico('sound')}<strong class="ell grow">${esc(title)}</strong><audio controls autoplay src="${esc(url)}"></audio>${btn('stopAudio','关闭','close','link small')}</div>`
 },
 stopAudio(){ $('#playing').innerHTML='';$('#playing').hidden=true },
 logs:async()=>modal('运行日志与终端',`<pre>${esc(await api('logs')||'尚无日志。')}</pre>${btn('reveal','查看日志目录','folder','',C.paths.logs)}`,[['','关闭']],true),
});
function captionBounds(){
 if($('#caption').hidden)return;
 const b=$('#maximize').getBoundingClientRect(),d=devicePixelRatio;
 api('@captionBounds',{x:Math.round(b.x*d),y:Math.round(b.y*d),w:Math.round(b.width*d),h:Math.round(b.height*d)}).catch(err)
}
window.addEventListener('resize',captionBounds);
for(const b of $$('#caption button')){
 b.innerHTML=ico(b.id);
 b.onclick=()=>api('@window',{op:b.id}).catch(err)
}
$('#collapse').innerHTML=ico('menu');$('#collapse').onclick=()=>{
 releaseCard();
 const small=document.body.classList.toggle('compact');
 $('#collapse').title=small?'展开侧栏':'折叠侧栏';
 $('#collapse').setAttribute('aria-label',$('#collapse').title)
};
async function closeApp(quit=false){
 if($('dialog').open)finish('');
 await preferences.flush();
 await imageDesk.flush();
 if(dirty)await autosave();
 if(S.active||S.transfer.busy||S.update.busy||S.service?.on||S.jobs.some(j=>j.state==='queued')){
  let v=quit?'ask':C.opts.closeMode||'ask';
  if(v==='ask'){
   v=await modal(S.service?.on?'本机 API 正在运行':'仍有任务在运行',(S.service?.on?'<p>收进托盘后，机器人和其他应用仍能调用。退出会停止服务并取消未完成的 API 请求。</p>':'')+check('remember','记住这次选择',false),[['tray','后台继续运行','primary'],['exit','保存进度并退出'],['','取消关闭']]);
   if(!v)return;
   if($('#remember').checked)C=await api('settings',{opts:{closeMode:v}})
  }
  if(v==='tray')return api('@tray')
 }
 api('@exit')
}
window.addEventListener('DOMContentLoaded',async()=>{
 try{
  await sync();preferences.apply();setupNavigation();
  let initial=C.opts.start;
  if(initial==='last')try{initial=localStorage.getItem('lastStudioPage')}catch{}
  nav(Object.hasOwn(pages,initial)?initial:'home');frame();
  setInterval(tick,1500);preferences.autosaveTimer();
  api('@ready',{caption:CSS.supports('app-region','drag')||CSS.supports('-webkit-app-region','drag')});
  if(!C.opts.setup)wizard();
  else if(S.jobs.some(j=>j.state==='interrupted')&&await ask('发现中断的任务','打开队列，选择从上次进度继续或取消。'))nav('queue')
 }catch(e){$('main').textContent='工作室启动失败 · '+e.message;err(e)}
});


let canvasLast='';
function positionEngine(){
 const el=$('#comfy');
 if(!el||$('dialog').open||S?.engine!=='已就绪'){
  if(canvasLast){canvasLast='';api('@hideCanvas')}
  return
 }
 const b=el.getBoundingClientRect(),d=window.devicePixelRatio;
 const y=Math.max(b.top,$('main').getBoundingClientRect().top);
 const h=Math.min($('main').getBoundingClientRect().bottom,b.bottom)-y;
 const rect={url:S.url,x:Math.round(b.x*d),y:Math.round(y*d),w:Math.round(b.width*d),h:Math.round(h*d)};
 const key=JSON.stringify(rect);if(key===canvasLast)return;
 canvasLast=key;if(h>50)api('@canvas',rect).catch(e=>{canvasLast='';err(e)});else api('@hideCanvas')
}
window.addEventListener('resize',positionEngine);
$('main').addEventListener('scroll',positionEngine);
new MutationObserver(positionEngine).observe($('dialog'),{attributes:true,attributeFilter:['open']});
new MutationObserver(positionEngine).observe($('main'),{childList:true});
setInterval(positionEngine,450);
