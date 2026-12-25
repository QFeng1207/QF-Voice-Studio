"use strict";
Object.assign(icons,{
 palette:'M12 3a9 9 0 0 0 0 18h1a2 2 0 0 0 1-3.5 2 2 0 0 1 1-3.5h3a3 3 0 0 0 3-3c0-4-4-8-9-8ZM7 11h.1M10 7.5h.1M15 7.5h.1M17.5 11h.1',
 sun:'M12 7a5 5 0 1 1-.01 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 moon:'M20 14A9 9 0 0 1 10 4a9 9 0 1 0 10 10Z',
 power:'M12 2v10M6 5a9 9 0 1 0 12 0',screen:'M3 4h18v13H3zM8 21h8m-4-4v4M3 8h18m-12 0v9',
 boxes:'M12 2l5 3v6l-5 3-5-3V5zM7 5l5 3 5-3m-5 3v6M7 10l-5 3v6l5 3 5-3v-5m5-4 5 3v6l-5 3-5-3M2 13l5 3 5-3 5 3 5-3M7 16v6m10-6v6'
});
const preferences=(()=>{
 const tabs={general:['palette','常规与外观'],creation:['design','创作偏好'],models:['boxes','模型管理'],engine:['chip','引擎与存储'],about:['refresh','关于与更新']};
 const palettes=[['鸢尾蓝','#545aea','#7864fa'],['海盐青','#087b87','#0bbf9c'],['紫藤','#8551ce','#d765ac'],['落日橙','#c44c30','#ff9d39'],['石墨灰','#384760','#74859f']];
 const names={'{工程}_{类型}_{日期}_{序号}':'工程名 + 类型 + 日期 + 序号','{工程}_{日期}_{序号}':'工程名 + 日期 + 序号','{工程}_{序号}':'工程名 + 序号','{类型}_{日期}_{序号}':'类型 + 日期 + 序号'};
 const base={theme:'system',color:palettes[0][1],accent:palettes[0][2],glass:46,motion:true,metrics:true,bottomPlayer:true,
  start:'home',boot:'auto',closeMode:'ask',cloneMode:'advanced',autoASR:true,imageEdge:768,imageReference:true,imageChain:true,retryLock:true,
  port:0,unloadAfterTask:false,idleMinutes:5,autosaveSeconds:30,backupCount:10,naming:Object.keys(names)[0],updates:'download'};
 const audioKeys=['model','speed','gap','format'];
 const value=k=>audioKeys.includes(k)?C.opts.defaults?.[k]??defaults[k]:C.opts[k]??base[k];
 let current='general',pending=Promise.resolve(),undo=null,backupTimer,queued=0;
 const system=matchMedia('(prefers-color-scheme: dark)');
 function apply(patch={}){
  const v=k=>patch[k]??value(k),root=document.documentElement;
  const dark=v('theme')==='dark'||v('theme')==='system'&&system.matches;
  root.classList.toggle('dark',dark);
  root.classList.toggle('still',!v('motion'));
  if(!v('motion'))stopTracking();
  root.style.colorScheme=dark?'dark':'light';
  root.style.setProperty('--primary-color',v('color'));
  root.style.setProperty('--accent',v('accent'));
  root.style.setProperty('--glass',`color-mix(in srgb,var(--surface) ${100-v('glass')}%,transparent)`);
  if(!$('#preferences'))return;
  for(const el of $$('[data-mode]'))el.setAttribute('aria-pressed',String(el.dataset.mode===v('theme')));
  const chosen=palettes.findIndex(([,a,b])=>a===v('color')&&b===v('accent'));
  for(const el of $$('[data-swatch]'))el.setAttribute('aria-pressed',String(+el.dataset.swatch===chosen));
  $('#themeName').textContent=palettes[chosen]?.[0]||'自定义';
  $('#miniPlayer').hidden=!v('bottomPlayer');$('#miniMetrics').hidden=!v('metrics');
  $('#idleMinutes').disabled=v('unloadAfterTask');$('#idleNote').hidden=!v('unloadAfterTask');
  for(const k of ['glass','speed','gap'])$('#val-'+k).textContent=k==='speed'?Number(v(k)).toFixed(2)+'×':k==='gap'?Math.round(v(k)*1000)+' ms':v(k)+'%';
  const now=new Date();
  const date=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('');
  const template=v('naming')||base.naming;
  $('#fileExample').textContent='示例　'+template.replaceAll('{工程}','春日来信').replaceAll('{类型}','高级克隆').replaceAll('{日期}',date).replaceAll('{序号}','001')+'.'+v('format');
  $('#nameStyle').value=Object.hasOwn(names,template)?template:'custom';
  $('#customName').hidden=$('#nameStyle').value!=='custom';
 }
 system.addEventListener('change',()=>{if(C)apply()});
 function autosaveTimer(){
  clearInterval(backupTimer);
  backupTimer=setInterval(()=>{if(dirty)autosave().catch(err)},value('autosaveSeconds')*1000)
 }
 function saved(label){
  if(!$('#prefsStatus'))return;
  $('#prefsStatus').textContent=label;
  $('[data-do=undoPref]').hidden=!undo||queued>0
 }
 function syncFields(){
  for(const el of $$('#preferences [data-pref]')){
   const v=value(el.dataset.pref);
   if(el.type==='checkbox')el.checked=v;
   else el.value=v
  }
  apply();refresh()
 }
 function save(patch,record=true){
  queued++;saved('保存中…');
  const job=pending.then(async()=>{
   const previous={},opts={};
   for(const [key,next] of Object.entries(patch)){
    previous[key]=value(key);
    if(audioKeys.includes(key)){opts.defaults??={...C.opts.defaults};opts.defaults[key]=next}
    else opts[key]=next
   }
   C=await api('settings',{opts});
   undo=record?previous:null;
   if('autosaveSeconds' in patch)autosaveTimer();
   if(patch.bottomPlayer===false)act.stopAudio();
   if(queued===1)syncFields();
   frame()
  }).finally(()=>{queued--});
  pending=job.then(()=>{if(!queued)saved('已保存')},()=>{if(!queued){syncFields();saved('保存失败')}});
  return job
 }
 const row=(label,el,description='')=>`<label class="pref-row"><span>${label}${description?'<small>'+description+'</small>':''}</span>${el}</label>`;
 const select=(k,title,choices,desc='',id=k)=>row(title,`<select id="${id}" data-pref="${k}">${opt(choices,value(k))}</select>`,desc);
 const toggle=(k,title,desc='')=>row(title,`<input role="switch" type="checkbox" id="${k}" data-pref="${k}" ${value(k)?'checked':''}>`,desc);
 const slider=(k,title,min,max,step)=>`<label class="pref-row pref-slider"><span>${title}</span><input type="range" id="pref-${k}" min="${min}" max="${max}" step="${step}" data-pref="${k}" value="${value(k)}"><output id="val-${k}" for="pref-${k}"></output></label>`;
 const card=(i,t,body)=>`<section class="box glass pref-card"><h3>${ico(i)}${t}</h3>${body}</section>`;
 function preview(){
  return `<div class="pref-scene" aria-label="工作区外观预览"><div class="pref-mini" aria-hidden="true">
   <div class="mini-rail">${['sound','home','clone','image','queue','design'].map(ico).join('')}</div>
   <div class="mini-main"><div class="spread"><b>声音克隆</b><span id="miniEngine" class="pill"></span></div>
    <div class="mini-wave"><strong>${ico('sound')} 克隆配音</strong>${brandWave()}
    <div id="miniPlayer">${ico('play')}<div>${Array.from({length:56},(_,i)=>`<i style="height:${16+Math.abs(Math.sin(i*1.23)*Math.cos(i*.28))*83}%"></i>`).join('')}</div>00:18</div></div>
    <div class="spread" id="miniMetrics"><i class="dot"></i><span></span><span></span><span></span></div>
   </div></div></div>`
 }
 function general(){
  const modes=[['light','浅色','sun'],['dark','深色','moon'],['system','跟随系统','']];
  return `<section class="box glass pref-card appearance">
   <div class="spread wrap"><h3>工作室外观</h3><div class="tabs pref-mode" role="group" aria-label="明暗模式">${modes.map(([k,n,i])=>`<button type="button" data-mode="${k}">${i?ico(i):''}${n}</button>`).join('')}</div></div>
   ${preview()}
   <div class="spread"><b>主题配色</b><strong id="themeName"></strong></div>
   <div class="spread swatches wrap"><div class="row">${palettes.map(([n,a,b],i)=>`<button type="button" data-swatch="${i}" title="${n}" aria-label="${n}" style="--left:${a};--right:${b}">${ico('check')}</button>`).join('')}</div>
    <div class="row">${['color','accent'].map((k,i)=>`<input id="${k}" aria-label="${i?'渐变色':'主题色'}" data-pref="${k}" type="color" value="${esc(value(k))}">`).join('')}<small>自定义</small></div></div>
   ${slider('glass','玻璃透明度',0,100,1)}</section>
   <div class="stack">${card('screen','工作区显示',toggle('bottomPlayer','底部播放器','配音时在底部常驻播放控件')+toggle('metrics','性能状态栏','显示 CPU、内存、GPU 和显存')+toggle('motion','界面动效','卡片悬停、光泽和切换动画'))}
   ${card('power','启动与关闭',select('start','启动页面',{home:'首页',last:'恢复上次页面',...pages},'','startup')+select('boot','启动引擎',{auto:'随应用启动',lazy:'首次生成时',manual:'手动启动'})+select('closeMode','任务或 API 运行时关闭',{ask:'每次询问',tray:'收至托盘',exit:'保存后退出'}))}</div>`
 }
 function creation(){
  return card('sound','声音克隆',
   select('cloneMode','默认克隆模式',{advanced:'高级克隆',basic:'基础克隆'},'','cmode')+
   select('format','输出格式',{wav:'WAV',flac:'FLAC',mp3:'MP3'})+
   slider('speed','默认语速',.5,2,.05)+slider('gap','多角色句间停顿',0,10,.05)+
   toggle('autoASR','自动转录','<span id="asrStatus"></span>')+
   `<button type="button" class="pref-jump soft" data-do="prefPage" data-v="models">${ico('boxes')}<span id="defaultModelName"></span>${ico('arrow')}</button>`)+
   card('image','图像编辑',select('imageEdge','局部重绘尺寸',Object.fromEntries([512,768,1024,1280,1536,2048].map(n=>[n,n+' px'])))+
   toggle('imageReference','参考遮罩背景','关闭后遮挡选区内的原始内容')+
   toggle('imageChain','连续局部编辑','生成后用新版本作底图，可回到上一步')+
   toggle('retryLock','重试时锁定提示词','换种子时沿用上次提示词，关闭后优先使用当前输入')+
   `<details><summary>云端视觉助手</summary><p class="small">每次发送图片前都需要确认。</p>${btn('imageSettings','图像引擎与视觉模型','image','tiny')}</details>
   <p class="notice">生成参数仅用于新工程，已有工程保留原参数。</p>`)
 }
 function engine(){
  const model=`<div class="pref-row"><span>内嵌 ComfyUI<small id="prefGPU"></small></span><span id="prefEngine"></span></div>`;
  const unload=toggle('unloadAfterTask','每次生成后自动卸载模型 <span class="recommend">低显存推荐</span>','每项任务结束时释放显存，下次生成需重新加载模型。');
  const idle=select('idleMinutes','空闲后释放显存',{5:'5 分钟',15:'15 分钟',30:'30 分钟',0:'仅手动'},'<span id="idleNote" hidden>自动卸载已开启，空闲计时暂停</span>');
  const paths=Object.entries({projects:'工程',outputs:'成品',backups:'自动备份'}).map(([k,t])=>{
   const path=C.paths[k],parts=path.split(/[\\/]/);
   const label=parts.length>4?[parts[0],'…',...parts.slice(-2)].join('\\'):path;
   return `<div class="row"><span>${t}</span><button type="button" data-do="reveal" class="link ell" title="${esc(path)}" data-v="${esc(path)}">${esc(label)}</button></div>`
  }).join('');
  return card('chip','本地引擎',model+unload+idle+`<small id="releaseError" class="error" role="alert" hidden></small>`+
   row('本机端口',`<input id="port" data-pref="port" type="number" min="0" max="65535" required value="${Number(value('port'))}">`,'0 为自动分配，重启后生效')+
   `<div class="row wrap pref-actions">${btn('diagnose','环境检测','chip','tiny soft')}${btn('engineOp','释放显存','refresh','tiny','free')}${btn('nav','工作流','engine','tiny','engine')}</div>
    <details><summary>运行环境</summary><div class="row wrap">${btn('runtime','安装或修复运行环境','down','tiny')}${btn('logs','日志与终端','log','tiny')}</div></details>`)+
   card('folder','存储与备份',`<details open class="pref-paths"><summary>数据目录</summary>${paths}${btn('dirs','更改数据目录','folder','tiny soft')}</details>`+
    select('autosaveSeconds','配音工程自动保存间隔',{15:'15 秒',30:'30 秒',60:'1 分钟',180:'3 分钟',300:'5 分钟'})+
    select('backupCount','保留最近备份',{5:'5 份',10:'10 份',20:'20 份',30:'30 份',50:'50 份'})+
    row('成品命名',`<select id="nameStyle">${opt({...names,custom:'自定义'},value('naming'))}</select>`)+
    `<label id="customName" class="field"><span>可用 {工程}、{类型}、{日期}、{序号}</span><input id="naming" data-pref="naming" maxlength="160" value="${esc(value('naming'))}"></label><small id="fileExample"></small>`)
 }
 function about(){
  return `<section class="box glass pref-card"><div class="pref-brand"><img src="brand.png" alt=""><h2>QF STUDIO</h2>
   <p>版本 ${esc(C.version)} · by <a target="_blank" href="https://github.com/QFeng1207">QFeng1207</a></p></div>
   ${select('updates','更新方式',{download:'自动下载，安装前确认',check:'启动时仅检查',manual:'手动检查'})}
   <div class="spread wrap pref-actions"><span id="updateSummary" role="status">${esc(S.update.msg||'从 GitHub Releases 获取更新')}</span>${btn('updates','版本与更新','refresh','soft')}</div>
   <details><summary>版本与项目地址</summary><div class="row wrap"><a target="_blank" href="https://github.com/${esc(C.repo)}">${esc(C.repo)}</a><a target="_blank" href="https://github.com/${esc(C.repo)}/releases">版本下载</a><small>Windows x64 · NVIDIA</small></div></details>
   <details><summary>开源组件与使用说明</summary><p>本版本使用 Breeze TTS 2、ComfyUI、Qwen3-ASR、Qwen Image、FFmpeg 和 WebView2。生成和转录在本机完成。请先核对模型许可并取得参考录音的授权。</p>
   <p>仅供学习与技术交流，严禁商用。请勿处理或传播违法、侵权、违反公序良俗的内容。所处理内容的权利归原作者所有，使用者承担使用产生的责任。下载、安装或使用即表示已阅读并同意本声明，如不同意请停止使用。</p>
   <div class="row wrap"><a href="https://huggingface.co/drbaph/Breeze-TTS-2-comfyui" target="_blank">模型仓库</a><a href="https://huggingface.co/BreezeBlue/Breeze-TTS-2/blob/main/LICENSE" target="_blank">模型许可</a></div></details></section>`
 }
 function pageHTML(){
  return `<div id="preferences" class="container stack">
   <div class="pref-nav" role="tablist" aria-label="设置分类">${Object.entries(tabs).map(([id,[i,title]])=>`<button type="button" id="pref-tab-${id}" role="tab" aria-controls="pref-${id}" data-do="prefPage" data-v="${id}">${ico(i)}${title}</button>`).join('')}</div>
   <div id="runtimeNotice" class="notice warnbox" ${S.runtime?'hidden':''}>未检测到引擎环境，请先安装。 ${btn('runtime','安装运行环境','down','tiny')}</div>
   ${Object.entries({general,creation,models:modelManager.panel,engine,about}).map(([k,fn])=>`<div class="pref-panel" role="tabpanel" id="pref-${k}" aria-labelledby="pref-tab-${k}" hidden>${fn()}</div>`).join('')}</div>`
 }
 function refresh(){
  if(!$('#preferences'))return;
  modelManager.refresh();
  const g=S.meter.gpu;
  $('#miniEngine').textContent=S.engine;
  $('#miniEngine').classList.toggle('ok',S.engine==='已就绪');
  $('#miniMetrics i').classList.toggle('ok',S.engine==='已就绪');
  const values=[S.meter.cpu,S.meter.ram,g?.load];
  $$('#miniMetrics span').forEach((el,i)=>el.textContent=['CPU ','内存 ','GPU '][i]+(Number.isFinite(values[i])?Math.round(values[i])+'%':'—'));
  $('#prefGPU').textContent=g?.name?g.name+' · '+Math.round(g.total/1024)+' GB':'正在检测显卡';
  $('#prefEngine').innerHTML=pill(S.engine,S.engine==='已就绪');
  $('#releaseError').hidden=!S.releaseError;$('#releaseError').textContent=S.releaseError||'';
  $('#defaultModelName').textContent='默认语音模型 · '+modelLabels[value('model')]+(S.models[value('model')].ok?'':'（安装后生效）');
  $('#asrStatus').textContent=!S.models.asr.ok?'安装转录模型后可用':value('boot')==='manual'?'手动启动引擎后，添加样本时自动补齐缺失的台词':'添加样本时自动补齐缺失的台词';
  $('#autoASR').disabled=!S.models.asr.ok;
  $('#autoASR').checked=S.models.asr.ok&&value('autoASR');
  $('#updates').disabled=S.update.busy;
  if(!queued)$('#updates').value=value('updates');
 }
 function show(id){
  if(!Object.hasOwn(tabs,id))return;
  current=id;
  if(page!=='settings')return nav('settings');
  for(const b of $$('.pref-nav button')){
   const active=b.dataset.v===id;
   b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;
   $('#pref-'+b.dataset.v).hidden=!active
  }
  $('main').scrollTop=0;refresh()
 }
 function read(el){
  const k=el.dataset.pref;
  if(el.type==='checkbox')return el.checked;
  return typeof (audioKeys.includes(k)?defaults[k]:base[k])==='number'?Number(el.value):el.value
 }
 function init(){
  $('#head').innerHTML=`<small role="status" id="prefsStatus"></small>${btn('undoPref','撤销','undo','tiny link')}${btn('wizard','配置向导','settings','tiny')}`;
  const box=$('#preferences');
  box.onclick=e=>{
   const button=e.target.closest('[data-swatch],[data-mode]');if(!button)return;
   if(button.dataset.mode)return save({theme:button.dataset.mode}).catch(err);
   const [,color,accent]=palettes[button.dataset.swatch];save({color,accent}).catch(err)
  };
  $('.pref-nav').onkeydown=e=>{
   const keys=Object.keys(tabs),n=keys.length,i=keys.indexOf(current);
   const next={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];
   if(next==null||e.altKey||e.ctrlKey||e.metaKey)return;
   e.preventDefault();show(keys[next]);$('#pref-tab-'+current).focus()
  };
  box.oninput=({target:el})=>{
   if(el.dataset.pref&&['range','color'].includes(el.type))apply({[el.dataset.pref]:read(el)})
  };
  box.onchange=({target:el})=>{
   if(el.id==='nameStyle'){
    if(el.value==='custom'){$('#customName').hidden=false;$('#naming').focus();$('#naming').select();return}
    return save({naming:el.value}).catch(err)
   }
   if(!el.dataset.pref)return;
   if(!el.reportValidity()){el.value=value(el.dataset.pref);return}
   save({[el.dataset.pref]:read(el)}).catch(err)
  };
  modelManager.init();show(current);apply();saved(queued?'保存中…':'自动保存')
 }
 Object.assign(act,{prefPage:show,undoPref:()=>undo&&!queued?save(undo,false):undefined});
 return {init,pageHTML,refresh,save,apply,autosaveTimer,flush:()=>pending}
})();
function settings(){return preferences.pageHTML()}
