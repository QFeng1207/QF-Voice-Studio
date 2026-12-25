"use strict";
let speechCfg, speechDetail, speechPreview='', speechTab='overview', speechLogin=false;
const replyNames={smart:'智能短句',voice:'仅语音',both:'文字和语音',random:'随机语音',off:'仅文字'};
const apiTabs={overview:'服务概览',voices:'音色映射',apps:'应用与配对',records:'调用记录',docs:'接口文档'};
const apiStates={queued:'等待中',working:'生成中',cancelling:'取消中',done:'已完成',cancelled:'已取消',failed:'失败'};
const speechOp=(op,data={})=>api('speechControl',{op,data});
const speechAddress=()=>`http://127.0.0.1:${speechCfg?.port||9880}/v1`;
const apiSample=id=>C.lib.samples.find(s=>s.id===id);
function speechVoices(){
 return Object.entries(speechCfg?.voices||{}).map(([id,v])=>{
  const sample=apiSample(v.sample),backup=apiSample(v.backup);
  return `<div class="item wrap"><span class="ic">${ico('sound')}</span><div class="grow"><b>${esc(v.name)}</b>　<code>${esc(id)}</code><small class="ell">${esc(sample?voiceLabel(sample):'主样本已移除')}${backup?' · 备用 '+esc(voiceLabel(backup)):''}</small><small>${modes[v.mode]} · ${v.model?modelLabels[v.model]:'跟随默认模型'} · ${v.speed} 倍速 · ${v.adjust?'允许调整':'参数锁定'}</small></div>${pill(v.ready?'已就绪':'需修复',v.ready)}${btn('speechListen','试音','play','tiny',id)}${btn('speechVoice','编辑','edit','tiny',id)}${btn('speechDropVoice','移除','','tiny error',id)}</div>`
 }).join('')||empty('sound','添加第一条映射，给参考样本取一个可供应用调用的别名。')
}
function speechApps(){
 return Object.entries(speechCfg?.apps||{}).map(([id,a])=>`<div class="item wrap"><div class="grow"><b>${esc(a.name)}</b>　${pill(a.enabled?'已启用':'已停用',a.enabled)}<small class="ell">${a.bot?'AstrBot · '+replyNames[a.reply]:'密钥尾号 '+esc(a.suffix)} · ${a.voices.length} 个音色 · ${a.rpm} 次/分钟 · ${a.limit} 字/次</small></div>${btn('speechEditApp','编辑','edit','tiny',id)}${btn('speechAppToggle',a.enabled?'停用':'启用','','tiny',id)}${btn('speechAppReset','换密钥','key','tiny',id)}${btn('speechAppRemove','移除','','tiny error',id)}</div>`).join('')||empty('chip','还没有获得授权的应用。')
}
function speechRecords(st){
 const rows=(st.live||[]).concat(st.recent||[]);
 return rows.map(r=>`<div class="item wrap"><div class="grow"><b>${esc(r.app)}</b>　<code>${esc(r.voice||r.alias)}</code><small class="ell">${new Date(r.created*1000).toLocaleString()} · ${r.chars} 字 · ${r.id?r.done+' / '+r.total+' 段':'用时 '+r.elapsed.toFixed(1)+' 秒'}</small></div>${pill(apiStates[r.state],r.state==='done')}${r.id?btn('speechCancel','取消','','tiny',r.id):r.file?btn('play','试听','play','tiny',r.file):''}</div>`).join('')||empty('clock','暂无调用记录。')
}
function speechPage(){
 const c=speechCfg||{port:9880,model:'int8',idle:15,ttl:15,fast:true,voices:{},apps:{}};
 const names=Object.fromEntries(Object.entries(c.voices).map(([id,v])=>[id,v.name+' · '+id]));
 const paired=Object.values(c.apps).find(a=>a.bot);
 return `<div class="container stack speech-page">
 <div class="spread wrap"><div class="row"><h2>API 服务</h2><span id="speechStatus"></span></div>
 <div class="row wrap">${btn('speechTray','收进托盘','down','tiny')}<span id="speechSwitch"></span></div></div>
 <div class="box glass stack"><div class="spread wrap"><div class="grow"><small>本机 API 地址</small><div class="row"><code id="speechUrl">${speechAddress()}</code>${btn('speechCopy','复制','','tiny')}</div></div><div id="speechStats" class="row wrap"></div></div><small id="speechInfo" role="status"></small></div>
 <div class="tabs wrap" role="group" aria-label="API 服务分区">${Object.entries(apiTabs).map(([id,title])=>btn('speechTab',title,'',speechTab===id?'sel':'',id)).join('')}</div>
 <section data-pane="overview" class="dashboard">
 <div class="box glass stack"><div class="spread"><h3>服务配置</h3>${btn('speechWarm','预热模型','chip','tiny')}</div>
 <div class="two">${field('服务端口',`<input id="speechPort" type="number" min="1024" max="65535" value="${c.port}">`)}${field('默认模型',`<select id="speechModel">${opt({int8:'INT8 Hybrid',bf16:'BF16'},c.model)}</select>`)}</div>
 ${field('默认 API 音色',`<select id="speechDefault"><option value="">自动选择已授权音色</option>${opt(names,c.default)}</select>`)}
 <div class="two">${field('空闲释放显存（分钟，0 为关闭）',`<input id="speechIdle" type="number" min="0" max="240" value="${c.idle}">`)}${field('音频缓存时间（分钟）',`<input id="speechTtl" type="number" min="1" max="1440" value="${c.ttl}">`)}</div>
 ${C.opts.unloadAfterTask?'<small>已开启生成后自动卸载。每次 API 合成后立即释放模型，空闲计时仅用于预热。</small>':''}
 <div class="two">${check('speechLogin','登录 Windows 时启动工作室',speechLogin)}${check('speechAuto','启动工作室时开启 API',c.auto)}${check('speechPreload','开启 API 时预热模型',c.preload)}${check('speechFast','短请求优先',c.fast)}</div>
 <div class="row wrap">${btn('speechSave','保存服务配置','save','primary')}<small>更换端口前需先停止服务。</small></div></div>
 <div class="box glass stack"><div class="spread"><h3>接口测试</h3>${btn('speechTab','查看记录','clock','tiny','records')}</div>
 ${field('测试音色',`<select id="speechTestVoice"><option value="">默认音色</option>${opt(names,'')}</select>`)}
 ${field('测试文本','<textarea id="speechText" rows="4" maxlength="1000">你好，欢迎使用 QF STUDIO。</textarea>')}
 ${btn('speechTest','发送测试请求','play','primary')}
 <div class="notice">${Object.keys(names).length?'测试音频只在本机播放。接入 QQ 时，在「应用与配对」中授权 AstrBot。':'先在「音色映射」选一段带转录的样本，然后启动服务。'}</div></div>
 </section>
 <section data-pane="voices" class="box glass stack"><div class="spread"><h3>API 音色映射</h3>${btn('speechVoice','添加映射','plus','primary')}</div><small>修改参考样本后，外部程序仍然使用同一个别名。仅提供已授权的可用音色。</small><div id="speechVoices">${speechVoices()}</div></section>
 <section data-pane="apps" class="stack">
 <div class="box glass stack"><div class="spread"><div class="row"><h3>AstrBot 配对</h3>${pill(paired?(paired.enabled?'已配对':'已停用'):'未配对',!!paired?.enabled)}</div>${btn('speechPlugin','打开插件包','folder','tiny')}</div>
 <p>在同一 Windows 账户运行 AstrBot 和工作室。安装插件后，保持 QQ 的 OneBot 连接，关闭 AstrBot 内置语音合成和流式输出。</p>
 <div class="row wrap">${btn('speechPair',paired?'更新 AstrBot 配对':'生成 AstrBot 配对','chip','primary')}<small>密钥由当前 Windows 账户加密保护，插件自动读取。</small></div></div>
 <div class="box glass stack"><div class="spread"><h3>已授权应用</h3>${btn('speechEditApp','添加应用','plus','tiny')}</div><div id="speechApps">${speechApps()}</div></div></section>
 <section data-pane="records" class="box glass stack"><div class="spread"><h3>调用记录</h3>${btn('speechClear','清空记录与缓存','','tiny error')}</div><small>显示进行中的任务和最近 60 条记录。仅保留 30 天，不记录聊天正文。缓存到期后无法试听。</small><div id="speechRecords"></div></section>
 <section data-pane="docs" class="box glass stack"><h3>接入本机应用</h3><p>使用「应用与配对」创建密钥，所有接口都需要 <code>Authorization: Bearer &lt;应用密钥&gt;</code>。地址仅限本机，禁止跨域访问。</p>
 <div class="notice">OpenAI TTS API · 地址 <code>${speechAddress()}</code> · 模型 <code>breezetts2</code> · 音色 <code>${esc(c.default||'default')}</code></div>
 <h4>同步合成</h4><code>POST /v1/audio/speech · application/json</code><pre>{"input":"你好呀！","voice":"default","model":"breezetts2","response_format":"wav"}</pre><p>直接返回 WAV、MP3 或 FLAC。语速 speed 为 0.5 至 2。高级克隆允许调整时，可用 instructions 设置情绪。</p>
 <h4>服务、模型与音色</h4><code>GET /api/v1/health　 GET /v1/models　 GET /v1/voices</code>
 <h4>异步任务</h4><code>POST /api/v1/generate</code><small>使用与同步合成相同的请求体。可带 Idempotency-Key 避免重复合成。</small><code>GET /api/v1/tasks/{id}　 GET /api/v1/tasks/{id}/audio　 POST /api/v1/tasks/{id}/cancel</code>
 <h4>QQ 语音指令</h4><p>/语音状态　/音色列表　/切换音色 fish　/试听 fish　/朗读 你好呀　/情绪 自动　/语速 1.1　/语音开启 双发　/语音关闭</p></section>
 </div>`
}
function speechLive(st){
 if(!$('#speechStatus'))return;
 speechDetail=st;
 const set=(sel,html)=>{const el=$(sel);if(el._html!==html){el.innerHTML=html;el._html=html}};
 set('#speechStatus',pill(st.on?'运行中':'已停止',st.on));
 set('#speechSwitch',btn('speechToggle',st.on?'停止服务':'启动服务',st.on?'stop':'play',st.on?'':'primary'));
 const [calls,seconds,elapsed]=st.stats||[0,0,0];
 set('#speechStats',`<span>今日调用 <b>${calls}</b> 次</span><span>生成 <b>${seconds.toFixed(1)}</b> 秒</span><span>平均耗时 <b>${elapsed.toFixed(1)}</b> 秒</span>`);
 $('#speechInfo').textContent=st.error||[st.warming?'正在预热':st.active?'正在生成 · '+st.active:st.loaded?'已加载 '+st.loaded.toUpperCase():'仅允许本机调用',`${st.queued} 个请求等待中`].join('　·　');
 $('#speechPort').disabled=st.on;
 if(speechTab==='records')set('#speechRecords',speechRecords(st));
 if(speechPreview&&speechCfg){
  const entry=st.recent?.find(r=>r.ref===speechPreview);
  if(entry){
   speechPreview='';
   if(entry.file&&entry.state==='done')act.play(entry.file).catch(err);
   toast(entry.state==='done'?'测试语音已生成':'测试'+apiStates[entry.state])
  }else if(st.live&&!st.live.some(t=>t.id===speechPreview)){
   speechPreview=''
  }
 }
 $('[data-do=speechTest]').disabled=!!speechPreview;
}
async function speechRefresh(){
 [speechCfg,S,speechLogin]=await Promise.all([api('speechConfig'),api('status',{service:true}),api('@login')]);
 speechDetail=S.service;
 if(page==='api')draw()
}
function speechInit(){
 act.speechTab(speechTab);
 if(!speechCfg){
  $('.speech-page').inert=true;
  speechRefresh().catch(e=>{if($('.speech-page'))$('.speech-page').inert=false;err(e)})
 }
}
async function speechCopyText(value){
 if(!navigator.clipboard?.writeText)throw Error('当前窗口无法访问剪贴板，请手动复制');
 await navigator.clipboard.writeText(value);toast('已复制')
}
async function editApiVoice(id){
 const old=id?speechCfg.voices[id]:null;
 let v=old?{...old,alias:id}:{alias:'',name:'',backup:'',mode:'advanced',model:'',speed:1,seed:1,emotion:'',adjust:true};
 if(!old){
  const s=await chooseVoice(null,'选择 API 参考音色');if(!s)return;
  v.sample=s.id;v.name=voiceParts(s).name;
 }
 for(;;){
  const sampleButton=(key,title)=>`<div><small>${title}</small><div class="row"><b class="ell grow">${esc(apiSample(v[key])?voiceLabel(apiSample(v[key])):v[key]?'样本已移除':'未设置')}</b><button class="tiny" data-modal="${key}">选择</button>${key==='backup'&&v.backup?'<button class="tiny" data-modal="clear">清除</button>':''}</div></div>`;
  const body=`<div class="two">${field('API 别名',`<input id="apiAlias" value="${esc(v.alias)}" maxlength="48" placeholder="例如 fish" ${id?'readonly':''}>`)}${field('显示名称',`<input id="apiVoiceName" value="${esc(v.name)}" maxlength="64">`)}</div>
  ${sampleButton('sample','参考样本')}${sampleButton('backup','备用样本 · 主样本不可用时启用')}
  <div class="two">${field('克隆模式',`<select id="apiVoiceMode">${opt({advanced:'高级克隆',basic:'基础克隆'},v.mode)}</select>`)}${field('主模型',`<select id="apiVoiceModel">${opt({'':'跟随服务配置',int8:'INT8 Hybrid',bf16:'BF16'},v.model)}</select>`)}
  ${field('语速',`<input id="apiSpeed" type="number" min=".5" max="2" step=".01" value="${v.speed}">`)}${field('随机种子',`<input id="apiSeed" type="number" min="0" max="2147483647" value="${v.seed}">`)}</div>
  ${field('默认情绪 · 高级克隆',`<input id="apiEmotion" maxlength="120" value="${esc(v.emotion)}" placeholder="例如 自然、轻松">`)}
  ${check('apiAdjust','允许应用调整语速、种子、情绪和未指定的模型',v.adjust)}`;
  const answer=modal(id?'编辑 API 音色':'添加 API 音色',body,[['save','保存','primary'],['','取消']],true);
  if(v.error)$('#note').textContent=v.error;
  const mode=$('#apiVoiceMode');mode.onchange=()=>$('#apiEmotion').disabled=mode.value==='basic';mode.onchange();
  const op=await answer;if(!op)return;
  Object.assign(v,{alias:$('#apiAlias').value.trim(),name:$('#apiVoiceName').value.trim(),mode:mode.value,model:$('#apiVoiceModel').value,speed:+$('#apiSpeed').value,seed:+$('#apiSeed').value,emotion:$('#apiEmotion').value.trim(),adjust:$('#apiAdjust').checked});
  if(op==='clear'){v.backup='';continue}
  if(op==='sample'||op==='backup'){
   const s=await chooseVoice(apiSample(v[op]),op==='backup'?'选择备用样本':'更换参考样本');
   if(s)v[op]=s.id;
   continue
  }
  try{await speechOp('voice',{...v,id,emotion:v.mode==='basic'?'':v.emotion})}catch(e){v.error=e.message;continue}
  await speechRefresh();toast('已保存音色映射');return
 }
}
async function editSpeechApp(id,bot=false){
 const names=Object.entries(speechCfg.voices);
 if(!names.length)return toast('请先添加至少一个 API 音色映射');
 const old=speechCfg.apps[id];bot=old?.bot??bot;
 const a=old||{name:bot?'AstrBot':'',voices:[speechCfg.default||names[0][0]],rpm:bot?15:30,limit:800,reply:'smart',probability:30};
 const body=(bot?`<div class="two">${field('默认回复方式',`<select id="botReply">${opt(replyNames,a.reply)}</select>`)}${field('随机语音概率（%）',`<input id="botProbability" type="number" min="0" max="100" value="${a.probability}">`)}</div>
 ${field('语音指令管理员 QQ 号',`<input id="botAdmins" maxlength="240" value="${esc(a.admins)}" placeholder="逗号分隔，留空沿用 AstrBot 管理员">`)}
 <small>管理员限制只适用于指令。自动回复对启用插件的 QQ 会话生效。智能模式只朗读 120 字内的普通短句。「仅文字」保留手动试听和朗读。</small>`:field('应用名称',`<input id="speechAppName" maxlength="40" value="${esc(a.name)}" placeholder="例如 AI 桌宠">`))+
 `<div><span class="label">授权音色</span><div class="two api-grants">${names.map(([alias,v])=>check('grant_'+alias,v.name+' · '+alias,a.voices.includes(alias))).join('')}</div></div>
 <div class="two">${field('每分钟上限',`<input id="speechAppRpm" type="number" min="1" max="300" value="${a.rpm}">`)}${field('单次字符上限',`<input id="speechAppLimit" type="number" min="1" max="2000" value="${a.limit}">`)}</div>`;
 const answer=modal(bot?'AstrBot 配对':id?'编辑 API 应用':'添加 API 应用',body,[['save',bot||id?'保存':'创建并显示密钥','primary'],['','取消']],true);
 if(bot){
  const select=$('#botReply');select.onchange=()=>$('#botProbability').disabled=select.value!=='random';select.onchange()
 }
 if(!await answer)return;
 const voices=names.filter(([alias])=>$('#grant_'+alias).checked).map(([alias])=>alias);
 if(!voices.length)return toast('至少授权一个音色');
 const data={id,bot,name:bot?'AstrBot':$('#speechAppName').value.trim(),voices,rpm:+$('#speechAppRpm').value,limit:+$('#speechAppLimit').value};
 if(bot)Object.assign(data,{reply:$('#botReply').value,probability:+$('#botProbability').value,admins:$('#botAdmins').value.trim()});
 const result=await speechOp('app',data);
 await speechRefresh();
 if(result.key)await showSpeechKey(result.key);
 else toast(old?.enabled===false?'配置已保存，启用后生效':bot?'已更新本机加密配对':'应用权限已更新')
}
async function showSpeechKey(key){
 await modal('保存 API 密钥',`<p>密钥只显示一次。请复制到调用程序的安全配置中。</p><div class="row"><input id="speechKey" value="${esc(key)}" readonly>${btn('speechCopyKey','复制密钥','save','tiny')}</div><small>请使用 Authorization: Bearer 密钥</small>`,[['','完成']]);
 $('#speechKey')?.remove()
}
Object.assign(act,{
 speechTab:id=>{
  speechTab=id;
  $$('[data-pane]').forEach(el=>el.hidden=el.dataset.pane!==id);
  $$('.speech-page .tabs button').forEach(b=>{b.classList.toggle('sel',b.dataset.v===id);b.setAttribute('aria-pressed',String(b.dataset.v===id))});
  speechLive(speechDetail||S.service)
 },
 speechTray:async()=>{if(dirty)await autosave();await api('@tray')},
 speechPlugin:async()=>act.reveal(await api('@plugin')),
 speechToggle:async(_,button)=>{
  button.disabled=true;
  try{
   const stop=speechDetail?.on;
   if(stop&&speechDetail.live?.length&&!await ask('停止 API 服务','这会取消进行中的 API 请求，确认停止吗？'))return;
   await speechOp(stop?'stop':'start');await speechRefresh();toast(speechDetail.on?'API 服务已启动':'API 服务已停止')
  }finally{button.disabled=false}
 },
 speechSave:async()=>{
  const data={port:+$('#speechPort').value,model:$('#speechModel').value,default:$('#speechDefault').value,auto:$('#speechAuto').checked,preload:$('#speechPreload').checked,fast:$('#speechFast').checked,idle:+$('#speechIdle').value,ttl:+$('#speechTtl').value};
  const enabled=$('#speechLogin').checked;
  await speechOp('options',data);
  if(enabled!==speechLogin)await api('@login',{enabled});
  await speechRefresh();toast('API 服务配置已保存')
 },
 speechCopy:()=>speechCopyText(speechAddress()),
 speechCopyKey:()=>speechCopyText($('#speechKey').value),
 speechVoice:editApiVoice,
 speechDropVoice:async id=>{if(await ask('移除 API 音色','只移除映射，保留音色库录音。失去全部音色的应用将自动停用。')){await speechOp('dropVoice',{id});await speechRefresh()}},
 speechEditApp:id=>editSpeechApp(id),
 speechPair:()=>editSpeechApp(Object.keys(speechCfg.apps).find(id=>speechCfg.apps[id].bot)||'',true),
 speechAppReset:async id=>{
  if(!await ask('更换 API 密钥','旧密钥会立即失效，确认继续吗？'))return;
  const result=await speechOp('reset',{id});await speechRefresh();if(result.key)await showSpeechKey(result.key);else toast('配对密钥已更新')
 },
 speechAppToggle:async id=>{await speechOp('toggle',{id});await speechRefresh()},
 speechAppRemove:async id=>{if(await ask('移除 API 应用','该应用将立即失去调用权限。')){await speechOp('remove',{id});await speechRefresh()}},
 speechListen:id=>{act.speechTab('overview');$('#speechTestVoice').value=id;return act.speechTest()},
 speechTest:async()=>{
  if(!speechDetail?.on)return toast('请先启动服务');
  if(speechPreview)return toast('已有一个测试请求正在进行');
  const text=$('#speechText').value.trim();if(!text)return toast('请输入测试文本');
  const t=await speechOp('previewStart',{input:text,voice:$('#speechTestVoice').value,response_format:'wav'});
  speechPreview=t.id;toast('已提交测试，可在调用记录中查看进度');await tick()
 },
 speechWarm:async()=>{await speechOp('warm');toast('已请求预热');await tick()},
 speechCancel:async id=>{await speechOp('cancel',{id});await tick()},
 speechClear:async()=>{if(await ask('清空 API 记录与缓存','将清除已结束的调用记录和测试音频，正在处理的任务会继续。')){await speechOp('clear');if(!speechDetail.live?.some(t=>t.id===speechPreview))speechPreview='';await tick()}}
});
