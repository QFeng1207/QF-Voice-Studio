"use strict";
// Cache only library metadata. Media is opened on demand for the visible selection.
const searchTerms=new Map(),avatarUrls=new Map();
function phonetic(value){
 const text=String(value||'').toLowerCase();
 if(!searchTerms.has(text)){
  const parts=pinyinPro.pinyin(text,{type:'array',toneType:'none',nonZh:'consecutive'});
  searchTerms.set(text,[text,parts.join(''),parts.map(x=>x[0]).join('')].join('|').replace(/[\s_-]+/g,''))
 }
 return searchTerms.get(text)
}
function matchesVoice(text,tokens){
 return tokens.every(t=>text.includes(t)||(/[a-z]/.test(t)&&phonetic(text).includes(t)))
}
function searchTokens(q){return q.toLowerCase().trim().split(/\s+/).filter(Boolean)}
function shortName(r){
 const tail=r.name.startsWith(r.group)?r.name.slice(r.group.length):'';
 return (/^[\s_-]/.test(tail)&&tail.replace(/^[\s_-]+/,''))||r.name
}
function linkedVoice(s){
 return C.lib.samples.find(x=>x.id===s.id&&x.file===s.file&&x.text===s.text)
}
function voiceParts(s){
 s=linkedVoice(s)||s;
 const role=C.lib.roles.find(r=>r.id===s.role)||{name:s.roleName||'工程音色',group:s.groupName||'未分组'};
 const original=s.originalName??s.name;
 let fallback=original;
 if(original===role.name||original===shortName(role)){
  const index=roleSamples(role).findIndex(x=>x.id===s.id);
  fallback='参考音色 '+Math.max(1,index+1)
 }
 return {role,group:role.group,name:shortName(role),label:s.customName?s.name:fallback,original,fallback}
}
function voiceLabel(s){const v=voiceParts(s);return [v.group,v.name,v.label].join(' - ')}
function savedVoice(s){return !linkedVoice(s)}
function selectedVoice(row){
 const id=row?row.voice:doc.voice,ref=row?.sample;
 if(ref&&ref.id===id)return ref;
 if(doc.reference&&doc.reference.id===id)return doc.reference;
 return C.lib.samples.find(s=>s.id===id)
}
function avatar(r){
 const name=shortName(r),hue=[216,251,181,332,266,198][(name.codePointAt(0)||0)%6];
 return `<span class="voice-avatar" style="--hue:${hue}" aria-hidden="true">${esc(Array.from(name)[0]||'声')}${r.avatar?`<img loading="lazy" alt="" data-avatar="${esc(r.avatar)}">`:''}</span>`
}
function loadAvatars(root){
 root.querySelectorAll('[data-avatar]').forEach(async img=>{
  const path=img.dataset.avatar;
  if(!avatarUrls.has(path))avatarUrls.set(path,api('@media',{path}).catch(()=>''));
  const url=await avatarUrls.get(path);
  if(!url)return img.remove();
  img.onerror=()=>img.remove();img.src=url
 })
}
function voiceCard(){
 const s=selectedVoice(),v=s&&voiceParts(s);
 const title=page==='clone'?'参考音色':singleVoice()?'整份字幕音色':'默认音色';
 return `<section class="voice-slot"><div class="spread wrap"><span class="label">${title}</span>
 <div class="row">${s&&v.role.id?btn('pinVoice',v.role.fav?'已收藏':'收藏','star','link small',v.role.id):''}
 ${s?btn('chooseRef','更换','refresh','link small','quick'):btn('nav','管理音色','voices','link small','voices')}</div></div>
 <div class="voice-tile ${s?'loaded':''}">
 ${s?`<div class="voice-face" data-do="chooseRef" title="${esc(voiceLabel(s))}">
 <div class="card-face">${avatar(v.role)}<div class="grow">
 <button type="button" class="link ref-person ell" aria-label="更换音色，当前角色为${esc(v.name)}">${esc(v.name)}</button>
 <small class="ref-caption"><span class="ell">${esc(v.group)}</span> ·
 <button type="button" class="link ref-name" data-do="renameRef" title="修改参考音色名称" aria-label="修改参考音色名称，当前为${esc(v.label)}"><span class="ell">${esc(v.label)}</span>${ico('edit')}</button>${savedVoice(s)?'（工程内）':''}</small>
 </div></div></div>`:`<button class="voice-face" data-do="chooseRef" title="选择音色">
 <span class="card-face"><span class="voice-plus">${ico('plus')}</span><span class="grow"><b>${doc.voice?'重新选择音色':'选择音色'}</b><small class="ell">${doc.voice?'原音色已移除':'按角色、分组或标签查找'}</small></span>${ico('arrow')}</span></button>`}
 ${s?`<div class="voice-preview"><div id="refWave" class="voice-wave"></div><small id="refSeconds">…</small><audio hidden id="refPlayer"></audio></div>
 <button type="button" class="audition" data-do="audition" data-v="ref" title="试听" aria-label="试听">${ico('play')}</button>`:''}</div></section>`
}
function voiceEditorInit(){
 const slot=$('.voice-slot');
 if(!slot)return;
 loadAvatars($('main'));
 const s=selectedVoice();
 if(s)waveform('ref',s)
}
const waveCache=new Map();
async function waveform(prefix,s){
 const wave=$('#'+prefix+'Wave'),time=$('#'+prefix+'Seconds'),player=$('#'+prefix+'Player');
 const button=$('[data-do=audition][data-v="'+prefix+'"]');
 if(!wave||!player)return;
 const toggle=playing=>{
  if(!button)return;
  button.innerHTML=ico(playing?'pause':'play')+(prefix==='ref'?'':playing?'暂停':'试听');
  button.setAttribute('aria-label',playing?'暂停试听':'试听');
  button.title=playing?'暂停试听':'试听'
 };
 player.onpause=()=>toggle(false);player.onplay=()=>toggle(true);
 player.ontimeupdate=()=>{
  const played=player.currentTime/player.duration*wave.childElementCount;
  wave.querySelectorAll('i').forEach((bar,i)=>bar.classList.toggle('heard',i<played))
 };
 player.onended=()=>{player.currentTime=0;toggle(false)};
 try{
  if(!waveCache.has(s.file)){
   if(waveCache.size>=60)waveCache.delete(waveCache.keys().next().value);
   waveCache.set(s.file,api('inspect',{file:s.file}))
  }
  const info=await waveCache.get(s.file);
  if(!wave.isConnected)return;
  time.textContent=info.duration.toFixed(1)+'s';
  const step=Math.ceil(info.peaks.length/65);
  const bars=info.peaks.filter((_,i)=>i%step===0);
  wave.innerHTML=bars.map(p=>`<i style="height:${Math.min(100,8+150*p)}%"></i>`).join('');
  wave.onclick=async e=>{
   const position=(e.clientX-wave.getBoundingClientRect().left)/wave.clientWidth;
   await startAudition(prefix,s,Math.max(0,Math.min(1,position))*info.duration)
  }
 }catch{
  waveCache.delete(s.file);time.textContent='录音不可用';if(button)button.disabled=true
 }
}
async function startAudition(prefix,s,position){
 const a=$('#'+prefix+'Player');if(!s||!a)return;
 if(!a.paused&&position==null){a.pause();return}
 try{
  if(!a.src)a.src=await api('@media',{path:s.file});
  if(!a.isConnected||a.closest('dialog:not([open])'))return;
  if(position!=null)a.currentTime=position;
  await a.play()
 }catch(e){if(a.isConnected&&e.name!=='AbortError')toast('录音不可用，请在音色管理中重新关联')}
}
async function pinRole(r){
 r.fav=await api('favoriteVoice',{id:r.id,favorite:!r.fav});
 const current=C.lib.roles.find(o=>o.id===r.id);if(current)current.fav=r.fav;
 const button=$('[data-do=pinVoice]');
 if(button?.dataset.v===r.id){button.innerHTML=ico('star')+(r.fav?'已收藏':'收藏');button.title=r.fav?'取消收藏':'收藏'}
}
const voiceTags=s=>(s.tags||[]).map(t=>`<span class="voice-tag">${esc(t)}</span>`).join('');
let chooserList=false;
async function chooseVoice(initial,title='选择音色',quick=false){
 const roles=new Map(C.lib.roles.map(r=>[r.id,{r,samples:[],used:0}]));
 for(const s of C.lib.samples){
  const entry=roles.get(s.role);if(!entry)continue;
  entry.samples.push(s);entry.used=Math.max(entry.used,s.used||0)
 }
 const entries=Array.from(roles.values()).filter(x=>x.samples.length);
 const saved=initial&&savedVoice(initial);
 if(saved){
  const v=voiceParts(initial);
  const extra={r:{...v.role,id:'@project',name:v.name,group:'工程内',default:initial.id,fav:false},samples:[initial],used:0,project:true};
  entries.unshift(extra)
 }
 if(!entries.length){
  const go=await modal('音色库还是空的',`<p>添加录音或导入已有音色后，就可以按角色选择参考样本。</p>`,[['manage','去添加音色','primary'],['','取消']]);
  if(go)nav('voices');return
 }
 let filter='all',active=entries.find(x=>x.samples.some(s=>s.id===initial?.id)),chosen=initial,results=[],tokens=[],lastRange='',chooseOnClose;
 const dialog=$('dialog');
 const promise=modal(title,`<div class="picker-top"><label class="finder">${ico('search')}<input autofocus type="search" id="voiceSearch" autocomplete="off" aria-label="搜索音色" placeholder="搜索角色、分组、样本或标签，支持拼音和首字母"></label>
 <button id="pickLayout" class="tiny"></button></div>
 <div class="picker-columns"><div id="pickGroups" class="pick-groups"></div>
 <section class="pick-library"><div class="spread"><strong id="pickCount"></strong><small>双击角色使用默认音色</small></div>
 <div id="pickScroll" tabindex="0" aria-label="角色列表"><div id="pickGrid" class="picker-grid"></div></div></section>
 <section id="pickDetail" aria-label="角色样本"></section></div>
 <div class="pick-footer"><div class="grow"><small>当前选择</small><b class="ell" id="pickPath" aria-live="polite"></b></div>
 <button data-modal="">取消</button><button id="pickConfirm" class="primary">确认选择</button></div>`,[]);
 dialog.classList.add('voice-picker');dialog.setAttribute('aria-label',title);
 const scroll=$('#pickScroll'),grid=$('#pickGrid'),detail=$('#pickDetail'),confirm=$('#pickConfirm'),searchBox=$('#voiceSearch');
 const groupOptions=[['all','全部角色','voices'],['fav','收藏','star'],['recent','最近使用','clock'],...C.lib.groups.map((g,i)=>['g'+i,g,'folder'])];
 function groupList(){
  $('#pickGroups').innerHTML=groupOptions.map(([id,name,icon],i)=>`${i===3?'<div class="division">音色分组</div>':''}<button data-filter="${id}" aria-pressed="${id===filter}" title="${esc(name)}">${ico(icon)}<span class="ell">${esc(name)}</span></button>`).join('')
 }
 function metrics(){
  const width=scroll.clientWidth;
  return {cols:chooserList?1:Math.max(1,Math.floor((width+6)/117)),height:chooserList?64:130}
 }
 function paint(force=false){
  const {cols,height}=metrics();
  const first=Math.max(0,Math.floor(scroll.scrollTop/height)-2)*cols;
  const end=Math.min(results.length,(Math.ceil((scroll.scrollTop+scroll.clientHeight)/height)+2)*cols);
  const key=[first,end,cols,height].join('/');
  if(!force&&lastRange===key)return;
  lastRange=key;
  grid.classList.toggle('as-list',chooserList);grid.style.height=Math.ceil(results.length/cols)*height+'px';
  grid.innerHTML=results.slice(first,end).map(({r,samples,project},j)=>{
   const i=first+j,name=shortName(r);
   return `<button class="pick-person" data-entry="${i}" aria-pressed="${active===results[i]}" title="${esc(r.group+' / '+name)}" style="left:${(i%cols)*100/cols}%;top:${Math.floor(i/cols)*height}px;width:${100/cols}%;height:${height}px">
    <span class="card-face">${avatar(r)}<span class="person-copy"><b class="ell">${esc(name)}</b><small class="ell">${esc(r.group)} · ${samples.length} 条</small></span>${r.fav&&!project?'<span class="pin-mark">★</span>':''}</span></button>`
  }).join('')||empty('voices','没有匹配的角色');
  if(!results.length)grid.style.height='auto';
  loadAvatars(grid)
 }
 function reveal(){
  const i=results.indexOf(active),{cols,height}=metrics();
  const top=Math.floor(i/cols)*height;
  if(top<scroll.scrollTop||top+height>scroll.scrollTop+scroll.clientHeight)scroll.scrollTop=Math.max(0,top-height);
  paint(true)
 }
 function accept(s){if(s){chooseOnClose=s;finish('pick')}}
 function selection(){
  const path=chosen?voiceLabel(chosen)+(active.project?'（工程内）':''):'请选择一个角色';
  $('#pickPath').textContent=path;$('#pickPath').title=path;
  confirm.disabled=!chosen;
  detail.querySelectorAll('[data-sid]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sid===chosen?.id)));
  $('#pickPlayer')?.pause();
  const panel=$('#sampleView');if(!panel||!chosen)return;
  panel.innerHTML=`<div class="voice-preview">${btn('audition','试听','play','tiny','pick')}<div id="pickWave" class="voice-wave"></div><small id="pickSeconds">…</small><audio hidden id="pickPlayer"></audio></div>
   ${chosen.tags?.length?`<div class="tag-set">${voiceTags(chosen)}</div>`:''}
   <small class="transcript-label">参考文本</small><p class="sample-transcript">${esc(chosen.text||'尚无转录，请在音色管理中补充。')}</p>`;
  const toggle=panel.querySelector('button');toggle.onclick=e=>{e.stopPropagation();startAudition('pick',chosen)};
  waveform('pick',chosen)
 }
 function show(entry,preferred){
  $('#pickPlayer')?.pause();
  active=entry;chosen=preferred||entry?.samples.find(s=>s.id===entry.r.default)||entry?.samples[0];
  for(const el of grid.querySelectorAll('[data-entry]'))el.setAttribute('aria-pressed',String(results[+el.dataset.entry]===entry));
  if(!entry){detail.innerHTML=empty('sound','选择角色后可试听样本');selection();return}
  const {r,samples,project}=entry;
  detail.innerHTML=`<div class="row">${avatar(r)}<div class="grow"><h3 class="ell">${esc(shortName(r))}</h3><small class="ell">${esc(r.group)}</small></div>
   ${project?'':`<button id="pickPin" class="link" aria-pressed="${!!r.fav}" title="${r.fav?'取消收藏':'收藏角色'}">${ico('star')}</button>`}</div>
   <div class="detail-heading">参考音色 <small>${samples.length}</small></div>
   <div id="pickSamples">${samples.map((s,i)=>`<div class="pick-sample"><button data-sid="${esc(s.id)}" data-n="${i}"><span class="radio"></span><span class="ell">${esc(voiceParts(s).label)}</span>${r.default===s.id?'<small>默认</small>':''}</button><button class="link" data-hear="${i}" title="试听${esc(s.name)}">${ico('play')}</button></div>`).join('')}</div>
   <div id="sampleView"></div>`;
  loadAvatars(detail);selection();
  const current=detail.querySelector('[aria-pressed=true][data-sid]');
  if(current)$('#pickSamples').scrollTop=Math.max(0,current.offsetTop-10);
  if($('#pickPin'))$('#pickPin').onclick=async e=>{
   const button=e.currentTarget;button.disabled=true;
   try{await pinRole(r);button.title=r.fav?'取消收藏':'收藏角色';button.setAttribute('aria-pressed',String(r.fav));filterRoles(false)}
   catch(ex){err(ex)}finally{button.disabled=false}
  }
 }
 function filterRoles(reset){
  tokens=searchTokens(searchBox.value);
  results=entries.filter(({r,used,samples})=>{
   if(filter==='fav'&&!r.fav||filter==='recent'&&!used||filter.startsWith('g')&&r.group!==C.lib.groups[+filter.slice(1)])return false;
   if(!tokens.length)return true;
   return matchesVoice([r.group,r.name,...samples.flatMap(s=>[s.name,...s.tags||[]])].join(' ').toLowerCase(),tokens)
  }).sort((a,b)=>filter==='recent'?b.used-a.used:Number(!!b.r.fav)-Number(!!a.r.fav));
  $('#pickCount').textContent='角色 · '+results.length;
  if(reset)scroll.scrollTop=0;
  let entry=results.includes(active)?active:results[0];
  if(reset&&tokens.length&&entry?.project){
   entry=results.find(x=>x.r.id===initial.role)||entry
  }
  let preferred=entry===active?entry?.samples.find(s=>s.id===chosen?.id):undefined;
  if(tokens.length&&entry)preferred=entry.samples.find(s=>matchesVoice([s.name,...s.tags||[]].join(' ').toLowerCase(),tokens))||preferred;
  paint(true);show(entry,preferred);if(!reset)reveal()
 }
 function layout(){
  $('#pickLayout').innerHTML=ico(chooserList?'grid':'menu')+(chooserList?'卡片':'列表');
  reveal()
 }
 $('#pickGroups').onclick=e=>{
  const b=e.target.closest('[data-filter]');if(!b)return;
  filter=b.dataset.filter;groupList();filterRoles(true)
 };
 $('#pickLayout').onclick=()=>{chooserList=!chooserList;layout()};
 grid.onclick=e=>{
  const b=e.target.closest('[data-entry]');if(!b)return;
  const entry=results[+b.dataset.entry];if(e.detail===2)return accept(entry.samples.find(s=>s.id===entry.r.default)||entry.samples[0]);
  show(entry,tokens.length?entry.samples.find(s=>matchesVoice([s.name,...s.tags||[]].join(' ').toLowerCase(),tokens)):null)
 };
 detail.onclick=e=>{
  const b=e.target.closest('[data-n],[data-hear]');if(!b)return;
  const sample=active.samples[Number(b.dataset.n??b.dataset.hear)];
  if(sample!==chosen){chosen=sample;selection()}
  if(b.hasAttribute('data-hear'))startAudition('pick',chosen)
 };
 confirm.onclick=()=>accept(chosen);
 searchBox.oninput=()=>filterRoles(true);
 searchBox.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&chosen)accept(chosen)};
 scroll.onscroll=()=>paint();
 scroll.onkeydown=e=>{
  const step={ArrowDown:metrics().cols,ArrowUp:-metrics().cols,ArrowLeft:-1,ArrowRight:1}[e.key];
  if(!step||!results.length)return;
  e.preventDefault();
  const i=Math.min(results.length-1,Math.max(0,results.indexOf(active)+step));show(results[i]);reveal();grid.querySelector(`[data-entry="${i}"]`)?.focus({preventScroll:true})
 };
 const resize=new ResizeObserver(()=>reveal());resize.observe(scroll);
 groupList();filterRoles(false);layout();
 if(quick)detail.querySelector('[data-sid][aria-pressed=true]')?.focus();else searchBox.focus();
 const answer=await promise;resize.disconnect();
 dialog.removeAttribute('aria-label');
 if(answer==='pick')return chooseOnClose
}
Object.assign(act,{
 renameRef:async()=>{
  const s=selectedVoice(),v=voiceParts(s),archived=savedVoice(s);
  const pending=modal('修改参考音色名称',`<p>${esc(v.group)} · ${esc(v.name)}</p>
   ${field('样本名称',`<input id="refName" autofocus maxlength="80" value="${esc(v.label)}" placeholder="例如：温柔、开心、低声旁白">`)}
   <div class="spread wrap"><small>可按情感或语气命名，不会改变合成效果。</small><button id="resetRefName" class="link small">恢复默认</button></div>
   <small>${archived?'这条录音仅保存在工程内，改名只对当前工程生效。':'名称将同步到本地音色库，不会修改角色名。'}</small>`,[['','取消'],['save','保存','primary']]);
  const input=$('#refName'),save=$('[data-modal="save"]');
  input.select();
  input.oninput=()=>{save.disabled=!input.value.trim()};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click()}};
  $('#resetRefName').onclick=()=>{input.value=v.fallback;input.oninput();input.select()};
  if(await pending!=='save')return;
  const label=input.value.trim();
  if(label===v.label)return;
  const name=label===v.fallback?v.original:label;
  if(archived){
   for(const ref of [doc.reference,...doc.rows.map(r=>r.sample)]){
    if(ref?.id===s.id&&ref.file===s.file&&ref.text===s.text)Object.assign(ref,{name,originalName:v.original,customName:name!==v.original})
   }
   change();draw()
  }else await updateSample(s.id,{name});
  $('.ref-name')?.focus({preventScroll:true});toast('参考音色名称已更新')
 },
 audition:()=>startAudition('ref',selectedVoice()),
 pinVoice:async(id,button)=>{
  const r=C.lib.roles.find(x=>x.id===id);if(!r)return;
  button.disabled=true;
  try{await pinRole(r)}finally{button.disabled=false}
 },
 chooseRef:async how=>{
  const s=await chooseVoice(selectedVoice(),page==='clone'?'选择参考音色':singleVoice()?'选择整份字幕音色':'选择默认音色',how==='quick');
  if(!s)return;
  setVoice(s.id,s);change();draw()
 }
});
