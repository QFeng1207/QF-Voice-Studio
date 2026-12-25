"use strict";
const sizes=n=>(n/1e9).toFixed(2)+' GB';
const modelLabels={int8:'INT8 Hybrid',bf16:'BF16',shared:'音频编解码器与配置',asr:'Qwen3-ASR 0.6B'};
const pathField=(k,path,label)=>`<div class="row">${field(label,`<input id="dir_${k}" value="${esc(path)}">`)}${btn('browse','选择','folder','tiny',k)}</div>`;
async function wizard(){
 const ok=await modal('配置语音工作室',`<p>项目、音色和成品保存在本机。已有原版模型时，选择原版目录或 ComfyUI 的 models 文件夹即可。</p>
 ${pathField('root',C.opts.root,'数据文件夹') }${pathField('models',C.paths.models,'模型文件夹')}${btn('detect','查找原版模型目录','folder','tiny soft')}
 <div class="notice">两款主模型可同时安装。在模型管理中选择新工程的默认模型，另行勾选需要下载的文件。</div>
 <p>完整环境版已附带推理组件。轻量版请先在设置中安装运行环境。</p>`,[['go','检查模型与环境','primary'],['','稍后配置']]);
 if(!ok)return;
 const root=$('#dir_root').value.trim(),models=$('#dir_models').value.trim();
 if(!root||!models)return toast('文件夹不能为空');
 const moved=root!==C.opts.root;
 C=await api('settings',{opts:{root,models,setup:true}});S=await api('status');nav('settings');act.prefPage('models');
 if(moved)toast('新数据目录在重启后生效，原目录保留')
}
function enginePage(){
 return `<div class="container stack"><div class="spread wrap"><div class="row">${pill(S.engine,S.engine==='已就绪')} ${btn('engineOp','启动','play','primary','start')}${btn('engineOp','停止','stop','','stop')}${btn('engineOp','释放显存','chip','','free')}</div><div class="row">${btn('reveal','工作流目录','folder','tiny',C.paths.workflows)}${btn('restore','恢复模板','refresh','tiny')}</div></div>
 ${S.engine==='已就绪'?`<div id="comfy" aria-label="本机 ComfyUI 画布"></div>`:`<div class="box glass">${empty('engine',esc(S.msg||'启动本机引擎后，即可在此编辑、导入和导出 ComfyUI 工作流。'))}</div>`}</div>`
}
const stateText={queued:'排队中',working:'生成中',paused:'已暂停',pausing:'本段结束后暂停',cancelling:'正在取消',cancelled:'已取消',done:'已完成',failed:'失败',interrupted:'等待恢复'};
const historyKinds={all:'全部',audio:'音频',image:'图片'};
let historyLimit=250,historyCategory='all',lastHistory='';
const selectedHistory=()=>$$('#history input:checked').map(el=>Number(el.value));
const historyTotal=()=>S.historyCounts[historyCategory];
const historyNeedsPage=()=>$$('#history input').length<Math.min(historyLimit,historyTotal());
function queue(){return `<div class="container stack"><div class="spread"><h2>任务与历史</h2>${btn('reveal','输出目录','folder','',C.paths.outputs)}</div><div class="box glass"><h3>进行队列</h3><div id="running"></div></div>
 <div class="box glass"><div class="spread wrap history-head"><div class="row wrap"><h3 id="historyTitle">历史记录</h3>
 <div id="historyKinds" class="tabs" role="group" aria-label="历史记录分类">${Object.entries(historyKinds).map(([k,label])=>
  `<button type="button" data-do="historyKind" data-v="${k}" aria-controls="history">${ico(k==='audio'?'sound':k==='image'?'image':'grid')}${label}<span></span></button>`).join('')}</div></div>
 <div id="historyTools" class="row wrap">
 ${check('historyAll','全选已显示',false)}${btn('clearHistory','清除选中','','tiny soft','selected')}${btn('clearHistory','清空历史','','tiny error','all')}</div></div>
 <div id="history" aria-labelledby="historyTitle"></div>${btn('moreHistory','显示更多记录','down','tiny')}</div></div>`}
function historyTools(){
 const boxes=$$('#history input'),count=selectedHistory().length,total=historyTotal();
 $('#historyTools').hidden=!total;
 $('#historyAll').checked=count>0&&count===boxes.length;
 $('#historyAll').indeterminate=count>0&&count<boxes.length;
 const clear=$('#historyTools [data-v=selected]');
 clear.disabled=!count;clear.textContent=count?'清除选中（'+count+'）':'清除选中';
 const clearAll=$('#historyTools [data-v=all]');
 clearAll.textContent=clearAll.title='清空'+historyKinds[historyCategory]+'历史';
 $('[data-do=moreHistory]').hidden=boxes.length>=total
}
function jobTiming(j){
 const running=['working','pausing','cancelling'].includes(j.state);
 const seconds=Math.round(j.elapsed+(running&&j.started?Math.max(0,Date.now()/1000-j.started):0));
 const eta=j.state==='working'&&j.done>0&&j.done<j.total?' · 约剩 '+Math.round(seconds*(j.total-j.done)/j.done)+' 秒':'';
 return `${seconds} 秒　${j.done} / ${j.total}${eta}`
}
function queueRefresh(force=true){
 if(!$('#running'))return;
 const runningJobs=[],records=[];
 for(const j of S.jobs){
  if(!['done','failed','cancelled'].includes(j.state))runningJobs.push(j);
  else if(records.length<historyLimit&&(historyCategory==='all'||historyCategory===(j.mode==='image'?'image':'audio')))records.push(j)
 }
 const key=JSON.stringify(runningJobs),historyKey=JSON.stringify([historyCategory,S.historyCounts,records]);
 const list=(jobs,history,selected)=>jobs.map(j=>{
  const b=(op,t)=>btn('jobOp',t,'','tiny',op+':'+j.id);
  const running=j.state==='working';
  return `<div class="item wrap" data-job="${j.id}" draggable="${j.state==='queued'}">${history?`<input type="checkbox" aria-label="选择历史记录 #${j.id}" value="${j.id}" ${selected.has(j.id)?'checked':''}>`:''}<span class="ic">${ico(pageMode(j.mode))}</span>
  <div class="grow" style="min-width:190px"><b>#${j.id} · ${esc(j.name)}</b>　${pill(stateText[j.state],j.state==='done')}
  <p class="small">${esc(modes[j.mode])}　${esc(j.stamp)}　<span class="job-time">${jobTiming(j)}</span></p>
  ${history?'':`<progress value="${j.done}" max="${j.total}"></progress>`}${j.error?`<div class="error small" style="overflow-wrap:anywhere">${esc(j.error)}</div>`:''}</div>
  <div class="row wrap">
  ${j.output?(j.mode==='image'?'':btn('play','试听','play','tiny soft',j.output))+btn('reveal','定位','','tiny',j.output):''}
  ${running||j.state==='queued'?b('pause','暂停'):''}
  ${j.state==='queued'?b('first','置顶'):''}
  ${['interrupted','paused','failed','cancelled'].includes(j.state)?b('resume',history?'重试':'继续'):''}
  ${!history?b('cancel','取消'):''}
  ${history&&j.mode!=='asr'?b('edit','打开编辑'):''}
  ${j.mode==='asr'&&j.state==='done'?b('text','转录结果'):''}
  ${history?b('forget','清除记录'):''}${j.output?b('removeOutput','删除成品'):''}</div></div>`
 }).join('');
 if(force||historyKey!==lastHistory){
  lastHistory=historyKey;
  const selected=new Set($('#history').dataset.category===historyCategory?selectedHistory():[]);
  $('#history').dataset.category=historyCategory;
  for(const b of $$('#historyKinds button')){
   const k=b.dataset.v,active=k===historyCategory;
   b.classList.toggle('sel',active);b.setAttribute('aria-pressed',String(active));
   b.querySelector('span').textContent=S.historyCounts[k]
  }
  const message=historyTotal()?'正在加载历史记录…':historyCategory==='all'?'已完成、取消和失败的任务会保存在这里。':'暂无'+historyKinds[historyCategory]+'历史记录';
  $('#history').innerHTML=list(records,true,selected)||empty('clock',message);
  historyTools()
 }
 if(!force&&lastJobs===key)return;
 lastJobs=key;
 $('#running').innerHTML=list(runningJobs,false)||empty('queue','暂无等待任务');
 const job=active(),clock=job&&$(`#running [data-job="${job.id}"] .job-time`);
 if(clock){
  const timer=setInterval(()=>{
   if(!clock.isConnected)return clearInterval(timer);
   clock.textContent=jobTiming(job)
  },1000)
 }
 $$('#running [data-job]').forEach(el=>{
  el.ondragstart=e=>e.dataTransfer.setData('job',el.dataset.job);
  el.ondragover=e=>e.preventDefault();el.ondrop=e=>{e.preventDefault();const id=+e.dataTransfer.getData('job');if(id)api('action',{id,op:'move',before:+el.dataset.job}).then(tick)}
 })
}
function queueInit(){
 queueRefresh();
 if(historyNeedsPage())tick().catch(err);
 $('#historyAll').onchange=e=>{$$('#history input').forEach(b=>b.checked=e.target.checked);historyTools()};
 $('#history').onchange=historyTools
}
Object.assign(act,{
 historyKind:async category=>{
  if(!Object.hasOwn(historyKinds,category)||category===historyCategory)return;
  historyCategory=category;historyLimit=250;queueRefresh(false);
  if(historyNeedsPage())await tick()
 },
 moreHistory:async()=>{historyLimit+=250;await tick()},
 clearHistory:async scope=>{
  const category=historyCategory,label=category==='all'?'':historyKinds[category];
  const all=scope==='all',ids=all?await api('historyIds',{category}):selectedHistory();
  if(page!=='queue'||category!==historyCategory)return;
  if(!ids.length)return toast('没有可清除的记录');
  if(!await ask(all?'清空'+historyKinds[category]+'历史记录':'清除选中记录','将清除 '+ids.length+' 条'+label+'历史记录。工程、音频、图片和未结束的任务都会保留。清除后无法恢复记录。'))return;
  const n=await api('clearHistory',{ids,category});
  if(all)historyLimit=250;
  await tick();toast('已清除 '+n+' 条历史记录')
 },
 wizard,
 browse:async key=>{
  let el=$('#dir_'+key),f=await folder(el.value);
  if(f){if(key==='root'&&$('#dir_models').value===C.paths.models)$('#dir_models').value=f+'\\models';el.value=f}
 },
 dirs:async()=>{
  const labels={models:'模型',voices:'音色',projects:'工程',outputs:'输出',presets:'参数',workflows:'工作流',database:'数据库',cache:'缓存',logs:'日志',backups:'备份'};
  if(!await modal('数据目录','<p>变更后重启生效。原文件会保留在原位置。</p>'+Object.keys(C.paths).map(k=>pathField(k,C.paths[k],labels[k])).join(''),undefined,true))return;
  const opts={};Object.keys(C.paths).forEach(k=>{let p=$('#dir_'+k).value.trim();if(p&&p!==C.paths[k])opts[k]=p});
  C=await api('settings',{opts});if(opts.models){S=await api('status');if($('#modelManager'))modelManager.init()}toast('已保存，请重启应用')
 },
 diagnose:async()=>{
  toast('正在检测 CUDA 与运行组件…');
  const report=await api('diagnose');
  if(await modal('环境检测',report.map(([name,ok,msg])=>`<div class="item">${pill(ok?'通过':'待处理',ok)}<b>${esc(name)}</b><span class="grow small" style="overflow-wrap:anywhere">${esc(msg)}</span></div>`).join(''),[['fix','修复运行环境','primary'],['','关闭']],true))act.runtime()
 },
 runtime:async()=>{
  const v=await modal('安装运行环境',`<p>从 GitHub 下载 v${esc(C.runtimeVersion)} 运行库，自动合并分卷并校验 SHA-256。下载约 ${sizes(C.runtimeBytes)}，模型权重另行选择。</p>
  ${githubOption()}<details><summary>使用其他下载地址</summary><input id="rtUrl" aria-label="运行库 HTTPS 地址" placeholder="https://…/QF-Runtime-win64.zip">${btn('runtimeUrl','从网址下载','down','tiny')}</details>`,
  [['github','自动下载并安装','primary'],['local','选择本地包'],['','取消']]);if(!v)return;
  if(v==='github')await saveGithub();
  const path=v==='github'?'github':v==='local'?await pick('运行环境|*.zip'):$('#rtUrl').value.trim();
  if(path){await api('runtime',{path});await tick();act.prefPage('models');$('#downloadState')?.scrollIntoView({block:'center'})}
 },
 runtimeUrl:()=>{if(!/^https:\/\//i.test($('#rtUrl').value.trim()))return toast('请填写 HTTPS 下载直链');finish('url')},
 engineOp:async op=>{await api('engine',{op});S=await api('status');if(page==='engine')draw();toast(op==='start'?'正在启动引擎':op==='free'?'已请求释放本程序的闲置模型':'引擎已停止')},
 restore:async()=>{if(await modal('恢复内置工作流','<p>恢复前自动备份同名文件。刷新引擎页面后可重新打开。</p><select id="tpl">'+opt(Object.fromEntries(C.templates.map(x=>[x,x])))+'</select>')){await api('restore',{name:$('#tpl').value});toast('已恢复模板')}},
 jobOp:async v=>{
  const [op,n]=v.split(':'),id=Number(n);
  if(op==='edit'||op==='text'){
   const d=await api('job',{id});
   if(d.mode==='image')return imageDesk.openJob(d);
   if(op==='text')return modal('转录结果',`<textarea rows="6">${esc(d.rows[0].text)}</textarea>`,[['','关闭']]);
   d.cards=true;return loadDoc(d)
  }
  if(op==='removeOutput'){
   const image=S.jobs.find(j=>j.id===id)?.mode==='image';
   const message=image?`将永久删除任务 #${id} 的成品图片，保留原图、其他版本和历史记录。若当前草稿用它作底图，将切回原图。依赖它的版本无法再按原参数重生成。`:'仅删除该任务的混音文件，保留历史记录和片段。';
   if(!await ask('删除成品',message))return
  }
  if(op==='cancel'&&!await ask('取消生成','保留已完成的片段，重启不会自动继续此任务。'))return;
  await api('action',{op,id});await tick()
 }
});


let group='全部音色',roleId='',voiceList=false,search='';
function selectedRole(){return C.lib.roles.find(r=>r.id===roleId)}
const roleSamples=r=>C.lib.samples.filter(s=>s.role===r.id);
function voices(){
 let roles=C.lib.roles.filter(r=>{
  let ss=roleSamples(r);
  return (group==='全部音色'||(group==='收藏'&&r.fav)||(group==='最近使用'&&ss.some(x=>x.used))||r.group===group)&&matchesVoice([r.group,r.name,...ss.flatMap(s=>[s.name,...s.tags||[]])].join(' ').toLowerCase(),searchTokens(search))
 });
 if(group==='最近使用')roles.sort((a,b)=>Math.max(...roleSamples(b).map(s=>s.used))-Math.max(...roleSamples(a).map(s=>s.used)));
 if(!roles.some(r=>r.id===roleId))roleId=roles[0]?.id||'';
 let r=selectedRole();
 return `<div class="container stack"><div class="spread wrap"><div class="row"><input id="search" aria-label="音色搜索" placeholder="搜索角色或音色样本" value="${esc(search)}">${btn('voiceLayout',voiceList?'卡片':'列表','menu','tiny')}${btn('refresh','刷新','refresh','tiny')}</div><div class="row">${btn('importVoices','导入原版音色','folder')}${btn('addVoice','添加音色','plus','primary')}</div></div>
 <div class="roles"><div class="box stack glass" style="padding:14px"><h3>分组</h3><div class="menu">${['全部音色','收藏','最近使用',...C.lib.groups].map(g=>btn('group',g,'',group===g?'sel':'',g)).join('')}</div>${btn('newGroup','新建分组','plus','tiny')}
 ${C.lib.groups.includes(group)&&group!=='未分组'?btn('renameGroup','重命名','','tiny')+btn('dropGroup','解散分组','','tiny'):''}</div>
 <div class="stack"><div class="spread"><h3>角色库 · ${roles.length}</h3>${btn('moveMany','批量移动','','tiny')}</div><div class="rlist ${voiceList?'list':''}">${roles.map(o=>`<button class="person ${o.id===roleId?'sel':''}" draggable="true" data-do="role" data-v="${o.id}"><span class="card-face glass">${o.avatar?`<img alt="" class="avatar" data-img="${esc(o.avatar)}">`:`<span class="avatar">${esc(o.name[0])}</span>`}<strong class="ell" style="max-width:100%">${o.fav?'★ ':''}${esc(o.name)}</strong><small>${roleSamples(o).length} 个样本</small></span></button>`).join('')}</div>
 ${roles.length?'':empty('voices','先添加录音，或从原版 voices 目录导入。')}</div>
 <div class="box glass stack">${r?`<div class="spread"><h3 class="ell">${esc(r.name)}</h3>${btn('favorite',r.fav?'取消收藏':'收藏','star','tiny')}</div>
 <p>${esc(r.group)} · ${esc(r.note||'暂无备注')}</p><div class="row wrap">${btn('editRole','编辑角色','edit','tiny')}${btn('addVoice','追加样本','plus','tiny','role')}${btn('removeRole','删除角色','','tiny error',r.id)}</div>
 ${roleSamples(r).map(s=>`<section class="sample stack" data-sample="${s.id}">
 <div class="spread wrap"><div class="row grow"><b class="ell" title="${esc(voiceLabel(s))}">${esc(voiceParts(s).label)}</b>${r.default===s.id?pill('默认',true):btn('defaultSample','设为默认','','tiny',s.id)}</div>
 <div class="row">${btn('editSample','编辑样本','edit','tiny',s.id)}${btn('removeSample','删除','','tiny error',s.id)}</div></div>
 ${s.tags?.length?`<div class="tag-set">${voiceTags(s)}</div>`:''}
 <small>${esc(s.time)}　${(s.size/1e6).toFixed(2)} MB</small><div class="timeline" data-wave="${esc(s.file)}"></div>
 <textarea aria-label="${esc(s.name)}的转录文本" rows="3" id="tx${s.id}" placeholder="填写录音中的实际台词">${esc(voiceDrafts.get(s.id)??s.text)}</textarea>
 <div class="row wrap">${btn('play','试听','play','tiny',s.file)}${btn('transcribe','转录','','tiny',s.id)}${btn('saveSample','保存文本','','tiny soft',s.id)}${btn('use','用于克隆','','tiny',s.id)}</div></section>`).join('')||empty('sound','暂无音色，点击上方“追加样本”添加录音。')}`:empty('sound','选中角色后可试听和编辑样本')}</div></div></div>`
}
const voiceDrafts=new Map();
async function saveLib(){C.lib=await api('library',{lib:C.lib});draw()}
async function updateSample(id,changes){
 C.lib=await api('editSample',{id,...changes});
 if(changes.remove||changes.text!=null)voiceDrafts.delete(id);
 const offset=$('main').scrollTop;
 draw();$('main').scrollTop=offset
}
function voicesInit(){
 $$('[data-sample]').forEach(el=>{
  const id=el.dataset.sample;
  el.querySelector('textarea').oninput=e=>voiceDrafts.set(id,e.target.value)
 });
 $('#search').oninput=e=>{search=e.target.value;draw();$('#search').focus();$('#search').setSelectionRange(search.length,search.length)};
 $$('[data-img]').forEach(async x=>{x.src=await api('@media',{path:x.dataset.img})});
 $$('[data-wave]').forEach(async x=>{try{showPeaks(x,(await api('inspect',{file:x.dataset.wave})).peaks);x.onclick=()=>act.play(x.dataset.wave)}catch{x.textContent='录音不可用，请编辑样本并更换录音'}});
 $$('.person').forEach(x=>x.ondragstart=e=>e.dataTransfer.setData('role',x.dataset.v));
 $$('.menu button').forEach(x=>{x.ondragover=e=>e.preventDefault();x.ondrop=e=>{e.preventDefault();const r=C.lib.roles.find(r=>r.id===e.dataTransfer.getData('role'));if(r&&C.lib.groups.includes(x.dataset.v)){r.group=x.dataset.v;saveLib()}}})
}
function groupBox(g){return field('分组',`<select id="vg">${opt(Object.fromEntries(C.lib.groups.map(x=>[x,x])),g)}</select>`)}
Object.assign(act,{
 group:g=>{group=g;draw()},role:id=>{roleId=id;draw()},voiceLayout:()=>{voiceList=!voiceList;draw()},
 refresh:async()=>{await sync();draw()},favorite:()=>{let r=selectedRole();r.fav=!r.fav;return saveLib()},
 newGroup:async()=>{const g=await inputName('新建分组');if(g&&!C.lib.groups.includes(g)){C.lib.groups.push(g);group=g;await saveLib()}},
 renameGroup:async()=>{const g=await inputName('修改分组名',group);if(g&&!C.lib.groups.includes(g)){C.lib.groups[C.lib.groups.indexOf(group)]=g;C.lib.roles.filter(r=>r.group===group).forEach(r=>r.group=g);group=g;await saveLib()}},
 dropGroup:async()=>{if(await ask('解散分组','保留所有角色和样本，移至未分组。')){C.lib.groups=C.lib.groups.filter(x=>x!==group);C.lib.roles.filter(r=>r.group===group).forEach(r=>r.group='未分组');group='未分组';await saveLib()}},
 moveMany:async()=>{if(await modal('移动角色',groupBox('未分组')+`<div class="two">${C.lib.roles.map(r=>check('c'+r.id,r.name,false)).join('')}</div>`)){C.lib.roles.forEach(r=>{if($('#c'+r.id).checked)r.group=$('#vg').value});group=$('#vg').value;await saveLib()}},
 editRole:async()=>{
  let r=selectedRole();if(!await modal('角色信息',field('角色名',`<input id="rn" value="${esc(r.name)}">`)+groupBox(r.group)+field('备注',`<input id="rn2" value="${esc(r.note)}">`)+check('avatar','选择新头像',false)))return;
  const name=$('#rn').value.trim();if(!name||C.lib.roles.some(x=>x!==r&&x.name===name))return toast('请使用不重复的角色名');
  if($('#avatar').checked)r.avatar=await pick('图片|*.png;*.jpg;*.jpeg;*.webp')||r.avatar;
  Object.assign(r,{name,note:$('#rn2').value,group:$('#vg').value});await saveLib()
 },
 removeRole:async id=>{
  const r=selectedRole();
  if(r?.id!==id)return toast('角色已变更，请刷新音色库');
  const samples=roleSamples(r).map(s=>s.id);
  const note=samples.length?'及其全部 '+samples.length+' 个样本':'（空角色）';
  if(await modal('删除角色',`<p>确定从本地音色库删除「${esc(r.name)}」${note}？</p>
   <p>原录音、已保存的工程和排队任务都会保留。此操作不会撤回云端投稿。</p>`,[['','取消'],['remove','删除角色','error']])!=='remove')return;
  C.lib=await api('removeRole',{id,samples});
  for(const sid of samples)voiceDrafts.delete(sid);
  draw();toast('已从本地音色库删除「'+r.name+'」')
 },
 addVoice:async file=>{
  let r=file==='role'?selectedRole():null;
  if(!file||file==='role')file=await pick();if(!file)return;
  let name=last(file).replace(/\.[^.]+$/,'');
  const ok=await modal('添加音色',`<p>${esc(last(file))}</p>${field('角色 · 输入已有角色名可追加样本',`<input id="roleName" list="roleNames" value="${esc(r?.name||name)}"><datalist id="roleNames">${C.lib.roles.map(o=>`<option value="${esc(o.name)}">`).join('')}</datalist>`)}${groupBox(r?.group||group)}${field('样本名',`<input id="sampleName" value="${esc(name)}">`)}${field('录音对应的转录文本',`<textarea rows="3" id="refText" placeholder="留空时，若已启用自动转录且模型齐全，将自动加入转录队列。">${esc(file===doc?.result?doc.text:'')}</textarea>`)}`);
  if(!ok)return;
  const item=await api('add',{name:$('#sampleName').value.trim(),group:$('#vg').value,role:$('#roleName').value.trim(),text:$('#refText').value.trim(),file});
  await sync();group='全部音色';roleId=item.role;nav('voices');
  if(!item.text&&C.opts.autoASR!==false&&C.opts.boot==='manual'&&S.engine!=='已就绪')
   toast('样本已保存。手动启动引擎后，点击样本上的「转录」补齐台词。')
 },
 importVoices:async()=>{
  let f=await folder();if(!f)return;
  let list=await api('scan',{folder:f});if(!list.length)return toast('没有找到可导入的录音');
  const report=items=>items.map(([n,s])=>`<div class="spread"><b>${esc(n)}</b><small>${esc(s)}</small></div>`).join('');
  if(!await modal('导入预览 · '+list.length,report(list),[['yes','批量导入','primary'],['','取消']]))return;
  const result=await api('scan',{folder:f,apply:true});await sync();group='全部音色';draw();modal('导入结果',report(result),[['','完成']])
 },
 defaultSample:id=>updateSample(id,{default:true}),
 transcribe:async id=>{await api('transcribe',{id});toast('已添加转录任务')},
 saveSample:async id=>{await updateSample(id,{text:$('#tx'+id).value});toast('已保存转录文本')},
 editSample:async id=>{
  const s=C.lib.samples.find(s=>s.id===id),role=selectedRole();
  const url=await api('@media',{path:s.file}).catch(()=>'');
  const dialog=modal('编辑样本',`<p>${esc(voiceLabel(s))}</p>
   ${field('参考音色名称',`<input id="editName" maxlength="80" value="${esc(voiceParts(s).label)}" placeholder="温柔、开心、低声旁白">`)}
   ${field('音色标签',`<input id="editTags" placeholder="温柔、平静、旁白" value="${esc((s.tags||[]).join('、'))}">`)}
   <div class="spread"><small class="ell" id="recording">${url?'当前参考录音':'未找到原录音，请选择替代文件'}</small>${btn('replaceRecording','更换录音','folder','tiny')}</div>
   <audio id="sampleAudio" controls src="${esc(url)}"></audio><small id="replacementNote" hidden>请核对新录音的转录。保存后，旧工程仍可使用原录音。</small>
   ${field('录音对应的转录文本',`<textarea id="editTranscript" rows="4" placeholder="更换录音后请填写新台词，也可保存后点击转录。">${esc($('#tx'+id).value)}</textarea>`)}
   ${role.default===id?'':check('makeDefault','设为默认样本',false)}
   <div class="row">${btn('applySample','保存修改','save','primary',id)}<button data-modal="">取消</button></div>`,[]);
  await dialog
 },
 replaceRecording:async()=>{
  const file=await pick();if(!file)return;
  const info=await api('inspect',{file}),url=await api('@media',{path:file});
  $('#sampleAudio').src=url;$('#recording').dataset.file=file;
  $('#recording').textContent=last(file)+' · '+info.duration+' 秒';
  $('#editTranscript').value='';$('#replacementNote').hidden=false;$('#note').textContent=''
 },
 applySample:async(id,button)=>{
  const label=$('#editName').value.trim();if(!label)return toast('请填写样本名');
  const v=voiceParts(C.lib.samples.find(s=>s.id===id));
  const name=label===v.label?undefined:label===v.fallback?v.original:label;
  button.disabled=true;
  try{
   await updateSample(id,{name,tags:$('#editTags').value.split(/[,，、;；\s]+/).filter(Boolean),text:$('#editTranscript').value,file:$('#recording').dataset.file||'',default:!!$('#makeDefault')?.checked});
   finish('ok');toast('样本已更新')
  }finally{button.disabled=false}
 },
 removeSample:async id=>{
  const r=selectedRole(),s=C.lib.samples.find(x=>x.id===id);
  const next=roleSamples(r).find(x=>x.id!==id);
  const change=r.default!==id?'':next?'将“'+voiceParts(next).label+'”设为默认样本。':'角色会保留，可继续追加样本。';
  if(!await ask('删除音色样本','从音色库中移除“'+voiceParts(s).label+'”？'+change+'保留原录音、已保存的工程和排队任务。'))return;
  await updateSample(id,{remove:true});toast('已从音色库移除样本')
 },
 use:id=>{nav('clone');setVoice(id);change();draw()},
 tools:async file=>{
  file=file||await pick();if(!file)return;
  const info=await api('inspect',{file}),url=await api('@media',{path:file});
  const result=modal('音频工具',`<p>${esc(last(file))} · ${info.duration} 秒</p><div class="timeline" id="trimPeaks"></div><audio src="${esc(url)}" controls></audio>
  <div class="two">${field('起点（秒）','<input id="cutStart" type="number" min="0" value="0" step=".01">')}${field('终点（秒）',`<input id="cutEnd" type="number" value="${info.duration}" step=".01">`)}</div>${check('normalize','统一响度至 -16 LUFS',true)}
  <p>静音区域（秒） · ${info.silence.slice(0,18).map(x=>x.join(' – ')).join('，')||'未检出'}</p>`,[['apply','生成试听副本','primary'],['','取消']]);
  showPeaks($('#trimPeaks'),info.peaks);if(!await result)return;
  let target=await api('trim',{file,start:+$('#cutStart').value,end:+$('#cutEnd').value,normalize:$('#normalize').checked});
  const save=await modal('处理前后试听',`<p>原始录音</p><audio controls src="${esc(url)}"></audio><p>处理结果</p><audio controls src="${esc(await api('@media',{path:target}))}"></audio><small>副本已保存，原文件保留。</small>`,[['file','查看文件','primary'],['voice','存为音色'],['','关闭']]);
  if(save==='file')act.reveal(target);if(save==='voice')act.addVoice(target)
 }
});

function githubOption(){
 return '<div class="stack">'+check('githubAuth','使用本机 GitHub 授权',!!C.opts.githubAuth)+'<small>公开版本可直接下载。遇到访问限流时，可选用 Git for Windows 已登录的账号。授权仅发送到 GitHub 官方 API，不写入设置。</small></div>'
}
async function saveGithub(opts={}){
 const githubAuth=$('#githubAuth').checked;
 if(githubAuth!==!!C.opts.githubAuth||Object.keys(opts).length)C=await api('settings',{opts:{...opts,githubAuth}})
}
let seenUpdate='';
function updateFrame(){
 const u=S.update;
 const summary=u.msg||'从 GitHub Releases 获取更新';
 const text=summary+(u.busy&&u.percent?' · '+u.percent+'%':'');
 if($('#updateSummary'))$('#updateSummary').textContent=text;
 const settingsButton=$('nav [data-v=settings]');
 if(settingsButton){
  settingsButton.classList.toggle('new-version',u.new);
  settingsButton.title=u.new?'设置 · 有新版本 '+u.version:'设置'
 }
 if(u.new&&!u.busy&&!$('dialog').open&&seenUpdate!==u.version+u.state+u.ready){
  seenUpdate=u.version+u.state+u.ready;
  toast(u.ready?'新版 '+u.version+' 已就绪，可在设置中安装':u.state==='failed'?u.msg:'发现新版 '+u.version+'，可在设置中查看')
 }
 if(!$('dialog[open] #updateStatus'))return;
 const status=$('#updateStatus');
 const label=u.busy&&u.percent?'下载更新 · '+u.percent+'%':summary;
 if(status.textContent!==label)status.textContent=label;
 $('#updateBar').hidden=!u.busy;
 if(u.percent)$('#updateBar').value=u.percent;else $('#updateBar').removeAttribute('value');
 $('#updateNotes').textContent=u.new?u.notes:'';
 $('#releaseNotes').hidden=!u.new||!u.notes;
 $('#versionLabel').textContent='当前版本 '+C.version+(u.new?'　新版本 '+u.version+(u.size?' · '+(u.size/1e6).toFixed(1)+' MB':''):'');
 $('#updateMode').disabled=$('#githubAuth').disabled=u.busy;
 const buttons=$('#versionActions');
 const changed=[u.busy,u.ready,!!u.size,u.new,u.state].join();
 if(buttons.dataset.state===changed)return;
 buttons.dataset.state=changed;
 buttons.innerHTML=u.busy?btn('pauseUpdate','暂停下载','stop','tiny'):
 (u.ready?btn('installUpdate',u.installed?'安装并重启':'打开安装向导','down','primary')+btn('showUpdate','打开文件夹','folder','tiny'):
 u.new&&u.size?btn('getUpdate',u.state==='paused'?'继续下载':'下载更新','down','primary'):'')+
 btn('checkUpdate','检查更新','refresh',u.new?'tiny':'primary')+btn('saveUpdate','保存设置','save','tiny')
}
act.updates=async()=>{
 S.update=await api('releases');
 const close=modal('版本与更新',`<div class="spread wrap"><b id="versionLabel"></b><a href="https://github.com/${esc(C.repo)}/releases" target="_blank">GitHub Releases</a></div>
 <div class="notice stack"><span id="updateStatus" role="status"></span><progress aria-label="更新下载进度" id="updateBar" max="100"></progress></div>
 <details id="releaseNotes"><summary>更新说明</summary><p id="updateNotes" style="white-space:pre-wrap;overflow-wrap:anywhere"></p></details>
 ${field('更新方式',`<select id="updateMode">${opt({download:'启动时自动检查并下载，安装前确认',check:'启动时仅检查',manual:'只手动检查'},C.opts.updates||'download')}</select>`)}
 ${githubOption()}<div id="versionActions" class="row wrap"></div>`,[['','关闭']]);
 updateFrame();await close
};
act.saveUpdate=async()=>{await saveGithub({updates:$('#updateMode').value});preferences.refresh();toast('更新设置已保存')};
act.checkUpdate=async()=>{
 await saveGithub({updates:$('#updateMode').value});
 S.update=await api('releases',{check:true});updateFrame()
};
act.getUpdate=async()=>{await saveGithub({updates:$('#updateMode').value});S.update=await api('update');updateFrame()};
act.pauseUpdate=async()=>{await api('pauseUpdate');toast('正在暂停…')};
act.showUpdate=async()=>act.reveal(await api('revealUpdate'));
act.installUpdate=async()=>{
 const u=S.update;
 if(!u.ready)return;
 const ok=await modal('安装版本 '+u.version,`<p>${u.installed?'确认后将备份工程并退出工作室。安装程序会检查新版，保留原安装目录备份和现有引擎，完成后重新启动。':'当前程序从开发目录运行。确认后将退出工作室并打开独立安装向导，开发目录会保留。'}</p><p>如有正在运行的任务、下载或 API 服务，请先暂停或停止。</p>`,[['yes',u.installed?'确认安装并重启':'打开安装向导','primary'],['','取消']]);
 if(!ok)return;
 if(dirty)await autosave();
 if(dirty)return toast('工程仍有未备份的修改，请先保存');
 await api('installUpdate')
};

act.detect=async()=>{
 const choices=await api('detect');
 if(!choices.length)return toast('未在本机磁盘根目录找到原版整合包，请手动选择。');
 $('#dir_models').value=choices[0];
 toast(choices.length>1?'找到了多个整合包，已填入第一个，可手动选择。':'已找到模型，可直接使用，无需重复下载。')
};

