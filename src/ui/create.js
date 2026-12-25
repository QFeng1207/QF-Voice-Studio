"use strict";
const defaults={lang:'ZH',model:'int8',speed:1,seed:1,gap:.3,format:'wav',align:'smart',fade:70,pad:250,decode:'cuda_graphs'};
const paramKeys=Object.keys(defaults).concat(['split','instruction']);
const params=()=>Object.fromEntries(paramKeys.map(k=>[k,doc[k]]));
function fresh(id){
 const mode=id==='clone'?C.opts.cloneMode||'advanced':id;
 const d={...defaults,...C.opts.defaults,mode,name:'未命名工程',text:'',rows:[],instruction:'',voice:'',naming:C.opts.naming||''};
 d.model=modelManager.current();
 d.split=d.split?.slice()||lengths(d);return d
}
const lengths=d=>d.lang==='EN'?[6,14,20,28]:[d.mode==='basic'?20:25,50,65,85];
function remember(){drafts[pageMode(doc.mode)]={doc,path,dirty}}
function change(){dirty=true;remember();if($('#saved'))$('#saved').textContent='尚未保存'}
async function saveDraft(options){
 const target=doc,key=pageMode(target.mode),before=JSON.stringify(target);
 remember();
 const file=await api('save',{doc:target,...options});
 const draft=drafts[key];
 if(draft?.doc!==target)return;
 if(!options.auto)draft.path=file||options.path;
 if(JSON.stringify(target)===before)draft.dirty=false;
 if(doc!==target)return;
 path=draft.path;dirty=draft.dirty;
 const status=$('#saved');
 if(status){status.title=path;status.textContent=dirty?'尚未保存':options.auto?'已自动备份':'已保存'}
}
function autosave(){if(doc)return saveDraft({auto:true})}
async function loadDoc(d,p=''){
 if(dirty)await autosave();
 doc=d;path=p;dirty=false;
 if(['advanced','basic'].includes(doc.mode)&&!doc.reference)doc.reference=doc.rows.find(r=>r.sample&&r.sample.id===doc.voice)?.sample;
 delete doc.redo;delete doc.completed;
 remember();delete voicePositions[pageMode(doc.mode)];nav(pageMode(doc.mode))
}
function selector(key,options,v=doc[key]){return `<select data-param="${key}">${opt(options,v)}</select>`}
function number(key,min,max,step=1){return `<input type="number" data-param="${key}" min="${min}" max="${max}" step="${step}" value="${esc(doc[key])}">`}
const quick=(k,v)=>btn('rowAction',k,'','tiny',v);
function conflict(i){
 const r=doc.rows[i];
 if(doc.mode!=='srt')return false;
 return r.start<0||r.end<=r.start||doc.rows.some((x,n)=>n!==i&&(x.role||x.voice)===(r.role||r.voice)&&r.start<x.end&&r.end>x.start)
}
function cards(){
 return doc.rows.map((r,i)=>`<div class="clip ${conflict(i)?'conflict':''}" id="card${i}">
 <div class="spread wrap"><div class="row"><input type="checkbox" class="marked" value="${i}" aria-label="选中第 ${i+1} 句"><strong>第 ${i+1} 句</strong>${r.duration?pill(r.duration.toFixed(2)+' 秒',true):''}</div>
 <div class="row">${quick('↑','up:'+i)}${quick('↓','down:'+i)}${quick('插入','insert:'+i)}${quick('删除','drop:'+i)}</div></div>
 ${multiVoice()?lineChoice(r,i):''}
 ${doc.mode==='srt'?`<div class="two">${field('开始时间（秒）',cell(i,'start',r.start,true))}${field('结束时间（秒）',cell(i,'end',r.end,true))}</div><span class="error small overlap">${conflict(i)?'时间无效或同一角色有重叠，请调整时间或语速。':''}</span>`:''}
 <textarea data-index="${i}" data-col="text" rows="2" aria-label="第 ${i+1} 句台词">${esc(r.text)}</textarea>
 <div class="row wrap">${doc.mode==='basic'?'':field('情绪',cell(i,'emotion',r.emotion||''))}<div style="width:90px">${field('语速倍率',cell(i,'speed',r.speed||1,true))}</div>
 ${r.audio?btn('play','试听','play','tiny',r.audio)+btn('redo','重做','','tiny soft',i):''}</div>
 ${r.notice?`<small class="error">${esc(r.notice)}</small>`:''}</div>`).join('')
}
const cell=(i,k,v,n=false)=>`<input data-index="${i}" data-col="${k}" value="${esc(v)}" ${n?'type="number" min="0" step=".01"':''}>`;
const moods={自然:'',温柔:'语速稍慢，带一点微笑。',开心:'语气轻快、明亮，带着笑意。',伤心:'声音低沉，语速缓慢，带着伤感。',傲娇:'语气有点倔强，带着掩饰不住的关心。',撒娇:'声音轻柔，尾音微微上扬，带着撒娇的语气。'};
function moodButtons(){
 return `<div class="moods row wrap" role="group" aria-label="情绪预设">${[...Object.keys(moods),'自定义'].map(m=>btn('mood',m,m==='自定义'?'plus':'','tiny',m)).join('')}</div>`
}
function syncMood(){
 const selected=Object.keys(moods).find(k=>moods[k]===(doc.instruction||''))||'自定义';
 for(const button of $$('.moods button'))button.setAttribute('aria-pressed',String(button.dataset.v===selected))
}
function editor(){
 const clone=page==='clone',design=page==='design',srt=page==='srt',many=srt||page==='multi';
 const modelReady=S.models[doc.model]?.ok&&S.models.shared.ok;
 const modesBar=['整段输入','逐句编辑'].map((m,i)=>Boolean(i)===Boolean(doc.cards)?`<span aria-current="true">${m}</span>`:btn('toggle',m,'','link')).join('');
 return `<div class="container stack workspace">
 ${doc.missing?.length?`<div class="notice warnbox">有 ${doc.missing.length} 个素材需要重新关联。 ${btn('relink','查找素材','','tiny')}</div>`:''}
 <div class="editor">
 <div class="box stack glass controls"><div class="spread"><h3>生成设置</h3>${btn('preset','参数预设','design','link small')}</div>
 ${clone?`<div class="tabs">${['basic','advanced'].map(m=>btn('switch',modes[m],'',doc.mode===m?'sel':'',m)).join('')}</div>`:''}
 ${design?'':voiceCard()}
 <div class="row"><label class="row model grow"><span>主模型</span>${selector('model',{int8:modelReady?'INT8 Hybrid · 推荐':'INT8 Hybrid',bf16:'BF16 · 高精度'})}</label>
 ${modelReady?'':btn('wizard','配置模型','','tiny soft')}</div>
 <div class="speaking">${field('语言',selector('lang',{ZH:'中文',EN:'English'}))}
 <div><label for="pace" class="label">语速</label><div class="row pace">
 <input id="pace" type="range" min=".5" max="2" step=".05" value="${esc(doc.speed)}">
 <label class="rate">${number('speed',.5,2,.05)}<span>×</span></label>
 <button class="link" type="button" data-do="resetSpeed" title="重置语速" aria-label="重置语速">${ico('undo')}</button></div></div></div>
 ${srt?field('时间对齐',selector('align',{smart:'智能调整',strict:'严格同步',natural:'自然语速'})):''}
 ${page==='multi'?field('角色间隔（秒）',number('gap',0,10,.05)):''}
 <div><span class="label" id="formatLabel">音频格式</span><div class="formats" role="radiogroup" aria-labelledby="formatLabel">${['wav','flac','mp3'].map(f=>`<label><input type="radio" name="format" data-param="format" value="${f}" ${doc.format===f?'checked':''}><span>${f.toUpperCase()}</span></label>`).join('')}</div></div>
 ${many?'':`<details><summary>文本分段与合并</summary><div class="two">${['最小长度','目标长度','软上限','硬上限'].map((k,i)=>field(k,`<input type="number" min="1" max="800" data-seg="${i}" value="${esc(doc.split[i])}">`)).join('')}
 ${doc.mode==='advanced'?field('渐变（毫秒）',number('fade',0,2000))+field('首尾静音（毫秒）',number('pad',0,5000)):''}</div></details>`}
 <details><summary>高级设置</summary><div class="stack"><div class="row">${field('随机种子',number('seed',0,2147483647))}${btn('random','随机种子','refresh','tiny')}</div>
 ${field('解码方式',selector('decode',{cuda_graphs:'CUDA Graphs',eager:'Eager · 兼容模式'}))}</div></details>
 </div>
 <div class="box glass stack script-panel"><div class="spread wrap"><h3>${srt?'字幕与时间轴':many?'角色与台词':'配音文本'}</h3><div class="row wrap">${srt?btn('srtImport','导入 SRT','up','tiny'):''}<div class="edit-mode" role="group" aria-label="编辑方式">${modesBar}</div></div></div>
 ${many?`<section id="casting">${castPanel()}</section>`:''}
 ${!doc.cards?`<textarea id="script" rows="5" aria-label="配音文本" placeholder="${srt?'导入 .srt 文件，或在这里粘贴带时间码的字幕':many?'小雨：雨停了，我们走吧。\n旁白：她拿起了桌上的相机。':'在这里输入或粘贴要朗读的文字…'}">${esc(doc.text)}</textarea>
 <div class="spread tools wrap"><div class="row wrap">${srt?'':btn('insertCue','插入停顿','pause','link small','pause')}${btn('insertCue','发音提示','sound','link small') }${btn('example','填入示例','','link small') }${btn('help','使用提示','hint','link small')}</div><small id="count">${doc.text.length} 字</small></div>`:
 `<div class="row wrap">${check('allRows','全选',false)}${many&&!singleVoice()?btn('assign','批量分配','voices','tiny'):''}${btn('redoSelected','重做选中','','tiny') }${btn('addRow','添加句子','plus','tiny') }${btn('example','填入示例','','link small') }${btn('help','使用提示','hint','link small')}</div><div class="clips">${cards()}</div>`}
 ${doc.mode==='basic'?'':`<div class="direction"><label for="instruction">${design?'声音描述':'情绪控制'}</label>${design?'':moodButtons()}
 <textarea id="instruction" rows="${design?2:1}" placeholder="${design?'例如，年轻女性，声音清澈、自然，带一点微笑。':'可选，输入你想要的语气或情绪…'}">${esc(doc.instruction)}</textarea></div>`}
 <div class="generate">${btn('submit','生成语音','sound','primary','now') }${btn('submit','加入队列','queue','','queue')}</div>
 ${C.opts.bottomPlayer===false&&doc.result?inlineResult():''}
 </div></div></div>`
}
function editorInit(){
 voiceEditorInit();
 if(multiVoice()&&!doc.cards&&(doc.text||doc.rows.length)&&(!doc.rows.length||voicePositions[page]))scheduleCast(0);
 const set=(id,key)=>{if($(id))$(id).oninput=e=>{
  const value=e.target.value,bulk=key==='text'&&(Math.abs(value.length-doc.text.length)>1||e.inputType==='insertFromPaste');
  doc[key]=value;change();
  if(key==='text'){$('#count').textContent=doc.text.length+' 字';scheduleCast(bulk?0:280)}
 }};
 set('#pname','name');set('#script','text');set('#instruction','instruction');
 if($('.moods')){syncMood();$('#instruction').addEventListener('input',syncMood)}
 const pace=$('#pace'),speed=$('[data-param=speed]');
 speed.setAttribute('aria-label','语速倍率');speed.required=true;
 speed.value=Number(doc.speed).toFixed(2);
 pace.oninput=()=>{speed.value=Number(pace.value).toFixed(2);doc.speed=Number(pace.value);change()};
 if($('#allRows'))$('#allRows').onchange=e=>$$('.marked').forEach(b=>b.checked=e.target.checked);
 $$('[data-param]').forEach(el=>el.onchange=()=>{
  let k=el.dataset.param;
  if(!el.checkValidity()){el.reportValidity();el.value=doc[k];return}
  doc[k]=el.type==='number'?Number(el.value):el.value;
  if(k==='speed'){pace.value=doc.speed;speed.value=doc.speed.toFixed(2)}
  if(k==='lang')doc.split=lengths(doc);
  change();if(['lang','model'].includes(k))draw()
 });
 $$('[data-seg]').forEach(el=>el.onchange=()=>{doc.split[+el.dataset.seg]=+el.value;change()});
 $$('[data-col]').forEach(el=>el.oninput=()=>{
  const i=+el.dataset.index,r=doc.rows[i],key=el.dataset.col;
  r[key]=el.type==='number'?+el.value:el.value;
  if(key==='role'){
   delete r.inherited;if(!r.assigned)inheritVoice(r);
   const target=el.closest('.line-voice').querySelector('.grow');
   target.innerHTML=roleButton(singleVoice()?selectedVoice():selectedVoice(r),singleVoice()?'chooseRef':'lineVoice',i)+(r.assigned&&!singleVoice()?btn('inherit','恢复跟随','refresh','link small',i):'');
   loadAvatars(target);refreshCast()
  }
  if(key==='text'||key==='role'||key==='start'||key==='end')combine();
  if(doc.mode==='srt')$$('.clip').forEach((c,i)=>{c.classList.toggle('conflict',conflict(i));c.querySelector('.overlap').textContent=conflict(i)?'时间无效或同一角色有重叠，请调整。':''});
  change()
 });
}
function showPeaks(el,peaks){el.innerHTML=peaks.map(p=>`<i style="height:${Math.min(100,4+p*130)}%"></i>`).join('')}
let submitted;
async function parseDoc(){
 const target=doc,{mode,text,lang,split,voice,cast,routing}=doc;
 const data=await api('parse',{doc:{mode,text,lang,split,voice,cast,routing}});
 if(doc!==target||text!==doc.text||doc.cards||doc.voice!==voice||doc.cast!==cast||doc.routing!==routing||mode!==doc.mode||lang!==doc.lang)return;
 const oldRows=doc.rows,used=new Set(),byLine=new Map();
 const identity=r=>JSON.stringify([speaker(r),r.text,r.start,r.end]);
 for(const row of oldRows){
  const key=identity(row);
  if(!byLine.has(key))byLine.set(key,[]);
  byLine.get(key).push(row)
 }
 const refs=new Map(oldRows.filter(r=>r.sample&&!r.assigned).map(r=>[speaker(r),r.sample]));
 const matched=data.map(r=>byLine.get(identity(r))?.shift());
 for(const row of matched)if(row)used.add(row);
 doc.rows=data.map((r,i)=>{
  const previous=oldRows[i],exact=matched[i];
  const old=exact||(!used.has(previous)&&previous&&speaker(previous)===speaker(r)&&previous.text===r.text?previous:null);
  if(old){
   used.add(old);
   return {...old,...(doc.mode==='srt'?{start:r.start,end:r.end}:{})}
  }
  if(previous?.assigned&&oldRows.length===data.length&&!used.has(previous)&&speaker(previous)===speaker(r)){
   return {...r,assigned:true,voice:previous.voice,sample:previous.sample}
  }
  const s=refs.get(speaker(r));if(s&&s.id===r.voice)r.sample=s;
  return r
 })
}
function combine(){
 doc.text=doc.rows.map((r,i)=>(doc.mode==='srt'?`${i+1}\n${stamp(r.start)} --> ${stamp(r.end)}\n`:'')+(multiVoice()&&speaker(r)?'【'+speaker(r)+'】':'')+r.text).join(doc.mode==='srt'?'\n\n':'\n')
}
const stamp=t=>new Date(t*1000).toISOString().slice(11,23).replace('.',',');
const marked=()=>$$('.marked:checked').map(x=>+x.value);
async function submit(how,redo){
 const target=doc;
 if(!doc.cards)await parseDoc();else combine();
 if(doc!==target||!isEditor())return;
 if(!doc.rows.length)return toast('请添加台词');
 if(redo&&!redo.length)return toast('没有选中可重做的台词');
 if(multiVoice()){
  const missing=doc.rows.findIndex((r,i)=>{
   if(redo&&!redo.includes(i))return false;
   const s=singleVoice()?selectedVoice():selectedVoice(r);
   return !s||!s.text?.trim()
  });
  if(missing>=0){
   doc.castClosed=false;
   if(singleVoice()){$('[data-do=chooseRef]')?.focus();return toast('请为整份字幕选择已转录的音色')}
   refreshCast();act.locateVoice(missing);
   return toast('请检查第 '+(missing+1)+' 句的音色或参考文本，角色分配中可查看全部待处理项')
  }
 }
 if(doc.mode==='srt'&&doc.rows.some((r,i)=>conflict(i))&&!await ask('同角色存在时间重叠','仍要生成完整片段吗？程序不会强行截断尾音。'))return;
 let pr=false;
 if(how==='now'&&(S.active||S.jobs.some(j=>j.state==='queued'))){
  const ans=await modal('已有任务在执行','<p>当前任务会继续执行。</p>',[['first','当前任务结束后优先执行','primary'],['end','加入队列末尾'],['','取消本次提交']]);
  if(!ans)return;pr=ans==='first'
 }
 const data=copy(doc);delete data.completed;delete data.redo;
 if(redo)data.redo=redo;
 data.naming=C.opts.naming||'';
 const pending=how==='now'?{doc,old:copy(doc),redo,hash:JSON.stringify(doc)}:null;
 const ids=new Set(singleVoice()?[doc.voice]:doc.rows.filter((r,i)=>!redo||redo.includes(i)).map(r=>r.voice));
 remember();
 const id=await api('submit',{doc:data,priority:pr});
 if(data.mode!=='design'){
  const now=Date.now()/1000;
  C.lib.samples.forEach(s=>{if(ids.has(s.id))s.used=now})
 }
 if(pending){selectedJob=id;submitted=pending}
 toast('任务 #'+id+' 已加入本地队列');tick()
}
async function onResult(j){
 const job=submitted;
 const current=()=>job&&job===submitted&&job.doc===doc&&isEditor()&&!$('dialog').open&&job.hash===JSON.stringify(doc);
 const queued=()=>toast('生成完成，可在队列中试听并打开结果');
 if(!current())return queued();
 const d=await api('job',{id:j.id});
 if(!current())return queued();
 if(submitted.redo&&submitted.old.result){
  const ok=await modal('试听后再替换',`<p>本次重做 ${submitted.redo.length} 句。取消会保留工程中的原版本。</p><div class="two">${btn('listenModal','试听原版','play','',submitted.old.result)}${btn('listenModal','试听新版','play','soft',d.result)}</div><audio controls id="compare"></audio>`,[['ok','采用新版','primary'],['','保留原版']]);if(!ok)return
 }
 delete d.completed;delete d.redo;doc=d;change();draw();toast('已完成，音频保存在输出目录')
}
Object.assign(act,{
 new:async()=>{
  if(!await modal('新建工程',field('工程名称','<input id="newName" value="未命名工程">')+field('配音方式',`<select id="newMode">${opt({clone:'克隆配音',design:'声音设计',multi:'多角色配音',srt:'SRT 字幕配音'},page)}</select>`)))return;
  const d=fresh($('#newMode').value);d.name=$('#newName').value.trim()||'未命名工程';await loadDoc(d);change()
 },
 open:async p=>{
  p=p||await pick('配音工程|*.qfv;*.qfvz');if(!p)return;
  const d=await api('open',{path:p});await loadDoc(d,p.endsWith('.qfv')&&!last(p).startsWith('auto-')?p:'')
 },
 recover:async()=>{const i=await modal('最近的自动备份','<p>打开副本后，可另存为新的工程。</p>',C.recovery.map((x,i)=>[String(i),new Date(+last(x).slice(5,-4)/1e6).toLocaleString()] ),true);if(i!=='')await act.open(C.recovery[+i])},
 save:async()=>{
  const target=doc;
  if(multiVoice())try{await ensureRows()}catch(e){
   if(target!==doc||doc.mode!=='srt')throw e;
   // Allow a partially typed timecode to be saved as a draft.
   scheduleCast(0)
  }
  if(target!==doc)return;
  await saveDraft({path});C=await api('config');toast('工程已保存')
 },
 saveAs:async()=>{
  const type=await modal('另存为工程','<p>便携工程包括使用到的录音、转录和片段，请留意隐私。两种工程均不包含模型。</p>',[['qfv','普通工程','primary'],['qfvz','便携工程'],['','取消']]);
  if(!type)return;
  if(type==='qfvz'&&multiVoice())await ensureRows();
  const dest=await api('@save',{filter:'工程|*.'+type,path:doc.name+'.'+type});if(!dest)return;
  if(type==='qfv')await saveDraft({path:dest});else await api('save',{doc,path:dest,portable:true});
  C=await api('config');toast('已另存为 '+last(dest))
 },
 srtImport:async()=>{
  const file=await pick('字幕文件|*.srt');if(!file)return;
  const d=fresh('srt');d.text=await api('readText',{path:file});d.name=last(file).replace(/\.srt$/i,'');d.rows=await api('parse',{doc:d});d.cards=true;await loadDoc(d);change()
 },
 toggle:async()=>{const target=doc;if(doc.cards)combine();else if(doc.text.trim())await parseDoc();else doc.rows=[];if(target!==doc||!isEditor())return;doc.cards=!doc.cards;change();draw()},
 switch:m=>{
  if(m===doc.mode)return;
  doc.mode=m;doc.split=lengths(doc);change();draw();
  $('.tabs .sel').classList.add('enter')
 },
 resetSpeed:()=>{const pace=$('#pace');pace.value=1;pace.oninput()},
 random:()=>{doc.seed=crypto.getRandomValues(new Uint32Array(1))[0]>>>1;$('[data-param=seed]').value=doc.seed;change()},
 mood:m=>{
  const target=$('#instruction');
  if(m==='自定义'){target.focus();target.select();return}
  target.value=moods[m];target.dispatchEvent(new Event('input',{bubbles:true}))
 },
 insertCue:async type=>{
  const target=$('#script');
  const cue=type==='pause'?(doc.lang==='EN'?'...':'……'):await modal('插入发音提示','<p>将提示插入光标所在位置。</p>',[['[笑]','笑'],['[叹气]','叹气'],['','取消']]);
  if(!cue||!target.isConnected)return;
  target.focus();target.setRangeText(cue,target.selectionEnd,target.selectionEnd,'end');
  target.dispatchEvent(new Event('input',{bubbles:true}))
 },
 submit:how=>submit(how),listenModal:async path=>{const a=$('#compare');a.src=await api('@media',{path});a.play()},
 redo:async n=>{
  n=+n;let rows=[n];
  if(doc.mode==='advanced'){
   let mode=await modal('高级克隆 · 重做范围','<p>后续句子会参考上一句的声音和文字。</p>',[['one','仅当前句','primary'],['two','当前句及下一句'],['after','当前句之后的全部内容'],['','取消']]);
   if(!mode)return;
   if(mode==='after')rows=doc.rows.map((_,i)=>i).slice(n+1);
   if(mode==='two'&&n<doc.rows.length-1)rows.push(n+1)
  }
  return submit('now',rows)
 },
 redoSelected:()=>submit('now',marked()),
 rowAction:v=>{
  const [op,k]=v.split(':'),i=+k,a=doc.rows;
  if(op==='drop')a.splice(i,1);
  if(op==='up'&&i>0)a.splice(i-1,0,a.splice(i,1)[0]);
  if(op==='down'&&i+1<a.length)a.splice(i+1,0,a.splice(i,1)[0]);
  if(op==='insert')a.splice(i+1,0,{text:'',role:'',voice:doc.voice||'',start:a[i]?.end||0,end:(a[i]?.end||0)+2,speed:1});
  combine();change();draw()
 },
 addRow:()=>act.rowAction('insert:'+(doc.rows.length-1)),
 example:async()=>{
  if(doc.text&&!await ask('填入示例','要替换编辑区中的台词吗？'))return;
  doc.text=page==='multi'?'旁白：雨停了。\\n小雨：我们出发吧。'.replace('\\n','\n'):page==='srt'?'1\n00:00:00,000 --> 00:00:02,000\n雨停了。\n\n2\n00:00:02,000 --> 00:00:04,500\n我们出发吧。':'你好，欢迎使用语音工作室。今天的天气真不错。';
  if(page==='design')doc.instruction='年轻女性，声音清晰柔和，语气自然。';
  doc.cards=false;doc.rows=[];delete doc.cast;delete doc.result;change();draw()
 },
 preset:async()=>{
  const v=await modal('参数预设',field('已有预设',`<select id="pList">${opt({'':'请选择预设',...Object.fromEntries(Object.keys(C.presets).map(n=>[n,n]))},'')}</select>`)+field('新预设名称','<input id="pNew">'),[['load','应用','primary'],['save','保存当前参数'],['default','设为默认'],['clear','恢复出厂默认'],['remove','删除']]);
  let name=$('#pList').value;
  if(v==='load'&&name){Object.assign(doc,copy(C.presets[name]));change();draw();if(!S.models[doc.model].ok)toast('请先下载该预设使用的模型')}
  if(v==='save'||v==='remove'){if(v==='save')name=$('#pNew').value.trim();if(!name)return toast('请填写或选择名称');C.presets=await api('preset',{name,params:v==='save'?params():null});toast('已更新参数预设')}
  if(v==='default'||v==='clear'){C=await api('settings',{opts:{defaults:v==='default'?params():null}});toast('下次新建工程时生效')}
 },
 export:async()=>{
  if(!doc.rows.length||doc.rows.some(x=>!x.audio))return toast('请先生成全部片段');
  if(!await modal('导出音频和字幕',`<div class="two">${check('mix','完整混音',true)}${check('tracks','角色独立音轨',false)}${check('clips','逐句音频',false)}${check('srt','带角色名的字幕',false)}</div>${field('格式',`<select id="fmt">${opt({wav:'WAV',flac:'FLAC',mp3:'MP3'},doc.format)}</select>`)}<p>成品不写入工作流、原文、参考转录或生成指令。</p>`,[['yes','选择目录并导出','primary'],['','取消']]))return;
  const kinds=['mix','tracks','clips','srt'].filter(k=>$('#'+k).checked),format=$('#fmt').value;
  if(!kinds.length)return toast('请至少选择一项');
  const f=await folder(C.paths.outputs);if(!f)return;
  const out=await api('export',{doc,folder:f,kinds,format});toast('已导出 '+out.length+' 个文件');act.reveal(f)
 },
 relink:async()=>{for(const p of [...doc.missing]){
  if(!await ask('重新关联',p))continue;
  const next=await pick();if(!next)continue;if(doc.reference?.file===p)doc.reference.file=next;for(const r of doc.rows){if(r.audio===p)r.audio=next;if(r.sample?.file===p)r.sample.file=next}doc.missing=doc.missing.filter(k=>k!==p)
 }change();draw()},
 help:()=>modal('配音提示',`<p>${({clone:'选择清晰的参考音频和逐字转录。高级模式使用上一段作为额外参考，局部重做时可决定是否更新后续句子。',design:'写出音色、年龄感、语速和表达风格。固定随机种子便于复现。生成后可保存为音色。',multi:'用“角色名：台词”分行输入，进入逐句编辑后检查样本。超过八个角色的工程按句依次生成。',srt:'导入 SRT 后检查时长和角色。智能模式最多自动提速至 1.3 倍。红框提示同一角色重叠，调整后试听。'})[page]}</p>`,[['','知道了']])
});

