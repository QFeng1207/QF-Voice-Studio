'use strict';
icons.community='M12 3a9 9 0 1 0 .01 0M5 12h2l2-4 2.6 8 2.6-10 1.7 6h3';
const communityPage=(()=>{
 function scenery(){
const glints=Array.from({length:110},(_,i)=>{let u=(i*53%127)/127,y=131+u*67;let x=840+Math.sin(i*3.71)*(.27+u)*128;return `<path d="M${x} ${y}h${4+(i*5%27)}" stroke="#fff4ca" opacity="${.32+(i%6)/10}" stroke-width="${i%3===0?1.8:.85}" stroke-linecap="round"/>`}).join('');
const rays=Array.from({length:17},(_,i)=>`<path d="M145 ${149+i*5} C 378 ${230-i*7},458 ${14+i*6},586 ${112+i*4} S 760 ${140+i*2},850 ${125+i*5}" fill="none" stroke="#fff" opacity="${.12+.18*Math.cos(i*.09)}" stroke-width="1"/>`).join('');
return `<svg class="scene" aria-hidden="true" viewBox="0 0 1200 210" preserveAspectRatio="none">
<defs>
<linearGradient id="sky" x2=".18" y2="1"><stop stop-color="#738ee6"/><stop offset=".36" stop-color="#acb9fc"/><stop offset=".63" stop-color="#ffd3c5"/><stop offset="1" stop-color="#feead5"/></linearGradient>
<linearGradient id="sea" x2=".22" y2="1"><stop stop-color="#b0c9ef"/><stop offset=".41" stop-color="#859fe8"/><stop offset="1" stop-color="#5177ce"/></linearGradient>
<linearGradient id="rock" x2=".12" y2="1"><stop stop-color="#5166b5"/><stop offset="1" stop-color="#263f91"/></linearGradient>
<linearGradient id="light"><stop stop-color="#fff4d5"/><stop offset=".5" stop-color="#fff9ea"/><stop offset=".51" stop-color="#b4c6f3"/><stop offset="1" stop-color="#8096d5"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#fffad5" stop-opacity=".96"/><stop offset=".34" stop-color="#ffe3b7" stop-opacity=".66"/><stop offset="1" stop-color="#ffe2ca" stop-opacity="0"/></radialGradient>
<linearGradient id="cloud"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".51" stop-color="#fff4eb" stop-opacity=".83"/><stop offset="1" stop-color="#ffe7db" stop-opacity=".1"/></linearGradient>
<path id="gull" d="M0 0q5-2 9 3 4-6 10-5-6 .5-10 8Q5 0 0 0" fill="#435eac"/>
<g id="pine"><path d="M0 0l-4 9 2-1-5 10 3-1-5 11H8L4 17l3 1-5-10 2 1Z" fill="#314c99"/></g>
</defs>
<path fill="url(#sky)" d="M0 0h1200v210H0z"/>
<ellipse fill="url(#glow)" cx="843" cy="106" rx="218" ry="136"/>
<circle fill="#fff9df" cx="849" cy="104" r="25"/>
<g fill="url(#cloud)"><path d="M506 71q51-4 73-13 24-10 53 0 38-6 57 0 44-1 104 7-137-1-287 6Z"/><path d="M812 40l54-4q25-4 64-2l57 3-63 1Z"/><path d="M503 102q52-3 95-8c32 2 47-6 85-2l105 7-101 1Z"/><path d="M887 90l86-5 50 2 74-13 103 8v8Z"/><path d="M695 82l138-4 66 2-150 3Z"/></g>
<path fill="#fdf0e3" opacity=".57" d="M1080 36q59-4 72-9l48 3v9l-56-2Z"/>
<path d="M0 91l399 2 95-8 67 14 55-4 34 9 26-2 33 9 18-2 57 10 28 9H0Z" fill="#a3aede"/>
<path d="M478 103l45 5 57-5 44 8 31-1 44 8 19-2 52 12H480Z" fill="#7e9bdb"/><path d="M918 125l50-17 54 1 31-16 42 7 105-29v66H870Z" fill="#9494d0" opacity=".68"/>
<path d="M0 127H1200V210H0Z" fill="url(#sea)"/><path fill="#ffe6d4" opacity=".55" d="M644 127h361l-79 3-139 1Z"/>
${glints}
<g fill="#cfddff" opacity=".67"><path d="M467 150l240-8 63 2-58 1 41 2-63 1Z"/><path d="M620 172l128-4-4 2 52 1-50 2Z"/><path d="M530 198l120-12 50 3 46-2-29 5 130 1-135 1Z"/><path d="M771 158l51-3-12 3 95 1-49 2Z"/></g>
<path d="M930 147l33-8 17-2 22-13 24-10 26-2 30 3 36-17 39-2 43-17v76Z" fill="#697fbd"/>
<path d="M942 157l22-10 26-5 15-11 48-9 25-4 52-5 70-17v78Z" fill="#495fa8"/>
<g transform="translate(1052 38)"><path d="M-11 84l6-64H6l8 64Z" fill="url(#light)"/>
<path d="M-8 46h17l1 10h-19Z" fill="#ce7080"/><path d="M0 46h9l1 10H0Z" fill="#95598a"/>
<path d="M-10 18h21v4h-21zM-9 6h18v3H-9z" fill="#3a478e"/><path d="M-6 8H6v10H-6Z" fill="#fff1b1" stroke="#445ba0" stroke-width="1.6"/>
<path d="M-10 6L0-1 10 6Z" fill="#b34961"/><path d="M0-6v6M-10 15h20M-9 14v5m18-5v5M2 9v6" stroke="#354579" stroke-width="1.6"/>
<path d="M-3 30h3v6h-3zm-2 34h3v6h-3z" fill="#3b4b7c"/>
<path d="M-37 75h25v11h-25z" fill="#ffe7cc"/><path d="M-41 76l9-9h18l8 9z" fill="#b45a71"/><path d="M-31 79h4v7h-4zm8-1h4v4h-4z" fill="#475385"/>
<path d="M-190 35L0 12-2 16Z" fill="#fff7d8" opacity=".32"/></g>
<path d="M986 136l22-10 13-7 31-2 32 2 52-16 64-7v73l-71-14-34-5-40-11-28-2Z" fill="#435e9f"/>
<g><use href="#pine" transform="translate(1086,98) scale(.94)"/><use href="#pine" transform="translate(1101,86) scale(1.27)"/><use href="#pine" transform="translate(1114,97) scale(.78)"/><use href="#pine" transform="translate(1165,68) scale(1.85)"/><use href="#pine" transform="translate(1194,51) scale(2.4)"/><use href="#pine" transform="translate(1142,81) scale(1.4)"/></g>
<path d="M995 173l41-6 13-15 45-9 18-11 30-6 36-15 22-6v105H930l-27-4 37-4 15-9 29-4 26-7Z" fill="url(#rock)"/>
<path d="M917 201l86-12 19-15 49-10 37-13 48-2 44-20v81H916Z" fill="#344f9c"/><path d="M980 210l23-7 53-5 33-11 14-15 63-16 34-4v58Z" fill="#253e80"/>
<g fill="#e0ebff" opacity=".9"><path d="M873 182l75-7 22 5 66-10-41 11-28 2-45-1Z"/><path d="M801 205l100-6 62-10-23 8-27 4 16 2-65 1Z"/></g>
<use href="#gull" transform="translate(729 52) scale(.78) rotate(-12)"/><use href="#gull" transform="translate(768 40) scale(1.12) rotate(-9)"/><use href="#gull" transform="translate(793 60) scale(.51) rotate(20)"/><use href="#gull" transform="translate(942 67) scale(.66) rotate(-9)"/>
${rays}</svg>`}
function cover(i){
const palettes=[['#7da9ff','#ffdabd','#4564ab','#31589f'],['#e8979c','#ffe4b0','#b77983','#60568a'],['#50abc4','#f1ffd3','#409d9f','#277775'],['#30357c','#ba9fea','#7063b5','#3e448b']];
const [a,b,c,d]=palettes[i];
const art=[
'<path d="M66 76l4-44h8l4 44" fill="#fafcfb"/><path d="M66 34v-3h15v3H66m0-9 8-6 8 6zM69 29v-4h10v5Z" fill="#344e8d"/><path d="M68 44h11l1 7H68Z" fill="#c86f7e"/><path d="M0 94l23-4 18-8 8-8 13-3 7-6 12-2 19-7v44H0" fill="#304d93"/>',
'<path d="M50 31v44m-19-3h48l-9 6H38Z" fill="#494978" stroke="#494978" stroke-width="1.7"/><path d="M48 32L29 68h19zM53 41v27h21Z" fill="#fff9dc"/>',
'<path d="M0 52l18-13 19 14L58 21l26 33 16-11v57H0Z" fill="#62b7ae"/><path d="M0 53l30 17 22-10 18 3 30-22v59H0Z" fill="#33898a"/><path d="M0 64l20 14 35-4 45-14v40H0Z" fill="#217174"/><path d="M38 100q51-18 5-20 21-7 30-5-14-4-35 5 45 4-32 20Z" fill="#b2e7ce"/>',
'<path d="M0 72l15-6 22 9 27-15 7 3 29-14v51H0Z" fill="#35397e"/><path d="M0 77l35 6 38 1 27-14v30H0Z" fill="#282e63"/><path d="M14 22h4m-2-2v4m56 8h4m-2-2v4M40 13h2m25 4h2M27 49h2m52 6h2" stroke="white" stroke-width="1.6"/>'
];
return `<svg class="cover" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="c${i}" x2=".1" y2="1"><stop stop-color="${a}"/><stop offset=".64" stop-color="${b}"/></linearGradient></defs><rect width="100" height="100" fill="url(#c${i})"/><circle cx="${[34,66,39,45][i]}" cy="${[47,39,36,34][i]}" r="${[12,19,12,14][i]}" fill="#fff4ce"/><path d="M0 60l21-7 25 6 31-5 23 2v44H0Z" fill="${c}" opacity=".62"/><path d="M0 65h100v35H0Z" fill="${d}" opacity=".54"/><path d="M6 69h32l-8 3h17M7 82l34-5M87 84H57l20 5" fill="none" stroke="#ffead5" opacity=".72" stroke-width="1.8"/>${art[i]}</svg>`}

 let games=[],hasLocal=false,game='',kind='',catalog=[],tab='discover',query='',selected='',tone='',seq=0,canReview=false,busy=false;
 const tabs={discover:'发现音色',local:'本机原声',library:'已下载',posts:'我的投稿',review:'审核台'};
 const status={local:'仅本机',approved:'已通过',pending:'待审核',withdrawn:'已撤回',saved:'本地可用'};
 const local=s=>C.lib.samples.find(x=>x.community_sample===s.id);
 const pack=()=>catalog.find(p=>p.id===selected);
 const coverId=p=>(games.indexOf(p.game_name)+1)%4;
 const portrait=p=>p.avatar||!p.art?avatar({name:p.role_name,group:p.game_name||'',avatar:p.avatar}):
   `<span class="voice-avatar" aria-hidden="true">${esc(Array.from(p.role_name)[0])}<img alt="" data-art="${esc(p.id)}"></span>`;
 const artUrls=new Map();
 async function showArt(img){
   const id=img.dataset.art;
   if(!artUrls.has(id))artUrls.set(id,call('portrait',{pack:id}).then(path=>api('@media',{path})));
   try{const url=await artUrls.get(id);if(img.isConnected)img.src=url}
   catch{artUrls.delete(id);img.remove()}
 }
 const artObserver=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries)if(isIntersecting&&target.isConnected){
     artObserver.unobserve(target);showArt(target)
   }
 });
 const tag=p=>p.game_name||'其他音色';
 const call=(op,a={})=>api('community',{op,...a});
 async function changeCloud(op,args){
   if(busy)throw Error('请等待上一次操作完成');
   busy=true;
   toast(({submit:'正在上传所选样本…',approve:'正在核对音频…',withdraw:'正在撤回投稿…',forget:'正在删除本次记录…',download:'正在校验音频并入库…'})[op]);
   try{return await call(op,args)}
   finally{busy=false}
 }
 function installed(){
   return C.lib.roles.filter(r=>r.community_id).map(r=>({
    id:r.community_id,avatar:r.avatar,role_name:r.name,author_name:r.community_author||'本机音色库',game_name:r.community_game||'',state:'saved',
    samples:roleSamples(r).filter(s=>s.community_sample).map(s=>({id:s.community_sample,label:s.name,transcript:s.text,bytes:s.size}))
   })).filter(p=>p.samples.length)
 }
 function pageContent(){
   const visible=['discover','library','posts'];
   if(hasLocal)visible.splice(1,0,'local');
   if(canReview)visible.push('review');
   if(!visible.includes(tab))tab='discover';
   artObserver.disconnect();
   const kinds=tab==='local'||tab==='discover'?`<select id="marketKind" aria-label="角色分类"><option value="">全部角色</option><option value="roster">角色图鉴</option><option value="story">剧情补充</option></select>`:'';
   const filters=`<div class="row wrap market-games" role="group" aria-label="按游戏筛选">${['',...games,...(tab==='local'?[]:['其他音色'])].map(g=>btn('marketGame',g||'全部','','tiny',g)).join('')}${kinds}</div>`;
   const fresh=++seq;
   setTimeout(()=>reload(fresh),0);
   return `<div class="container stack market"><div class="spread wrap">
   <div class="row wrap market-tabs">${visible.map(k=>btn('marketTab',tabs[k],'',k===tab?'soft':'link',k)).join('')}</div>
   <div class="row wrap">${btn('marketRetry','刷新','','link tiny')}${btn('marketPost','发布音色','up','primary')}</div></div>
   ${tab==='discover'?`<section class="seaside">${scenery()}<div><h2>按游戏找音色</h2>${filters}</div></section>`:filters}
   <div id="catalog"><p role="status">${tab==='library'||tab==='local'?'正在读取本机音色…':'正在打开社区…'}</p></div>
   <small>${tab==='local'?'仅供个人非商用试听。情绪由模型初标，使用前请试听核对。从本机读取原声和角色图，无需联网。':tab==='posts'?'这里显示本机投稿。可在投稿时使用的 Windows 账户下查看、撤回或删除撤回记录。':'社区音色可免费下载，用于非商用配音。只有主动确认投稿的样本和文本会上传。'}</small></div>`
 }
 function unavailable(message){
   return `<section class="box glass stack signed-out"><h2>暂时无法加载</h2><p>${esc(message)}</p>
   <div class="row">${btn('marketRetry','重试','','primary')}${btn('marketTab','查看已下载的音色','folder','','library')}</div></section>`
 }
 async function reload(n=++seq){
   const here=()=>n===seq&&page==='community'&&$('#catalog');
   if(!here())return;
   try{
     const info=await call('status');if(!here())return;
     const filter=$('#marketKind');
     if(filter){filter.value=kind;filter.onchange=()=>{kind=filter.value;selected='';if($('#marketRows'))paint()}}
     if(!games.length||canReview!==info.canReview||hasLocal!==info.hasLocal){games=info.games;canReview=info.canReview;hasLocal=info.hasLocal;return draw()}
     const list=tab==='library'?installed():await call('list',{scope:tab});if(!here())return;
     catalog=list;
     $('#catalog').innerHTML=`<div class="market-panels"><section class="box glass"><div class="spread"><input type="search" id="marketFind" class="grow" aria-label="搜索社区" placeholder="搜索游戏、角色、情绪或作者" value="${esc(query)}"><small id="marketCount"></small></div><div id="marketRows"></div></section><section class="box glass stack" id="marketInfo"></section></div>`;
     $('#marketFind').oninput=e=>{query=e.target.value;paint()};
     paint();restoreVoicePosition()
   }catch(e){
     if(!here())return;
     catalog=[];$('#catalog').innerHTML=unavailable(e.message)
   }
 }
 function paint(){
   const tokens=searchTokens(query);
   const filtered=catalog.filter(p=>(!kind||(p.kind||(tab==='local'?'roster':''))===kind)&&(!game||tag(p)===game)&&matchesVoice([p.role_name,p.author_name,tag(p),...p.samples.map(s=>s.label)].join(' ').toLowerCase(),tokens));
   $$('.market-games button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===game)));
   if(!filtered.some(p=>p.id===selected))selected=filtered[0]?.id||'';
   $('#marketCount').textContent=filtered.length+' 个角色';
   $('#marketRows').innerHTML=filtered.map(p=>`<button class="marketRow ${selected===p.id?'chosen':''}" data-do="marketPick" data-v="${esc(p.id)}">${p.avatar||p.art?portrait(p):cover(coverId(p))}<span class="grow ell"><strong>${esc(p.role_name)}</strong><small>${esc(tag(p))}　·　${esc(p.author_name)}</small></span><small>${tab==='posts'||tab==='review'?status[p.state]:p.samples.filter(local).length===p.samples.length?'已入库':p.samples.length+' 条样本'}</small></button>`).join('')||empty('voices',query||game||kind?'没有匹配的角色':tab==='discover'?'暂无公开音色':tab==='review'?'暂时没有待审核的投稿':tab==='posts'?'还没有云端投稿':'还没有下载音色');
   loadAvatars($('#marketRows'));
   artObserver.disconnect();
   $$('#marketRows img[data-art]').forEach(img=>artObserver.observe(img));
   const rows=$('#marketRows');rows.scrollTop=0;
   const active=rows.querySelector('.chosen');
   if(active&&active.getBoundingClientRect().bottom>rows.getBoundingClientRect().bottom)rows.scrollTop=active.getBoundingClientRect().top-rows.getBoundingClientRect().top;
   showDetail()
 }
 function showDetail(){
   const p=pack(),detail=$('#marketInfo');
   if(!p){detail.innerHTML=`<h2>${tabs[tab]}</h2><p>${query||game||kind?'试试其他游戏分组，或清空搜索词。':tab==='library'?'在发现页选一个声音，下载后即可直接用于克隆配音。':tab==='review'?'所有投稿都已处理，刷新后可以查看新投稿。':tab==='posts'?'点击「发布音色」，将有权分享的样本提交审核。':tab==='discover'&&hasLocal?'暂无公开音色。已整理的游戏台词可在「本机原声」中试听。':'暂无可下载的音色。'}</p><div>${query||game||kind?btn('marketTab','清除筛选','','soft',tab):tab==='discover'?(hasLocal?btn('marketTab','查看本机原声','sound','soft','local'):''):btn('marketTab','返回发现音色','community','soft','discover')}</div>`;return}
   const clips=p.samples.filter(s=>tab!=='library'||local(s));
   const c=clips.find(s=>s.id===tone)||clips[0];tone=c.id;
   const imported=local(c),available=p.state!=='withdrawn';
   detail.innerHTML=`<div class="row">${p.avatar||p.art?portrait(p):''}<h2 class="grow ell">${esc(p.role_name)}</h2>${pill(status[p.state],p.state==='approved'||p.state==='saved')}</div><p>${esc(tag(p))}　·　${esc(p.author_name)}　·　${clips.length} 个样本　·　${(clips.reduce((n,s)=>n+s.bytes,0)/1000).toFixed(0)} KB</p>
   <div class="row wrap">${clips.map(s=>btn('marketSample',s.label,'',tone===s.id?'soft tiny':'tiny',s.id)).join('')}</div>
   ${available?`<div class="marketTrack row">${btn('marketPlay','试听','play','primary')}<div class="timeline grow" id="marketWave"></div></div>`:''}
   <div><small>参考文本</small><p class="pilottext">${esc(c.transcript)}</p></div>
   <div class="row wrap marketfoot">${tab==='review'?btn('marketRemove','退回投稿','close','')+btn('marketApprove','审核通过','check','primary'):
   tab==='posts'?(available?btn('marketRemove','撤回投稿','close',''):btn('marketForget','删除本次记录','','error')):
   (imported?btn('use','用于克隆','clone','primary',imported.id):btn('marketDownload',tab==='local'?'导入当前样本':'下载当前样本','down','primary','one'))+
   (p.samples.length>1&&p.samples.some(s=>!local(s))?btn('marketDownload','整包入库','folder','','all'):'')+
   (imported?btn('nav','音色管理','voices','link','voices'):'')}</div>`;
   loadAvatars(detail);
   const art=detail.querySelector('img[data-art]');if(art)showArt(art);
   if(available){
     const wave=$('#marketWave');
     wave.innerHTML='<small>点击试听，加载音频波形</small>';
     if(imported)api('inspect',{file:imported.file}).then(v=>{if(wave.isConnected)showPeaks(wave,v.peaks)}).catch(()=>{});
   }
 }
 function switchTab(k){tab=k;game='';kind='';query='';selected='';tone='';if(page==='community')draw()}
 async function publish(){
   const original=s=>!s.community_sample&&!s.pilot_sample;
   const roles=C.lib.roles.filter(r=>roleSamples(r).some(original));
   if(!roles.length){
     if(await ask('添加原创样本','请先在音色管理中添加有权分享的本地录音与参考文本。社区下载的样本不能再次投稿。'))nav('voices');
     return
   }
   const pending=modal('发布角色音色',`<p>所选音频、样本名、参考文本、角色名、游戏分组和署名将上传到东京的社区服务器。通过审核后，任何人都能试听和下载。请勿填写个人隐私信息。</p>
    ${field('本地角色',`<select id="pubRole">${roles.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select>`)}
    <div class="row wrap">${field('展示角色名','<input id="pubName" maxlength="40">')}${field('作者署名','<input id="pubAuthor" maxlength="40" placeholder="选填，默认匿名作者">')}</div>
    ${field('游戏分组',`<select id="pubGame"><option value="">其他音色</option>${games.map(g=>`<option>${esc(g)}</option>`).join('')}</select>`)}
    <small>选择 1 至 3 条纯人声样本，每条 0.8 至 30 秒。请核对情绪名称和逐字参考文本。</small><div id="pubSamples" class="stack"></div>
    ${check('pubConsent','我有权公开分享这些录音和文本，同意任何人下载并用于非商用配音。',false)}`,[['post','上传并送审','primary'],['','取消']]);
   function fill(){
     const r=roles.find(r=>r.id===$('#pubRole').value);
     $('#pubName').value=r.name.slice(0,40);
     $('#pubGame').value=games.includes(r.group)?r.group:'';
     $('#pubSamples').innerHTML=roleSamples(r).filter(original).map(s=>`<label><input type="checkbox" data-clip="${esc(s.id)}" ${s.text.trim()?'':'disabled'}>${esc(s.name)}　<small>${esc(s.text||'请先补充参考文本')}</small></label>`).join('');
     $('#pubConsent').checked=false;validate()
   }
   function validate(){
     const n=$$('[data-clip]:checked').length;
     $('[data-modal="post"]').disabled=!($('#pubName').value.trim()&&n>0&&n<=3&&$('#pubConsent').checked)
   }
   $('#pubRole').onchange=fill;$('#pubName').oninput=$('#pubAuthor').oninput=$('#pubConsent').onchange=$('#pubSamples').onchange=validate;fill();
   if(await pending!=='post')return;
   const id=await changeCloud('submit',{ids:$$('[data-clip]:checked').map(a=>a.dataset.clip),title:$('#pubName').value,author:$('#pubAuthor').value,game:$('#pubGame').value,consent:$('#pubConsent').checked});
   switchTab('posts');selected=id;toast('已送审，可在「我的投稿」查看进度')
 }
 Object.assign(act,{
  marketTab:switchTab,marketRetry:()=>draw(),marketPick:(id,row)=>{
   $('.marketRow.chosen')?.classList.remove('chosen');row.classList.add('chosen');selected=id;tone='';showDetail()
  },marketSample:id=>{tone=id;showDetail()},
  marketGame:value=>{game=value;selected='';if($('#marketRows'))paint()},
  marketPlay:async(_,button)=>{
   const wave=$('#marketWave'),p=pack(),clip=p.samples.find(s=>s.id===tone);button.disabled=true;wave.textContent='正在校验音频…';
   try{
     const file=tab==='library'?local({id:tone}).file:await call('play',{pack:selected,sample:tone,scope:tab});
     if(!wave.isConnected)return;
     const info=await api('inspect',{file});
     if(wave.isConnected){showPeaks(wave,info.peaks);await act.play(file,p.role_name+' · '+clip.label)}
   }catch(e){if(wave.isConnected)wave.textContent='加载失败，请重试';throw e}
   finally{button.disabled=false}
  },
  marketPost:publish,
  marketApprove:async()=>{
   const id=selected;
   if(!await ask('公开此投稿','确认已经核对全部音频、参考文本和授权信息？通过后，任何人都能下载这份音色。'))return;
   await changeCloud('approve',{pack:id,scope:tab});switchTab('discover');selected=id;toast('审核通过，音色已公开')
  },
  marketRemove:async()=>{
   const id=selected;
   if(!await ask('确认停止展示','撤回后停止新下载。云端记录与已经保存到本机的副本会保留。'))return;
   await changeCloud('withdraw',{pack:id,scope:tab});if(page==='community')await reload();toast('已停止新下载')
  },
  marketForget:async()=>{
   const p=pack();
   if(tab!=='posts'||p?.state!=='withdrawn')return;
   if(!await ask('删除本次记录',`仅从「我的投稿」删除「${p.role_name}」的这一次撤回记录。其他投稿、审核记录和已下载的音色都会保留。此操作无法撤销。`))return;
   await changeCloud('forget',{pack:p.id,scope:'posts'});if(page==='community')await reload();toast('已删除本次记录')
  },
  marketDownload:async scope=>{
   const p=pack(),one=scope==='one',sample=one?tone:'',source=tab;
   const existing=C.lib.roles.some(r=>r.name===p.role_name&&r.community_id!==p.id);
   if(!await ask(source==='local'?'导入音色库':'下载到音色库',`将「${p.role_name}」的${one?'当前样本':'所有样本'}及参考文本保存到「${p.game_name||'社区下载'}」。${existing?'本地已有同名角色，将另存为新角色。':''}`))return;
   const result=await changeCloud('download',{pack:p.id,sample,scope:source});
   await sync();if(page==='community'&&tab===source&&$('#marketRows'))paint();toast(result.name+' · 新增 '+result.added+' 条样本')
  }
 });
 return pageContent
})();
