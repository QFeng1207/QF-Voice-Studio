"use strict";
const modelManager=(()=>{
 const labels=modelLabels;
 const mains=['int8','bf16'],keys=Object.keys(labels);
 const preference=()=>C.opts.defaults?.model==='bf16'?'bf16':'int8';
 function current(){
  const key=preference();
  return S.models[key].ok?key:mains.find(k=>S.models[k].ok)||key
 }
 let directory='',tab='voice',saving=false,checking=false;
 const selected=new Set();
 function location(path,kind){
  const parts=path.split(/[\\/]/),short=parts.length>3?[parts[0],'…',...parts.slice(-2)].join('\\'):path;
  return `<details class="model-path"><summary>${ico('folder')}<span class="ell grow" title="${esc(path)}">${esc(short||'未关联模型目录')}</span>
   ${kind==='voice'?'<small id="modelFree"></small>':'<small>外部引用</small>'}${ico('arrow')}</summary>
   <div class="spread wrap"><small>${esc(path)}</small>${btn('chooseModels','关联已有目录','folder','tiny',kind)}</div></details>`
 }
 function row(k,icon,tone,hint){
  const label=labels[k];
  const choice=mains.includes(k)?`<label class="model-default"><input type="radio" name="defaultModel" value="${k}" aria-label="选择 ${label} 作为默认模型">默认</label>`:
   k==='asr'?' <label class="model-asr">自动转录<input type="checkbox" role="switch" id="asrOpt"></label>':'<small id="sharedHint"></small>';
  return `<div class="model-row" id="model-${k}">
   <span class="ic ${tone}">${ico(icon)}</span><div class="model-name"><b>${label}</b><small>${hint}</small></div>
   <small class="model-size">${sizes(S.models[k].size)}</small>${choice}
   <label class="model-download"><input type="checkbox" id="m_${k}" data-group="${k}" aria-label="下载 ${label}"><span>下载</span></label>
   <span class="model-ok" hidden>${ico('check')}已安装</span></div>`
 }
 function panel(){
  return `<section id="modelManager" class="box glass stack" aria-label="模型管理">
   <div class="spread"><h3>模型管理</h3><div class="tabs" role="group" aria-label="模型类别">
   ${btn('modelTab','语音','sound','tiny','voice')}${btn('modelTab','图像','image','tiny','image')}</div></div>
   <div id="modelState"><div id="voicePath"></div>
    <div class="spread model-group"><h4>语音合成</h4><small>默认单选 · 下载可多选</small></div>
    ${row('int8','sound','','轻量 · 推荐')}${row('bf16','design','violet','高精度 · 显存需求较高')}
    <div class="model-group"><h4>配套组件</h4></div>
    ${row('shared','engine','mint','两款主模型共用')}${row('asr','srt','','转录参考音频')}
    <div class="model-footer spread wrap">
     <div><b id="modelSummary" role="status"></b><small id="modelDefault"></small></div>
     <div class="row wrap">${btn('download','完整校验','check','','check')}${btn('download','下载选中项','down','primary','repair')}</div>
    </div>
    <p class="small model-sources">从 <a href="https://huggingface.co/drbaph/Breeze-TTS-2-comfyui/tree/main" target="_blank">语音模型仓库</a> 与 <a target="_blank" href="https://huggingface.co/PedroMarinhoDev/Qwen3-ASR-ComfyUI">转录仓库</a> 下载，支持断点续传。</p>
   </div>
   <div id="imageModels" hidden></div>
   <div class="notice" id="downloadState" hidden>
    <div class="spread wrap"><span id="transferMessage"></span>${btn('pauseDownload','暂停','pause','tiny')}${btn('resumeModels','继续','play','tiny')}</div>
    <progress max="100" aria-label="文件操作进度"></progress>
   </div>
  </section>`
 }
 function plan(){
  const groups=keys.filter(k=>selected.has(k)&&!S.models[k].ok);
  const shared=groups.some(k=>mains.includes(k));
  const need=groups.reduce((n,k)=>n+S.models[k].need,shared?S.models.shared.need:0);
  return {groups,shared,need}
 }
 function refresh(){
  if(!$('#modelManager'))return;
  const t=S.transfer,models=S.models,busy=t.busy;
  const installed=keys.filter(k=>models[k].ok),complete=installed.length===keys.length;
  for(const k of installed)selected.delete(k);
  if(!mains.some(k=>models[k].ok))selected.delete('shared');
  const {groups,shared,need}=plan(),preferred=preference();
  const auto=shared||!mains.some(k=>models[k].ok);
  $('#modelFree').textContent='可用 '+sizes(S.free);
  for(const k of keys){
   const input=$('#m_'+k),item=models[k],toggle=input.parentElement;
   input.checked=groups.includes(k);
   toggle.hidden=item.ok||(k==='shared'&&auto);
   input.disabled=busy;
   toggle.querySelector('span').textContent=item.damaged?'修复':'下载';
   toggle.nextElementSibling.hidden=!item.ok;
   toggle.title=item.damaged?'校验未通过，下载并替换损坏文件':item.missing.join('\n')
  }
  $('#sharedHint').textContent=models.shared.ok?'':shared?'已计入下载量':auto?'随主模型下载':'主模型必需';
  $('#sharedHint').classList.toggle('auto',auto&&!models.shared.ok);
  $('#sharedHint').classList.toggle('included',shared&&!models.shared.ok);
  for(const radio of $$('[name=defaultModel]')){
   if(!saving)radio.checked=radio.value===preferred;
   radio.disabled=saving
  }
  const asr=$('#asrOpt');
  if(!saving)asr.checked=models.asr.ok&&C.opts.autoASR!==false;
  asr.disabled=saving||!models.asr.ok;
  asr.parentElement.title=models.asr.ok?'添加音色时自动转录空白文本':'安装转录模型后可用';
  $('#modelSummary').textContent=complete?'4 组文件齐全':groups.length?`已选 ${groups.length} 项 · 预计 ${sizes(need)}`:'请勾选要下载的模型';
  const fallback=ready()&&current()!==preferred?'（暂用 '+labels[current()]+'）':'（安装后生效）';
  $('#modelDefault').textContent='新工程默认 '+labels[preferred]+(models[preferred].ok&&models.shared.ok?'':fallback);
  const verify=$('[data-do=download][data-v=check]'),download=$('[data-do=download][data-v=repair]');
  verify.hidden=busy||!installed.length;
  download.hidden=busy||complete;
  download.disabled=!groups.length;
  for(const button of $$('[data-do=chooseModels],[data-do=checkImage]'))button.disabled=busy||checking;
  $('#downloadState').hidden=!t.msg||(tab==='image'&&t.job&&!busy&&t.state!=='paused');
  const paused=t.job&&t.state==='paused';
  const message=paused?(t.job.repair?'下载已暂停':'校验已暂停')+' · '+t.job.groups.map(k=>labels[k]).join('、'):t.msg;
  $('#transferMessage').textContent=message+(busy||t.state==='paused'?' · '+t.percent+'%':'');
  $('#downloadState').classList.toggle('warnbox',t.state==='failed'||keys.some(k=>models[k].damaged));
  $('#downloadState progress').hidden=!busy&&t.state!=='paused';
  $('#downloadState progress').value=t.percent;
  $('[data-do=pauseDownload]').hidden=!busy;
  $('[data-do=resumeModels]').hidden=!paused
 }
 async function change({target}){
  const k=target.dataset.group;
  if(k){
   if(target.checked)selected.add(k);else selected.delete(k);
   if(mains.includes(k)&&target.checked)selected.delete('shared');
   refresh();return
  }
  if(saving)return;
  const opts=target.name==='defaultModel'?{model:target.value}:{autoASR:target.checked};
  saving=true;refresh();
  try{await preferences.save(opts)}
  catch(e){err(e)}
  finally{saving=false;refresh()}
 }
 async function loadImage(imageModels=''){
  const box=$('#imageModels');
  if(!box||box.hidden)return;
  const {path,files}=await api('image',{op:'models',imageModels});
  if(!box.isConnected||box.hidden)return;
  const spec={diffusion_models:['Qwen Image 2.1 BF16','image',''],text_encoders:['Qwen3-VL 8B','srt','violet'],vae:['Qwen Image VAE','engine','mint']};
  const found=files.filter(f=>f.ok).length,ok=found===files.length;
  box.innerHTML=location(path,'image')+`<div class="spread model-group"><h4>Qwen Image 2.1</h4><small>内嵌 ComfyUI</small></div>`+
   files.map(({group,name,ok})=>{
    const [label,icon,tone]=spec[group];
    return `<div class="model-row"><span class="ic ${tone}">${ico(icon)}</span><div class="model-name"><b>${label}</b><small title="${esc(name)}">${esc(group)}${ok?'':'/'+esc(name)}</small></div>
     ${ok?`<span class="model-ok">${ico('check')}已找到</span>`:pill('缺少文件',false)}</div>`
   }).join('')+`<p class="small model-sources">只读取关联目录中的模型，不复制或覆盖权重。</p>
   <div class="model-footer spread wrap"><b>已找到 ${found} / ${files.length} 个文件</b>
   <div class="row wrap">${btn('scanImage','重新扫描','refresh','tiny')}${ok?btn('checkImage','检测引擎','chip'):btn('chooseModels','关联已有目录','folder','primary','image')}</div></div>`;
  box.dataset.path=path;
  refresh()
 }
 function init(){
  if(directory!==C.paths.models){selected.clear();directory=C.paths.models}
  $('#voicePath').innerHTML=location(directory,'voice');
  $('#modelState').onchange=change;
  act.modelTab(tab)
 }
 Object.assign(act,{
  modelTab:value=>{
   tab=value;
   for(const b of $$('[data-do=modelTab]')){
    b.classList.toggle('sel',b.dataset.v===tab);
    b.setAttribute('aria-pressed',String(b.dataset.v===tab))
   }
   $('#modelState').hidden=tab!=='voice';
   $('#imageModels').hidden=tab!=='image';
   if(tab==='image')loadImage().catch(err);
   refresh()
  },
  scanImage:()=>loadImage(),
  checkImage:async(_,b)=>{
   if(checking)return;
   checking=true;b.disabled=true;b.textContent='检测中…';refresh();
   try{await api('image',{op:'check'});toast('内嵌引擎已识别图像模型')}
   finally{checking=false;await loadImage()}
  },
  chooseModels:async kind=>{
   const image=kind==='image',models=await folder(image?$('#imageModels').dataset.path:C.paths.models);
   if(!models)return;
   if(image)return loadImage(models);
   C=await api('settings',{opts:{models,setup:true}});S=await api('status');
   if($('#modelState'))init()
  },
  download:async v=>{
   const repair=v==='repair',{groups,shared,need}=plan();
   const targets=repair?groups:keys.filter(k=>S.models[k].ok);
   if(!targets.length)return toast(repair?'请先勾选模型':'还没有可校验的模型');
   if(repair){
    const names=groups.map(k=>labels[k]).join('、')+(shared&&!S.models.shared.ok?'（含共用组件）':'');
    if(!await ask('下载与修复',`${names}。预计下载 ${sizes(need)}，可用 ${sizes(S.free)}。如发现损坏会备份并替换对应文件。确认已阅读并接受模型许可，保存至 ${C.paths.models} ？`))return
   }
   await api('models',{groups:targets,repair});await tick()
  },
  pauseDownload:()=>api('pauseDownload'),
  resumeModels:async()=>{
   const {state,job}=S.transfer;
   if(state==='paused'&&job){await api('models',job);await tick()}
  }
 });
 return {panel,init,refresh,current,name:()=>labels[current()],loadImage}
})();
