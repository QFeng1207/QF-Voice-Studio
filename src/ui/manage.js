"use strict";
const sizes=n=>(n/1e9).toFixed(2)+' GB';
const modelLabels={int8:'INT8 Hybrid',bf16:'BF16',shared:'音频编解码器与配置',asr:'Qwen3-ASR 0.6B'};
function modelState(){
 return Object.entries(S.models).map(([k,v])=>`<div class="item"><strong class="grow">${modelLabels[k]}</strong><small>${sizes(v.size)}</small>${pill(v.ok?'文件齐全':'缺 '+v.missing.length+' 项',v.ok)}</div>`).join('')
}
const pathField=(k,path,label)=>`<div class="row">${field(label,`<input id="dir_${k}" value="${esc(path)}">`)}${btn('browse','选择','folder','tiny',k)}</div>`;
async function wizard(){
 const ok=await modal('配置语音工作室',`<p>项目、音色和成品保存在本机。已有原版模型时，选择原版目录或 ComfyUI 的 models 文件夹即可。</p>
 ${pathField('root',C.opts.root,'数据文件夹') }${pathField('models',C.paths.models,'模型文件夹')}${btn('detect','查找原版模型目录','folder','tiny soft')}
 <div class="notice">两款主模型可同时安装。每项任务使用一个主模型，默认优先使用 INT8 Hybrid。</div>
 <p>完整环境版已附带推理组件。轻量版请先在设置中安装运行环境。</p>`,[['go','检查模型与环境','primary'],['','稍后配置']]);
 if(!ok)return;
 const root=$('#dir_root').value.trim(),models=$('#dir_models').value.trim();
 if(!root||!models)return toast('文件夹不能为空');
 const moved=root!==C.opts.root;
 C=await api('settings',{opts:{root,models,setup:true}});S=await api('status');nav('settings');
 if(moved)toast('新数据目录在重启后生效，原目录保留')
}
function settings(){
 return `<div class="container stack"><div class="spread wrap"><h2>设置与模型</h2><div class="row">${btn('wizard','配置向导','settings')}${btn('diagnose','检测环境','chip','primary')}</div></div>
 <div id="runtimeNotice" class="notice warnbox" ${S.runtime?'hidden':''}>未检测到引擎环境，请先安装。 ${btn('runtime','安装运行环境','down','tiny')}</div>
 <div class="dashboard"><div class="box stack glass"><div class="spread"><h3>模型管理</h3><small>可用 ${sizes(S.free)}</small></div>
 <div class="row"><span class="ell grow" title="${esc(C.paths.models)}">${esc(C.paths.models)}</span>${btn('chooseModels','选择已有目录','folder','tiny')}</div>
 <div id="modelState">${modelState()}</div>
 <div class="row wrap">${check('m_int8','INT8 Hybrid',true)}${check('m_bf16','BF16',false)}${check('m_asr','自动转录',C.opts.autoASR!==false)}</div>
 <div class="row wrap">${btn('download','下载或修复','down','primary','repair')}${btn('download','完整校验','check','','check')}${btn('pauseDownload','暂停','','tiny')}</div>
 <div class="notice" id="downloadState">${esc(S.transfer.msg||'编解码器由主模型共用，校验后仅补充缺失或损坏的文件。')}</div>
 <p class="small">从 <a href="https://huggingface.co/drbaph/Breeze-TTS-2-comfyui/tree/main" target="_blank">Hugging Face 模型仓库</a> 与 <a target="_blank" href="https://huggingface.co/PedroMarinhoDev/Qwen3-ASR-ComfyUI">转录仓库</a> 下载，支持断点续传。</p></div>
 <div class="box glass stack"><h3>常规设置</h3>
 ${field('启动页面',`<select id="startup">${opt(pages,C.opts.start||'home')}</select>`)}
 ${field('启动引擎',`<select id="boot">${opt({auto:'主窗口打开后自动启动',lazy:'第一次生成时启动',manual:'手动启动'},C.opts.boot||'auto')}</select>`)}
 ${field('克隆默认模式',`<select id="cmode">${opt({basic:'基础克隆',advanced:'高级克隆'},C.opts.cloneMode||'advanced')}</select>`)}
 ${field('任务或 API 运行时关闭窗口',`<select id="closeMode">${opt({ask:'每次询问',tray:'后台继续运行',exit:'保存进度并退出'},C.opts.closeMode||'ask')}</select>`)}
 <div class="row wrap">${check('asrOpt','自动转录',C.opts.autoASR!==false)}${check('metrics','显示性能',C.opts.metrics!==false)}${check('bottomPlayer','显示底部播放器',C.opts.bottomPlayer!==false)}</div>
 <small>关闭底部播放器后，可在配音页的输出结果中试听和导出。</small>
 <div class="row">主题色 <input aria-label="主题色" type="color" id="color" value="${esc(C.opts.color||'#545aea')}"> 渐变色 <input aria-label="渐变色" type="color" id="accent" value="${esc(C.opts.accent||'#7864fa')}"></div>
 ${btn('prefs','保存设置','save','primary')}</div></div>
 <div class="box glass stack"><h3>存储与引擎</h3><div class="row wrap">${btn('dirs','数据目录','folder')}${btn('runtime','安装或修复运行环境','down')}${btn('engineOp','释放显存','chip','','free')}${btn('nav','工作流','engine','','engine')}</div>
 ${field('输出命名模板 · 可用 {工程}、{类型}、{日期}、{序号}',`<input id="naming" value="${esc(C.opts.naming||'{工程}_{类型}_{日期}_{序号}')}">`)}
 ${field('本机端口 · 0 表示自动分配，重启生效',`<input id="port" type="number" min="0" max="65535" value="${Number(C.opts.port||0)}">`)}
 ${btn('prefs','保存命名与端口','','soft')}</div>
 <div class="box glass stack"><div class="spread wrap"><h3>关于 QF Voice Studio</h3>${btn('updates','版本与更新','refresh','soft')}</div>
 <p>版本 ${esc(C.version)} · by <a target="_blank" href="https://github.com/QFeng1207">QFeng1207</a>　Windows x64 · NVIDIA</p>
 <div class="notice" id="updateSummary" role="status">${esc(S.update.msg||'从 GitHub Releases 获取更新')}</div>
 <p>本版本使用 Breeze TTS 2、ComfyUI、Qwen3-ASR、FFmpeg 和 WebView2。生成和转录在本机完成。请先核对模型许可并取得参考录音的授权。</p>
 <p>仅供学习与技术交流，严禁商用。请勿处理或传播违法、侵权、违反公序良俗的内容。所处理内容的权利归原作者所有，使用者承担使用产生的责任。下载、安装或使用即表示已阅读并同意本声明，如不同意请停止使用。</p>
 <div class="row wrap"><a href="https://github.com/${esc(C.repo)}/releases" target="_blank">版本下载</a><a href="https://huggingface.co/drbaph/Breeze-TTS-2-comfyui" target="_blank">模型仓库</a><a href="https://huggingface.co/BreezeBlue/Breeze-TTS-2/blob/main/LICENSE" target="_blank">模型许可</a></div></div></div>`
}
function enginePage(){
 return `<div class="container stack"><div class="spread wrap"><div class="row">${pill(S.engine,S.engine==='已就绪')} ${btn('engineOp','启动','play','primary','start')}${btn('engineOp','停止','stop','','stop')}${btn('engineOp','释放显存','chip','','free')}</div><div class="row">${btn('reveal','工作流目录','folder','tiny',C.paths.workflows)}${btn('restore','恢复模板','refresh','tiny')}</div></div>
 ${S.engine==='已就绪'?`<div id="comfy" aria-label="本机 ComfyUI 画布"></div>`:`<div class="box glass">${empty('engine',esc(S.msg||'启动本机引擎后，即可在此编辑、导入和导出 ComfyUI 工作流。'))}</div>`}</div>`
}
const stateText={queued:'排队中',working:'生成中',paused:'已暂停',pausing:'本段结束后暂停',cancelling:'正在取消',cancelled:'已取消',done:'已完成',failed:'失败',interrupted:'等待恢复'};
let historyLimit=250;
const selectedHistory=()=>$$('#history input:checked').map(el=>Number(el.value));
function queue(){return `<div class="container stack"><div class="spread"><h2>任务与历史</h2>${btn('reveal','输出目录','folder','',C.paths.outputs)}</div><div class="box glass"><h3>进行队列</h3><div id="running"></div></div>
 <div class="box glass"><div class="spread wrap"><h3 id="historyTitle">历史记录</h3><div id="historyTools" class="row wrap">
 ${check('historyAll','全选已显示',false)}${btn('clearHistory','清除选中','','tiny soft','selected')}${btn('clearHistory','清空历史','','tiny error','all')}</div></div>
 <div id="history"></div>${btn('moreHistory','显示更多记录','down','tiny')}</div></div>`}
function historyTools(){
 const boxes=$$('#history input'),count=selectedHistory().length;
 $('#historyTitle').textContent='历史记录 · '+S.historyCount;
 $('#historyTools').hidden=!S.historyCount;
 $('#historyAll').checked=count>0&&count===boxes.length;
 $('#historyAll').indeterminate=count>0&&count<boxes.length;
 const clear=$('#historyTools [data-v=selected]');
 clear.disabled=!count;clear.textContent=count?'清除选中（'+count+'）':'清除选中';
 $('[data-do=moreHistory]').hidden=boxes.length>=S.historyCount
}
function queueRefresh(){
 const selected=new Set(selectedHistory());
 const list=(history)=>S.jobs.filter(j=>['done','failed','cancelled'].includes(j.state)===history).map(j=>{
  const b=(op,t)=>btn('jobOp',t,'','tiny',op+':'+j.id);
  let running=j.state==='working',seconds=Math.round(j.elapsed+(running?Date.now()/1000-j.started:0));
  return `<div class="item wrap" data-job="${j.id}" draggable="${j.state==='queued'}">${history?`<input type="checkbox" aria-label="选择历史记录 #${j.id}" value="${j.id}" ${selected.has(j.id)?'checked':''}>`:''}<span class="ic">${ico(pageMode(j.mode))}</span>
  <div class="grow" style="min-width:190px"><b>#${j.id} · ${esc(j.name)}</b>　${pill(stateText[j.state],j.state==='done')}
  <p class="small">${esc(modes[j.mode])}　${esc(j.stamp)}　${seconds} 秒　${j.done} / ${j.total} ${running&&j.done?'· 约剩 '+Math.round(seconds*(j.total-j.done)/j.done)+' 秒':''}</p>
  ${history?'':`<progress value="${j.done}" max="${j.total}"></progress>`}${j.error?`<div class="error small" style="overflow-wrap:anywhere">${esc(j.error)}</div>`:''}</div>
  <div class="row wrap">
  ${j.output?btn('play','试听','play','tiny soft',j.output)+btn('reveal','定位','','tiny',j.output):''}
  ${running||j.state==='queued'?b('pause','暂停'):''}
  ${j.state==='queued'?b('first','置顶'):''}
  ${['interrupted','paused','failed','cancelled'].includes(j.state)?b('resume',history?'重试':'继续'):''}
  ${!history?b('cancel','取消'):''}
  ${history&&j.mode!=='asr'?b('edit','打开编辑'):''}
  ${j.mode==='asr'&&j.state==='done'?b('text','转录结果'):''}
  ${history?b('forget','清除记录'):''}${j.output?b('removeOutput','删除成品'):''}</div></div>`
 }).join('');
 if(!$('#running'))return;
 $('#running').innerHTML=list(false)||empty('queue','暂无等待任务');
 $('#history').innerHTML=list(true)||empty('clock','已完成、取消和失败的任务会保存在这里。');
 historyTools();
 $$('#running [data-job]').forEach(el=>{
  el.ondragstart=e=>e.dataTransfer.setData('job',el.dataset.job);
  el.ondragover=e=>e.preventDefault();el.ondrop=e=>{e.preventDefault();const id=+e.dataTransfer.getData('job');if(id)api('action',{id,op:'move',before:+el.dataset.job}).then(tick)}
 })
}
function queueInit(){
 lastJobs='';queueRefresh();
 $('#historyAll').onchange=e=>{$$('#history input').forEach(b=>b.checked=e.target.checked);historyTools()};
 $('#history').onchange=historyTools
}
Object.assign(act,{
 moreHistory:async()=>{historyLimit+=250;await tick()},
 clearHistory:async scope=>{
  const all=scope==='all',ids=all?await api('historyIds'):selectedHistory();
  if(!ids.length)return toast('没有可清除的记录');
  if(!await ask(all?'清空全部历史记录':'清除选中记录','将清除 '+ids.length+' 条历史记录，保留工程、音频和所有未结束的任务。清除后无法恢复记录。'))return;
  const n=await api('clearHistory',{ids});
  if(all)historyLimit=250;
  await tick();toast('已清除 '+n+' 条历史记录')
 },
 wizard,
 browse:async key=>{
  let el=$('#dir_'+key),f=await folder(el.value);
  if(f){if(key==='root'&&$('#dir_models').value===C.paths.models)$('#dir_models').value=f+'\\models';el.value=f}
 },
 prefs:async()=>{
  let opts={start:$('#startup').value,boot:$('#boot').value,cloneMode:$('#cmode').value,closeMode:$('#closeMode').value,autoASR:$('#asrOpt').checked,metrics:$('#metrics').checked,color:$('#color').value,accent:$('#accent').value,port:+$('#port').value,naming:$('#naming').value};
  opts.bottomPlayer=$('#bottomPlayer').checked;
  C=await api('settings',{opts});
  if(C.opts.bottomPlayer===false)act.stopAudio();
  appearance();frame();toast('已保存')
 },
 dirs:async()=>{
  const labels={models:'模型',voices:'音色',projects:'工程',outputs:'输出',presets:'参数',workflows:'工作流',database:'数据库',cache:'缓存',logs:'日志',backups:'备份'};
  if(!await modal('数据目录','<p>变更后重启生效。原文件会保留在原位置。</p>'+Object.keys(C.paths).map(k=>pathField(k,C.paths[k],labels[k])).join(''),undefined,true))return;
  const opts={};Object.keys(C.paths).forEach(k=>{let p=$('#dir_'+k).value.trim();if(p&&p!==C.paths[k])opts[k]=p});
  C=await api('settings',{opts});toast('已保存，请重启应用')
 },
 chooseModels:async()=>{let models=await folder(C.paths.models);if(models){C=await api('settings',{opts:{models,setup:true}});S=await api('status');draw()}},
 download:async v=>{
  let groups=['int8','bf16','asr'].filter(k=>$('#m_'+k).checked);
  if(!groups.length)return toast('请先勾选模型');
  const need=groups.reduce((n,k)=>n+S.models[k].need,0)+(groups.some(x=>x!=='asr')?S.models.shared.need:0);
  if(v==='repair'&&!await ask('下载与修复','预计至少下载 '+sizes(need)+'，剩余空间 '+sizes(S.free)+'。如发现损坏会备份并替换对应文件。确认已阅读并接受模型许可，保存至 '+C.paths.models+' ？'))return;
  await api('models',{groups,repair:v==='repair'});tick()
 },
 pauseDownload:()=>api('pauseDownload'),
 diagnose:async()=>{
  toast('正在检测 CUDA 与运行组件…');
  const report=await api('diagnose');
  if(await modal('环境检测',report.map(([name,ok,msg])=>`<div class="item">${pill(ok?'通过':'待处理',ok)}<b>${esc(name)}</b><span class="grow small" style="overflow-wrap:anywhere">${esc(msg)}</span></div>`).join(''),[['fix','修复运行环境','primary'],['','关闭']],true))act.runtime()
 },
 runtime:async()=>{
  const v=await modal('安装运行环境',`<p>从 GitHub 下载与 v${esc(C.version)} 匹配的运行库，自动合并分卷并校验 SHA-256。下载约 ${sizes(C.runtimeBytes)}，模型权重另行选择。</p>
  ${githubOption()}<details><summary>使用其他下载地址</summary><input id="rtUrl" aria-label="运行库 HTTPS 地址" placeholder="https://…/QF-Runtime-win64.zip">${btn('runtimeUrl','从网址下载','down','tiny')}</details>`,
  [['github','自动下载并安装','primary'],['local','选择本地包'],['','取消']]);if(!v)return;
  if(v==='github')await saveGithub();
  const path=v==='github'?'github':v==='local'?await pick('运行环境|*.zip'):$('#rtUrl').value.trim();
  if(path){await api('runtime',{path});await tick();$('#downloadState')?.scrollIntoView({block:'center'})}
 },
 runtimeUrl:()=>{if(!/^https:\/\//i.test($('#rtUrl').value.trim()))return toast('请填写 HTTPS 下载直链');finish('url')},
 engineOp:async op=>{await api('engine',{op});S=await api('status');if(page==='engine')draw();toast(op==='start'?'正在启动引擎':op==='free'?'已请求释放本程序的闲置模型':'引擎已停止')},
 restore:async()=>{if(await modal('恢复内置工作流','<p>恢复前自动备份同名文件。刷新引擎页面后可重新打开。</p><select id="tpl">'+opt(Object.fromEntries(C.templates.map(x=>[x,x])))+'</select>')){await api('restore',{name:$('#tpl').value});toast('已恢复模板')}},
 jobOp:async v=>{
  const [op,n]=v.split(':'),id=Number(n);
  if(op==='edit'||op==='text'){
   const d=await api('job',{id});
   if(op==='text')return modal('转录结果',`<textarea rows="6">${esc(d.rows[0].text)}</textarea>`,[['','关闭']]);
   d.cards=true;return loadDoc(d)
  }
  if(op==='removeOutput'&&!await ask('删除成品','仅删除该任务的混音文件，保留历史记录和片段。'))return;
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
  await sync();group='全部音色';roleId=item.role;nav('voices')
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
 return '<div class="stack">'+check('githubAuth','使用本机 GitHub 授权',C.opts.githubAuth!==false)+'<small>私有测试仓库需要此授权。通过 Git for Windows 读取已登录账号的授权，仅发送到 GitHub 官方 API，不写入设置。仓库公开后可关闭。</small></div>'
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
act.saveUpdate=async()=>{await saveGithub({updates:$('#updateMode').value});toast('更新设置已保存')};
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

