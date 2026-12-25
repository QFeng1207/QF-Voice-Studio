"use strict";
Object.assign(icons,{
 image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l6-6 4 4 3-3 5 5M16 7a1.5 1.5 0 1 0 .1 0',
 brush:'M9 14L19 3q2-1 2 1L11 16M9 14q-4-2-5 4l-2 2q7 2 9-4Z',
 erase:'M3 14l11-11 7 7-10 10H8Zm5-5 7 7m-4 4h10',
 rect:'M3 4h18v16H3z',lasso:'M6 16C-3 7 9 1 17 5s4 13-7 12m-4-3a3 3 0 1 0 .1 0M8 19q3 3 7 1',
 pan:'M3 12h18M12 3v18M6 9l-3 3 3 3m12 0 3-3-3-3M9 6l3-3 3 3m0 12-3 3-3-3',
 redo:'M20 4v6h-6m6 0a8 8 0 1 0-1 7',
 sparkle:'M10 3l2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5ZM19 2v6m-3-3h6m-2 12v4m-2-2h4',
 star:'M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',split:'M12 2v20M9 5H3v14h6m6-14h6v14h-6'
});
const imageDesk=(()=>{
 const call=(op,args={})=>api('image',{op,...args});
 const filter='图片|*.png;*.jpg;*.jpeg;*.webp;*.bmp';
 const tools={brush:'画笔',erase:'橡皮',rect:'矩形',lasso:'套索',pan:'移动'};
 const icon=(k,label,ic=k)=>`<button type="button" class="link" data-im="${k}" aria-label="${label}" title="${label}">${ico(ic)}</button>`;
 const button=(k,label,ic='',cls='tiny link')=>`<button type="button" data-im="${k}" class="${cls}">${ic?ico(ic):''}${label}</button>`;
 const num=(k,label,min,max,step=1)=>field(label,`<input type="number" id="im-${k}" min="${min}" max="${max}" step="${step}" data-value="${k}">`);
 const notice=e=>toast(e.message||String(e));
 let project=null,s=null,paint=null,tab='mask',other='original',session=0,viewId=0,loading=false,task='',saveTimer,dirty=false,maskDirty=false;
 let savePromise=Promise.resolve(),opening=null,handled=0,cache=new Map(),revision=0;
 const visible=()=>page==='image'&&!!$('#imStage');
 const version=id=>project?.versions.find(v=>v.id===id);
 const name=id=>id==='original'?'原图':'V'+String(project.versions.findIndex(v=>v.id===id)+1).padStart(2,'0');
 const selected=()=>s?.selected==='original'?'original':version(s?.selected)?.id||s?.base;
 const reroll=()=>version(s?.selected)||project?.versions.findLast(v=>v.parent===s?.base);
 const asset=async id=>{
  const pid=project.id;
  if(!cache.has(id)){
   const path=id==='original'?project.original:version(id)?.file||await call('asset',{project:pid,id});
   if(pid!==project?.id)return '';
   cache.set(id,api('@media',{path}))
  }
  return cache.get(id)
 };
 function pageHTML(){
  return `<div class="container img-desk">
   <section class="img-left">
    <div class="box glass img-work">
     <div class="spread img-title"><div class="row"><span class="img-mark">${ico('image')}</span><h3>图像编辑</h3><span class="img-sub">高分局部编辑</span></div>
      <div class="img-segment" id="imModes">${['底图','遮罩','结果','对比'].map((n,i)=>button(['base','mask','result','compare'][i],n)).join('')}</div>
     </div>
     <div class="img-toolbar" id="imTools">
      <div class="row img-group">${Object.entries(tools).map(([k,t])=>icon(k,t)).join('')}</div>
      <span class="img-sep"></span><label class="img-size"><input type="range" id="imSize" min="2" max="512" value="64" aria-label="画笔大小"><span id="imPx">64 px</span></label>
      ${icon('brushOptions','画笔硬度与不透明度','design')}
      <div class="grow"></div>${icon('undo','撤销 Ctrl+Z')+icon('redo','重做 Ctrl+Y')+icon('maskMenu','遮罩操作','menu')}
     </div>
     <div id="imStage" tabindex="0" aria-label="图像编辑画布">
      <div id="imEmpty"><div class="img-illustration"><div></div><span>${ico('image')}<i>${ico('plus')}</i></span></div>
       <h3>拖入图片，开始局部编辑</h3><p>选择一张底图，涂抹需要修改的部分</p>
       ${button('import','导入图片','up','primary')}<small>支持 PNG、JPG、WebP、BMP　·　可直接粘贴</small></div>
      <div class="img-plane" hidden><img id="imPhoto" draggable="false" alt="当前底图"><img id="imAfter" draggable="false" alt="编辑结果" hidden><canvas id="imMask" hidden></canvas><i id="imDivider" hidden></i></div>
      <div class="img-ring" hidden></div><div class="img-compare" hidden><select id="imOther" aria-label="对比基准"></select><input type="range" min="0" max="100" value="50" id="imSplit" aria-label="前后对比"><b id="imCompareName"></b></div>
     </div>
     <div class="spread img-foot"><span class="ell" id="imInfo">滚轮缩放 · 空格拖动画布</span>
      <div class="row">${icon('minus','缩小','minimize')}<button id="imZoom" data-im="fit" class="link tiny" title="适应画布">适应</button>${icon('plus','放大')+button('preview','裁剪预览','split','tiny soft')}</div></div>
    </div>
    <section class="box glass img-history"><div class="spread"><div class="row"><h4>版本记录</h4><small id="imCount">0 个版本</small></div>
     <div class="row">${button('back','回到上一步','undo')+button('restore','恢复参数')+button('adopt','用作底图','arrow','tiny soft')}</div></div>
     <div id="imFilm"><small>每次生成都会保留一个独立版本，原图始终可用。</small></div></section>
   </section>
   <section class="box glass img-panel">
    <div class="spread img-title"><h3>编辑设置</h3><div class="row">${button('check','检查引擎','chip')+icon('settings','图像引擎与视觉模型')}</div></div>
    <div class="img-scroll">
     <div class="spread"><h4>修改要求</h4>${button('library','提示词库','clock')}</div>
     <div class="img-prompt"><textarea rows="4" maxlength="4000" id="imPrompt" placeholder="描述选区要怎么改，例如把外套换成深蓝色，保留原有褶皱和光影。"></textarea>
      <div class="spread">${button('assistant','智能优化','sparkle','tiny soft')}<div class="row">${icon('originalPrompt','恢复原始要求','undo')+icon('favorite','收藏提示词','star')+icon('lock','锁定提示词')}</div></div>
     </div>
     <div class="spread img-label"><h4>参考方式</h4>${button('ref','添加参考图','plus')}</div>
     <div class="img-segment img-refmode">${button('normal','参考原内容')+button('hide','遮挡原内容')}</div>
     <small id="imHint">保留选区中的视觉信息，适合调整颜色和材质。</small>
     <div class="row" id="imRef" hidden><img alt="第二张参考图"><span class="grow">参考图 &lt;image2&gt;</span>${icon('removeRef','移除参考图','close')}</div>
     <div class="spread img-label"><h4>局部处理边长</h4><small>单位为像素</small></div>
     <div class="img-segment img-edges">${[512,768,1024,1536,2048,'自定义'].map(n=>button('edge'+n,n)).join('')}</div>
     <input id="imEdge" type="number" min="256" max="2048" step="32" hidden aria-label="自定义处理边长">
     <div class="spread img-label"><h4>随机种子</h4>${button('reuse','沿用上次','undo')}</div>
     <div class="row"><input type="text" id="imSeed" inputmode="numeric" maxlength="16" placeholder="留空，每次随机">${icon('random','恢复随机','refresh')}</div>
     <div class="spread img-label"><h4>连续编辑记忆</h4>${button('memory','添加保留项','plus')}</div>
     <div id="imMemory"></div>
     <details id="imMore"><summary>高级设置 <small>Qwen Image 2.1</small></summary>
      <div class="two">${num('steps','采样步数',1,100)+num('cfg','CFG',0,20,.1)+num('denoise','降噪强度',.01,1,.01)+num('context','上下文倍数',1,10,.05)+num('expand','遮罩扩展 / px',0,512)+num('blend','边缘混合 / px',0,256)+num('hipass','遮罩高通',0,1,.01)}
      <div><small>采样器 / 调度器</small><p>Euler · Simple</p></div></div>
      ${check('imFill','填充遮罩孔洞',true)}${check('imStrict','严格保护手绘遮罩外的像素',false)}
      <small>严格保护会限制边缘融合范围，可能出现明显接缝。</small>
      ${field('负面提示词','<textarea id="imNegative" rows="3" maxlength="4000"></textarea>')}
     </details>
    </div>
    <div class="img-submit"><div class="spread"><small id="imState" role="status">Qwen Image 2.1</small><small id="imSaved"></small></div>
     <div class="row">${button('submit','生成图片','sparkle','primary grow')+button('again','换种子','refresh','soft')}</div></div>
   </section>
  </div>`
 }
 function head(){
  $('#project').innerHTML='<span class="img-sub" id="imProject">图像编辑</span>';
  $('#head').innerHTML=button('projects','工程','folder','link')+button('import','导入','up','link')+button('export','导出 PNG','down','primary');
  $('#head').onclick=dispatch
 }
 function syncSave(){
  if(!visible())return;
  $('#imSaved').textContent=project?(dirty?'待保存':'已自动保存'):'';
  $('#imState').textContent=task||'Qwen Image 2.1 · 本机';
  for(const k of ['submit','assistant','preview'])$(`[data-im="${k}"]`).disabled=!project||loading||!!task;
  $('[data-im=again]').disabled=!reroll()?.parent||loading||!!task
 }
 function change(mask=false,unlock=false){
  if(!project)return;
  s.pendingBase=0;
  revision++;
  if(unlock){s.locked=false;s.candidate='';s.revision='';s.model='';s.raw='';lockUI()}
  if(mask)maskDirty=true;
  dirty=true;clearTimeout(saveTimer);saveTimer=setTimeout(()=>flush().catch(notice),550);syncSave();toolsUI()
 }
 function flush(){
  clearTimeout(saveTimer);
  if(!dirty||!project)return savePromise;
  const current=s,hasMask=maskDirty;
  const args={project:project.id,settings:structuredClone(current)};
  if(hasMask&&paint)args.maskData=paint.canvas.toDataURL();
  dirty=false;maskDirty=false;
  savePromise=savePromise.catch(()=>{}).then(async()=>{
   args.settings.mask=current.mask;
   current.mask=await call('save',args);
   if(current===s)syncSave()
  }).catch(e=>{if(current===s){dirty=true;maskDirty||=hasMask;syncSave()}throw e});
  return savePromise
 }
 function leave(){
  flush().catch(notice);session++;paint?.destroy();paint=null;$('#head').onclick=null
 }
 function init(){
  head();$('.img-desk').onclick=dispatch;
  const stage=$('#imStage');
  stage.ondragover=e=>{e.preventDefault();stage.classList.add('drag')};
  stage.ondragleave=()=>stage.classList.remove('drag');
  stage.ondrop=e=>{e.preventDefault();stage.classList.remove('drag');importFile(e.dataTransfer.files[0]).catch(notice)};
  load(opening).catch(notice);opening=null;checkEngine(false)
 }
 async function checkEngine(notify){
  const el=$('[data-im=check]');if(!el)return;
  el.disabled=true;el.innerHTML=ico('chip')+'检查中…';
  try{
   const url=await call('check',{passive:!notify});
   el.dataset.state=S.engine;
   el.innerHTML=ico('chip')+(url?'内嵌引擎已就绪':S.engine==='启动中'?'引擎启动中':'启动并检测');
   el.title=url?url+' · 点击重新检测':C.opts.boot==='manual'?'手动启动模式，点击启动并检测内嵌引擎':'预览或生成时自动启动工作室内嵌引擎';
   if(notify)toast('内嵌引擎、图像节点与模型均已就绪')
  }catch(e){
   el.dataset.state=S.engine;el.innerHTML=ico('chip')+'检查内嵌引擎';el.title=e.message;
   if(notify)toast(e.message)
  }finally{el.disabled=false}
 }
 async function load(request=null){
  const token=++session;
  loading=true;task='';syncSave();
  try{
   await flush();
   const data=request?.data||await call('open',{project:request?.project});
   if(!visible()||token!==session)return;
   paint?.destroy();paint=null;cache.clear();project=data;s=data?.draft;dirty=maskDirty=false;
   handled=0;other=s?.base||'original';
   if(request?.version&&version(request.version)){s.selected=request.version;change()}
   tab=version(s?.selected)?'result':'mask';
   $('#imEmpty').hidden=!!project;$('.img-plane').hidden=!project;
   $('#imProject').textContent=project?.name||'图像编辑';
   $('#imProject').title=project?.name||'';
   $('#imProject').classList.add('ell');
   bind();
   if(project){
    paint=new MaskCanvas($('#imStage'),project.width,project.height,()=>change(true,true));
    if(s.mask)await paint.load(await call('asset',{project:project.id,mask:true,id:s.mask}));
    if(token!==session)return;
    await film();await show(tab);await refUI()
   }
   toolsUI()
  }finally{if(token===session){loading=false;syncSave();live()}}
 }
 async function importFile(file){
  if(!file)return;
  if(!file.type.startsWith('image/')||file.size>40*1024*1024)return toast('请拖入图片，超过 40 MB 时请用导入按钮');
  const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file)});
  await flush();await load({data:await call('import',{name:file.name,data})})
 }
 function setOn(k,on){
  const el=document.querySelector(`[data-im="${k}"]`);
  if(el){el.classList.toggle('im-on',!!on);el.setAttribute('aria-pressed',String(!!on))}
 }
 function toolsUI(){
  if(!visible())return;
  for(const k of Object.keys(tools))setOn(k,paint?.tool===k);
  for(const k of ['undo','redo'])$(`[data-im="${k}"]`).disabled=!paint?.[k].length;
  for(const el of $$('#imTools button,#imTools input,#imModes button,.img-history button:not([data-version]),#head [data-im=export]'))if(!['undo','redo'].includes(el.dataset.im))el.disabled=!project;
  $('[data-im=back]').disabled=!version(s?.base)?.parent;
  $('[data-im=restore]').disabled=!version(s?.selected)?.parent;
  $('[data-im=adopt]').disabled=!project||!s.selected||s.selected===s.base;
  for(const k of ['result','compare'])$(`[data-im=${k}]`).disabled=!project?.versions.length;
  const v=reroll();
  $('[data-im=again]').disabled=!v?.parent||loading||!!task;
  $('[data-im=again]').title=!v?'请先生成一个版本':!v.parent?'该版本的底图已删除，可将当前结果用作新底图':
   !s.retryLock&&s.prompt.trim()?'沿用 '+name(v.id)+' 的底图和遮罩，使用当前提示词与新种子':'完整复用 '+name(v.id)+' 的底图、遮罩与参数，只更换种子';
  if(project)$('#imInfo').textContent=`${project.width} × ${project.height}　·　${s.base==='original'?'使用原图':'底图 '+name(s.base)}${tab==='result'?'　·　预览 '+name(selected()):''}`
 }
 function lockUI(){
  const locked=!!s?.locked;
  setOn('lock',locked);$('#imPrompt').readOnly=locked;
  $('[data-im=lock]').title=locked?'解锁提示词':'锁定提示词';
  $('[data-im=originalPrompt]').disabled=!s?.raw||locked
 }
 function binding(el,event,fn){el['on'+event]=fn}
 function bind(){
  const d=s||{edge:768,memory:[],steps:25,cfg:1,context:1.2,expand:50,blend:32,denoise:1,hipass:.1,fill:true};
  for(const el of $$('.img-scroll input,.img-scroll textarea,.img-scroll [data-im]'))el.disabled=!project&&!['library'].includes(el.dataset.im);
  const set=(sel,k,cb=null)=>{
   const el=$(sel),box=el.type==='checkbox';
   el[box?'checked':'value']=d[k]??'';
   binding(el,'input',()=>{
    if(!s)return;
    s[k]=box?el.checked:el.type==='number'?el.valueAsNumber:el.value;
    cb?.();change()
   })
  };
  set('#imPrompt','prompt',()=>{if(s.candidate&&s.prompt!==s.candidate)s.candidate=''});
  set('#imSeed','seed');set('#imNegative','negative');set('#imFill','fill',()=>change(false,true));set('#imStrict','strict');
  set('#imEdge','edge',()=>change(false,true));
  for(const el of $$('[data-value]'))set('#'+el.id,el.dataset.value,()=>{if(['context','expand','blend','hipass'].includes(el.dataset.value))change(false,true)});
  $('#imSize').value=64;$('#imPx').textContent='64 px';
  $('#imSize').oninput=e=>{if(paint)paint.size=+e.target.value;$('#imPx').textContent=e.target.value+' px'};
  $('#imOther').onchange=e=>{other=e.target.value;show('compare').catch(notice)};
  $('#imSplit').oninput=split;
  lockUI();modeUI();edges();memoryUI()
 }
 function modeUI(){
  setOn('normal',!s?.hide);setOn('hide',s?.hide);
  $('#imHint').textContent=s?.hide?'用蓝色遮挡选区，保留周边环境，适合移除和替换。':'沿用选区中的视觉信息，适合调整颜色和材质。'
 }
 function edges(custom=false){
  const n=s?.edge||768;
  custom||=![512,768,1024,1536,2048].includes(n);
  for(const el of $$('.img-edges button'))setOn(el.dataset.im,el.dataset.im==='edge'+(custom?'自定义':n));
  $('#imEdge').hidden=!custom;$('#imEdge').value=n
 }
 async function refUI(){
  $('#imRef').hidden=!s?.ref;
  $('[data-im=ref]').innerHTML=ico('plus')+(s?.ref?'更换参考图':'添加参考图');
  if(s?.ref)$('#imRef img').src=await asset(s.ref)
 }
 function memoryUI(){
  $('#imMemory').innerHTML=s?.memory.length?s.memory.map((m,i)=>`<div class="row im-keep"><input aria-label="本轮保留" type="checkbox" data-keep="${i}" ${m.on?'checked':''}><button class="link grow ell" data-im="editKeep${i}">${esc(m.text)}</button>${icon('delKeep'+i,'删除保留项','close')}</div>`).join(''):'<small>只保留你指定的特征，例如发色、眼镜或衣领。</small>';
  for(const e of $$('[data-keep]'))e.onchange=()=>{s.memory[+e.dataset.keep].on=e.checked;change(false,true)}
 }
 async function film(){
  const token=session;
  const ids=['original',...project.versions.map(v=>v.id)];
  const thumbs=await Promise.all(ids.map(async id=>`<div class="im-thumb">
   <button type="button" data-version="${id}" title="${esc(version(id)?.settings.prompt||'原图')}"><img loading="lazy" alt="" src="${await asset(id)}"><span>${name(id)}${id===s.base?' · 底图':''}</span></button>
   ${id==='original'?icon('deselect','取消选择原图，保留工程','close'):icon('removeVersion:'+id,'删除版本 '+name(id),'close')}
  </div>`));
  if(token!==session)return;
  $('#imCount').textContent=project.versions.length+' 个版本';$('#imFilm').innerHTML=thumbs.join('');
  $('#imOther').innerHTML=ids.map(id=>`<option value="${id}">${name(id)}</option>`).join('');
  highlight()
 }
 async function closeThumb(id){
  if(task)return toast('请等当前操作完成');
  const token=session,pid=project.id;
  if(id){
   if(!version(id))return;
   let message='将永久删除该版本的成品图片，保留原图、其他版本和任务记录。';
   if(s.base===id)message+='当前底图将切回原图。';
   if(project.versions.some(v=>v.parent===id))message+='依赖它的版本无法再按原参数重生成。';
   if(!await ask('删除版本 '+name(id),message)||token!==session)return
  }
  const desk=$('.img-desk');
  desk.inert=true;task=id?'正在删除版本…':'正在保存工程…';syncSave();
  try{
   await flush();
   if(token!==session)return;
   if(!id){
    await call('deselect',{project:pid});
    if(token===session){draw();toast('已取消选择，可从「工程」重新打开')}
    return
   }
   const {versions,reset}=await call('removeVersion',{project:pid,id});
   if(token!==session)return;
   const index=project.versions.findIndex(v=>v.id===id),wasSelected=s.selected===id;
   project.versions=versions;cache.delete(id);Object.assign(s,reset);
   if(wasSelected){
    s.selected=(versions[index]||versions.at(-1))?.id||'';
    change()
   }
   if(other===id)other=s.base;
   await film();
   await show(!versions.length&&['result','compare'].includes(tab)?'mask':tab);
   await tick()
  }finally{
   desk.inert=false;
   if(token===session){task='';syncSave();toolsUI();live()}
  }
 }
 function highlight(){
  for(const el of $$('[data-version]'))el.classList.toggle('current',el.dataset.version===(tab==='mask'||tab==='base'?s.base:selected()));
  $('#imFilm .current')?.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function split(){
  const n=$('#imSplit').value;
  $('#imAfter').style.clipPath='inset(0 0 0 '+n+'%)';$('#imDivider').style.left=n+'%'
 }
 async function show(mode){
  if(!project||!paint)return;
  const token=++viewId;
  if(['result','compare'].includes(mode)&&!s.selected&&project.versions.length)s.selected=project.versions.at(-1).id;
  const compare=mode==='compare';
  if(compare&&other===selected())other=selected()==='original'?project.versions.at(-1).id:'original';
  const a=await asset(compare?other:mode==='result'?selected():s.base);
  const b=compare?await asset(selected()):'';
  if(!visible()||token!==viewId)return;
  tab=mode;
  $('#imPhoto').src=a;$('#imMask').hidden=mode!=='mask';
  $('#imAfter').hidden=$('#imDivider').hidden=$('.img-compare').hidden=!compare;
  if(compare){$('#imAfter').src=b;$('#imOther').value=other;$('#imCompareName').textContent=name(selected());split()}
  for(const k of ['mask','base','result','compare'])setOn(k,mode===k);
  highlight();toolsUI()
 }
 async function adopt(id,restore=false,compare=false){
  await flush();
  const v=version(id);
  if(restore&&v){
   const d=structuredClone(v.settings);
   s={...d,base:v.parent,prompt:d.inputPrompt??d.prompt,selected:v.id,lastSeed:d.seed,seed:String(d.seed),lastJob:s.lastJob,
    chain:s.chain,retryLock:s.retryLock,pendingBase:0};
   delete s.inputPrompt
  }else{
   s={...s,base:id,mask:'',selected:compare?id:'',ref:'',raw:'',candidate:'',locked:false,prompt:'',revision:'',model:'',lastJob:0,pendingBase:0,
     memory:structuredClone(v?.settings.memory||[])};
   s.memory.forEach(m=>m.on=true)
  }
  dirty=true;project.draft=s;
  await flush();await load({data:project});
  if(compare)other=v.parent;
  await show(compare?'compare':'mask')
 }
 function setPrompt(text,keep=false){
  if(s.locked&&!keep)return toast('请先解锁提示词');
  s.prompt=text;$('#imPrompt').value=text;
  if(!keep){s.raw='';s.candidate='';s.model='';s.revision=''}
  lockUI();change()
 }
 async function preview(assistant=false){
  if(!project||task)return;
  if(assistant&&s.locked)return toast('提示词已锁定，可直接生成或先解锁');
  if(assistant&&!s.prompt.trim())return toast('请先输入修改要求');
  const cfg=await call('settings');
  if(assistant&&(!cfg.url||!cfg.model))return settings();
  const token=session,rev=revision;
  task='正在裁剪局部图…';syncSave();
  try{
   await flush();
   const p=await call('preview',{project:project.id});
   if(token!==session||!visible())return;
   if(revision!==rev)return toast('设置已变化，请重新预览');
   const tiles=`<div class="im-tiles">${p.images.map((url,i)=>`<figure><img src="${url}" alt="局部预览"><figcaption>${[s.hide?'已遮挡的局部图':'局部底图','有效遮罩','参考图'][i]}</figcaption></figure>`).join('')}</div>`;
   if(!assistant)return await modal('裁剪预览 · '+s.edge+' × '+s.edge,tiles+`<p>白色区域参与重绘，局部结果会回贴至 ${project.width} × ${project.height} 的底图。${s.strict?'严格保护已开启，手绘遮罩外的像素将还原。':''}</p>`,[['','关闭']],true);
   const confirm=await modal('确认发送给视觉模型',`<p>${esc(p.model)}　·　${esc(p.url)}</p>${tiles}<p>${esc(p.context.用户原话)}</p><p>保留项　${esc(p.context.生效保留项.join('、')||'无')}</p><small>仅发送以上图片、文字、图片用途与编辑规则。裁剪区域可能包含周边细节，遮挡和羽化无法保证隐私。</small>`,[['ok','发送并优化','primary'],['','取消']],true);
   if(!confirm||token!==session)return;
   task='视觉模型正在优化…';syncSave();
   const d=await call('optimize',{ticket:p.ticket});
   if(token!==session||!visible())return;
   if(d.status==='clarify')return await modal('请补充修改要求',`<p>${esc(d.question)}</p>`,[['','返回编辑','primary']]);
   await call('savePrompt',{text:d.prompt,raw:p.context.用户原话});
   if(s.locked||revision!==rev||s.prompt!==p.context.用户原话)return toast('编辑内容已变化，优化结果已存入历史');
   const apply=await modal('优化结果',`<p>${esc(s.prompt)}</p><textarea rows="6" maxlength="4000" id="imCandidate">${esc(d.prompt)}</textarea><small>可以直接修改。应用后将锁定提示词，换种子不会重复请求云端。</small>`,[['ok','应用并锁定','primary'],['','保留原文']],true);
   if(apply&&$('#imCandidate').value.trim()){
    s.raw=s.prompt;s.candidate=$('#imCandidate').value.trim();s.locked=true;s.revision=d.revision;s.model=d.model;setPrompt(s.candidate,true)
   }
  }finally{if(token===session){task='';syncSave();toolsUI()}}
 }
 async function submit(random){
  if(task||!project)return;
  const from=random?reroll():null;
  if(!from&&!s.prompt.trim())return toast('请先输入修改要求');
  const token=session;
  task='正在提交…';syncSave();
  try{
   await flush();if(!from&&!s.mask)return toast('请先涂抹需要修改的区域');
   const rev=revision;
   const info=await call('submit',{project:project.id,reroll:from?.id});
   if(token!==session)return;
   const chain=s.chain&&rev===revision;
   s.lastJob=info.job;s.lastSeed=info.seed;handled=0;change();
   if(chain)s.pendingBase=info.job;
   if(!from)await call('savePrompt',{text:s.prompt,raw:s.raw});
   await flush();toast('已加入本机队列 #'+info.job+'　种子 '+info.seed);await tick()
  }finally{if(token===session){task='';syncSave();toolsUI();live()}}
 }
 async function live(){
  if(!visible()||loading||task)return;
  const status=$('[data-im=check]');
  if(status&&!status.disabled&&status.dataset.state!==S.engine)checkEngine(false);
  if(!project)return;
  const id=s.lastJob;
  const j=S.jobs.find(x=>x.id===id);
  if(j&&j.mode==='image'&&handled!==id){
   $('#imState').textContent='#'+id+' · '+stateText[j.state];
   if(!['failed','cancelled','done'].includes(j.state))return;
   handled=id;
   if(j.state!=='done'){if(j.error)toast(j.error);return}
   if(s.pendingBase!==id&&project.versions.some(v=>v.file===j.output))return;
   const token=session;
   try{
    const versions=await call('versions',{project:project.id});
    if(token!==session||id!==s.lastJob)return;
    project.versions=versions;
    const v=versions.find(v=>v.file===j.output);
   if(!v)return;
   if(s.chain&&s.pendingBase===id&&v.parent&&!paint?.drag){
    await adopt(v.id,false,true);
    toast('已用 '+name(v.id)+' 作底图，可继续编辑或回到上一步');return
   }else if(v.parent===s.base&&!paint?.drag){
    s.selected=v.id;other=v.parent;change();await film();await show('compare')
   }else await film();
    toast('已生成 '+name(v.id)+'，拖动滑块对比')
   }catch(e){notice(e)}
  }
 }
 async function settings(){
  const cfg=await call('settings');
  const dlg=modal('图像引擎与视觉模型',`<div class="im-config stack">
   <div class="spread"><h4>工作室内嵌 ComfyUI</h4>${pill(S.engine,S.engine==='已就绪')}</div>
   <label for="imModels">图像模型目录</label>
   <div class="row"><input id="imModels" placeholder="选择 ComfyUI 的 models 文件夹" value="${esc(cfg.imageModels)}"><button type="button" id="imBrowse">${ico('folder')}选择目录</button></div>
   <small>与语音共用内嵌引擎，${C.opts.boot==='manual'?'预览或生成前请先启动引擎':'预览和生成时自动启动'}。可直接读取绘世目录里的 Qwen Image 2.1、Qwen3-VL 8B 与 VAE，无需启动绘世或复制模型。更换目录后会重启已运行的内嵌引擎。</small>
   <div class="line"></div><h4>云端提示词助手 · 可选</h4>
   ${field('兼容 OpenAI Chat Completions 的 API 地址',`<input id="imURL" type="url" placeholder="https://服务地址/v1" value="${esc(cfg.url)}">`)}
   <div class="two">${field('视觉模型名称',`<input id="imModel" placeholder="服务商提供的模型 ID" value="${esc(cfg.model)}">`)}
   ${field('API 密钥',`<input id="imKey" type="password" autocomplete="off" placeholder="${cfg.hasKey?'已加密保存，留空不变':'仅在本机加密保存'}">`)}</div>
   <div class="two">${field('温度',`<input type="number" id="imTemp" min="0" max="2" step=".1" value="${cfg.temperature}">`)}${field('最大输出长度',`<input type="number" id="imTokens" min="128" max="8192" value="${cfg.tokens}">`)}</div>
   ${cfg.hasKey?check('imClearKey','清除已保存的密钥',false):''}
   <details><summary>局部编辑专用规则 · ${esc(cfg.revision)}</summary><textarea rows="8" id="imRule">${esc(cfg.rule)}</textarea><button id="imResetRule" class="tiny link">恢复默认规则</button></details>
   <small>切换 API 地址后需要重新输入密钥。测试只会发送一张内置色块图和测试指令。</small></div>`,[['save','保存','primary'],['test','保存并测试视觉模型'],['','取消']],true);
  $('#imResetRule').onclick=()=>$('#imRule').value=cfg.defaultRule;
  $('#imBrowse').onclick=async()=>{const path=await folder($('#imModels').value);if(path)$('#imModels').value=path};
  const v=await dlg;if(!v)return;
  const data={url:$('#imURL').value,model:$('#imModel').value,imageModels:$('#imModels').value,temperature:+$('#imTemp').value,tokens:+$('#imTokens').value,rule:$('#imRule').value,key:$('#imKey').value,clear:$('#imClearKey')?.checked};
  $('#imKey').value='';
  await call('configure',data);toast('图像设置已保存');if(visible())checkEngine(false);
  if(page==='settings')await modelManager.loadImage();
  if(v==='test'){toast('正在测试视觉模型…');const r=await call('test');toast('视觉模型连接成功　'+(r.prompt||r.question))}
 }
 act.imageSettings=()=>settings().catch(notice);
 async function favorite(item){
  const text=item?.text||s.prompt;
  if(!text.trim())return toast('请先输入提示词');
  const ok=await modal('收藏提示词',`<div class="two">${field('名称',`<input id="imFavName" maxlength="80" value="${esc(item?.name||text.slice(0,20))}">`)}${field('分组',`<input id="imFavGroup" maxlength="40" value="${esc(item?.group||'常用')}">`)}</div><textarea id="imFavText" rows="4" maxlength="4000">${esc(text)}</textarea>`);
  if(!ok)return;
  await call('savePrompt',{id:item?.favorite?item.id:'',favorite:true,name:$('#imFavName').value,group:$('#imFavGroup').value,text:$('#imFavText').value,raw:item?.raw||s?.raw||''});toast('已收藏到本机提示词库')
 }
 async function library(fav=true){
  const all=await call('prompts');
  const dialog=modal('提示词库',`<div class="row"><select id="imLibFilter"><option value="fav">收藏</option><option value="history">历史</option></select><input id="imSearch" placeholder="搜索名称、分组或内容"></div><div id="imEntries"></div>`,[['','关闭']],true);
  const refresh=()=>{
   fav=$('#imLibFilter').value==='fav';
   const q=$('#imSearch').value.trim().toLowerCase();
   $('#imEntries').innerHTML=all.filter(x=>x.favorite===fav&&[x.name,x.group,x.text,x.raw].join(' ').toLowerCase().includes(q)).map(x=>`<div class="im-entry"><small>${esc(fav?x.group+' · '+x.name:new Date(x.time*1000).toLocaleString())}</small><p>${esc(x.text)}</p><div class="row"><button class="tiny soft" data-modal="use:${x.id}">使用</button><button class="tiny" data-modal="fav:${x.id}">${fav?'编辑':'收藏'}</button><button class="tiny link" data-modal="del:${x.id}">删除</button></div></div>`).join('')||empty('clock','没有匹配的提示词')
  };
  $('#imLibFilter').value=fav?'fav':'history';$('#imLibFilter').onchange=refresh;$('#imSearch').oninput=refresh;refresh();
  const [what,id]=(await dialog).split(':');if(!id)return;
  const item=all.find(r=>r.id===id);
  if(what==='use'){
   if(!s)return toast('请先导入一张图片');
   if(s.locked)return toast('请先解锁提示词');
   setPrompt(item.text);s.raw=item.raw||'';lockUI();return
  }
  if(what==='fav')await favorite(item);
  if(what==='del'&&await ask('删除这条提示词','仅删除提示词库中的记录，工程版本仍然保留。'))await call('removePrompt',{id});
  return library(fav)
 }
 async function exportPNG(mask){
  await flush();
  const id=mask?s.mask:tab==='base'||tab==='mask'?s.base:selected();
  if(!id)return toast('请先绘制遮罩');
  const path=await api('@save',{filter:'PNG 图片|*.png',path:project.name+'-'+(mask?'遮罩':name(id))+'.png'});
  if(path){await call('export',{project:project.id,id,path});toast('已导出 '+path)}
 }
 async function command(k){
  if(k==='import'){
   const path=await pick(filter);if(!path)return;
   await flush();return load({data:await call('import',{path})})
  }
  if(k==='projects'){
   const all=await call('projects');
   const id=await modal('图像工程',`<div class="stack im-projects">${all.map(p=>`<button data-modal="${p.id}" class="spread"><b class="ell">${esc(p.name)}</b><small>${p.width} × ${p.height}　${new Date(p.stamp*1000).toLocaleString()}</small></button>`).join('')||empty('folder','导入图片后会自动创建本机工程')}</div>`,[['','关闭']],true);
   if(id)return load({project:id});return
  }
  if(k==='settings')return settings();
  if(k==='library')return library();
  if(k==='check')return checkEngine(true);
  if(!project||!paint||loading)return;
  if(k==='deselect')return closeThumb();
  if(k.startsWith('removeVersion:'))return closeThumb(k.split(':')[1]);
  if(Object.hasOwn(tools,k)){paint.tool=k;return show('mask')}
  if(['base','mask','result','compare'].includes(k))return show(k);
  if(k==='plus'||k==='minus')return paint.scale(paint.zoom*(k==='plus'?1.25:.8));
  if(k==='fit')return paint.reset();
  if(k==='undo'||k==='redo'){await show('mask');return paint.history(k==='undo')}
  if(k==='brushOptions'){
   if(await modal('画笔设置',`${field('硬度',`<input type="range" min="0" max="100" id="imHard" value="${paint.hardness*100}">`)}${field('不透明度',`<input type="range" min="1" max="100" id="imOpacity" value="${paint.opacity*100}">`)}<p>按住右键擦除，按住空格或鼠标中键平移。滚轮缩放，点击百分比恢复适应画布。</p>`)){
    paint.hardness=$('#imHard').value/100;paint.opacity=$('#imOpacity').value/100
   }return
  }
  if(k==='maskMenu'){
   const v=await modal('遮罩操作','<p>导入同尺寸黑白图或透明 PNG，白色或不透明部分为修改区。</p>',[['upload','导入遮罩'],['download','导出遮罩'],['invert','反选'],['clear','清空','error']]);
   if(!v)return;
   if(v==='download')return exportPNG(true);
   await show('mask');
   if(v==='upload'){const path=await pick(filter);if(path)await paint.load(await call('mask',{project:project.id,path}),true);return}
   return paint.clear(v==='invert')
  }
  if(k==='export')return exportPNG(false);
  if(k==='preview'||k==='assistant')return preview(k==='assistant');
  if(k==='submit'||k==='again')return submit(k==='again');
  if(k==='back')return adopt(s.base,true);
  if(k==='adopt'||k==='restore')return adopt(selected(),k==='restore');
  if(k==='lock'){
   if(!s.prompt.trim())return toast('输入提示词后即可锁定');
   s.locked=!s.locked;lockUI();change();return
  }
  if(k==='favorite')return favorite();
  if(k==='originalPrompt')return setPrompt(s.raw);
  if(k==='hide'||k==='normal'){
   if(s.hide!==(k==='hide')){s.hide=k==='hide';modeUI();change(false,true)}return
  }
  if(k.startsWith('edge')){
   const n=Number(k.slice(4));
   if(n&&s.edge!==n){s.edge=n;change(false,true)}
   edges(!n);if(!n)$('#imEdge').focus();return
  }
  if(k==='reuse'||k==='random'){
   if(k==='reuse'&&s.lastSeed==='')return toast('还没有使用过的种子');
   s.seed=k==='random'?'':String(s.lastSeed);$('#imSeed').value=s.seed;change();return
  }
  if(k==='ref'||k==='removeRef'){
   if(k==='ref'){
    const path=await pick(filter);if(!path)return;
    s.ref=await call('ref',{project:project.id,path})
   }else s.ref='';
   change(false,true);return refUI()
  }
  if(k==='memory'||k.startsWith('editKeep')||k.startsWith('delKeep')){
   const n=+k.replace(/\D/g,'');
   if(k.startsWith('del'))s.memory.splice(n,1);
   else{
    const text=await inputName('后续编辑要保留什么',k==='memory'?'':s.memory[n].text);
    if(!text)return;
    if(k==='memory')s.memory.push({text,on:true});else s.memory[n].text=text
   }
   memoryUI();change(false,true)
  }
 }
 function dispatch(e){
  const el=e.target.closest('[data-im],[data-version]');if(!el||el.disabled)return;
  if(el.dataset.version){
   s.selected=el.dataset.version;other=version(s.selected)?.parent||s.base;change();show('result').catch(notice)
  }else command(el.dataset.im).catch(notice)
 }
 const mayPaint=e=>visible()&&!$('dialog').open&&!e.target.closest('textarea,input,select,[contenteditable]');
 document.addEventListener('paste',e=>{
  if(!mayPaint(e))return;
  const file=e.clipboardData.files[0];if(file){e.preventDefault();importFile(file).catch(notice)}
 });
 document.addEventListener('keydown',e=>{
  if(!mayPaint(e)||!paint)return;
  if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();paint.space=true}
  if(e.ctrlKey&&['KeyZ','KeyY'].includes(e.code)){e.preventDefault();command(e.code==='KeyZ'&&!e.shiftKey?'undo':'redo').catch(notice)}
 });
 window.addEventListener('keyup',e=>{if(e.code==='Space'&&paint)paint.space=false});
 window.addEventListener('blur',()=>{if(paint)paint.space=false});
 return {page:pageHTML,init,flush,leave,live,openJob:job=>{opening=job;nav('image')}}
})();
