(async()=>{
 const sleep=t=>new Promise(r=>setTimeout(r,t));
 function test(label,v){
  if(!v)throw Error(label);
  qa.events.push('PASS '+label)
 }
 async function wait(fn,label,seconds=8){
  const end=performance.now()+seconds*1000;
  while(!fn()){
   if(window.faults.length)throw Error(label+' / '+window.faults.join(' / '));
   if(performance.now()>end)throw Error('Timeout '+label+' '+$('#toast').innerText);
   await sleep(75)
  }
 }
 async function action(name){if(name!=='click')$('#toast').style.display='none';qa.action=name;await wait(()=>!qa.action,name)}
 async function click(el){
  el.scrollIntoView({block:'center',behavior:'instant'});await sleep(230);
  const b=el.getBoundingClientRect();
  qa.xy=[b.left+b.width/2,b.top+b.height/2].map(Math.round);
  if(!el.contains(document.elementFromPoint(...qa.xy)))throw Error('Blocked click '+el.outerHTML);
  await action('click')
 }
 function fill(el,text,event='input'){el.value=text;el.dispatchEvent(new Event(event,{bubbles:true}))}
 test('empty test data, local INT8, shared files and engine',!C.lib.samples.length&&!S.jobs.length&&S.models.int8.ok&&S.models.shared.ok&&S.runtime);
 const reference='你好，欢迎使用语音工作室。今天的天气真不错。';
 const add=(role,name)=>api('add',{file:qa.file,name,role,text:reference,group:'鸣潮'});
 const a=await add('鸣潮_菲比','鸣潮_菲比'),b=await add('鸣潮_菲比','第二条'),c=await add('旁白','平静');
 await sync();nav('voices');await sleep(500);
 const control=(id,cmd)=>$('[data-sample="'+id+'"] [data-do="'+cmd+'"]');
 test('two independently addressable samples',!!control(a.id,'editSample')&&!!control(b.id,'removeSample')&&$$('[data-sample]').length===2);
 fill($('#tx'+a.id),'保留未保存的第一条');
 await click(control(b.id,'editSample'));await wait(()=>$('#editName'),'edit sample');
 await wait(()=>$('#sampleAudio').duration>0,'old audio');
 $('#editTags').value='温柔、日常';$('#editName').value='轻声';$('[data-do=replaceRecording]').click();
 await wait(()=>$('#recording').dataset.file,'replace recording');
 test('replacement clears previous transcript',$('#editTranscript').value==='');
 $('#editTranscript').value=reference;$('#makeDefault').checked=true;
 await sleep(470);await action('edit-sample');$('[data-do=applySample]').click();
 await wait(()=>!$('dialog').open,'save edit');await sync();
 const saved=C.lib.samples.find(s=>s.id===b.id);
 test('name, replacement audio, transcript and new default persisted',saved.name==='轻声'&&saved.file!==b.file&&saved.text===reference&&C.lib.roles[0].default===b.id);
 test('first draft and saved recording unchanged',$('#tx'+a.id).value==='保留未保存的第一条'&&C.lib.samples[0].file===a.file&&C.lib.samples[0].text===reference);
 fill($('#tx'+a.id),reference);control(a.id,'saveSample').click();await wait(()=>!voiceDrafts.has(a.id),'save inline transcript');
 await sleep(320);await action('voices');
 await click(control(b.id,'use'));
 test('use second reference in clone',doc.voice===b.id&&$('.voice-face').title==='鸣潮 - 菲比 - 轻声');
 const expected=['鸣潮 - 菲比 - 参考音色 1','鸣潮 - 菲比 - 轻声','鸣潮 - 旁白 - 平静'];
 test('three-level names without repeated prefixes',JSON.stringify(C.lib.samples.map(voiceLabel))===JSON.stringify(expected));
 const choose=async(el,role,id)=>{
  el.click();await wait(()=>$('.voice-picker[open] #voiceSearch'),'open picker');
  fill($('#voiceSearch'),role);
  if(!$('#pickSamples [data-sid="'+id+'"]')){
   const wanted=C.lib.roles.find(r=>r.id===C.lib.samples.find(s=>s.id===id)?.role);
   $$('.pick-person').find(b=>b.title===wanted.group+' / '+shortName(wanted))?.click()
  }
  await wait(()=>$('#pickSamples [data-sid="'+id+'"]'),'match '+role);
  $('#pickSamples [data-sid="'+id+'"]').click();$('#pickConfirm').click();
  await wait(()=>!$('dialog').open,'close chooser');await sleep(100)
 };
 test('tags persisted',saved.tags.join(' ')==='温柔 日常');
 test('brand, caption and content share a continuous background',getComputedStyle(document.body).backgroundImage.includes('gradient')&&['aside','#brand','#desk','header','main'].every(sel=>{
  const style=getComputedStyle($(sel));return style.backgroundImage==='none'&&style.backgroundColor==='rgba(0, 0, 0, 0)'&&!parseFloat(style.borderBottomWidth)&&!parseFloat(style.borderRightWidth)
 }));
 await sleep(550);await action('clone-card');
 const real=C.lib;C.lib=copy(real);
 for(const group of ['原神','星穹铁道','自定义'])C.lib.groups.push(group);
 const examples=['椿','守岸人','今汐','长离','折枝','相里要','散华','维里奈','鉴心','炽霞','秧秧','白芷','忌炎','桃祈','丹瑾','莫特斐'];
 for(let n=0;n<1000;n++){
  const rid='demo'+n;
  C.lib.roles.push({id:rid,name:examples[n]||'试音角色 '+n,group:n<examples.length?'鸣潮':C.lib.groups[2+n%3],default:rid+'s',fav:n===0,avatar:''});
  C.lib.samples.push({...a,id:rid+'s',name:n%2?'日常对白':'平静叙述',role:rid,used:n===3?Date.now()/1000:0})
 }
 await click($('.voice-face'));await wait(()=>$('#voiceSearch'),'large cast');
 await sleep(420);test('1002 roles windowed',/1002/.test($('#pickCount').innerText)&&$$('.pick-person').length<40&&$$('.pick-person').length>=6);
 test('picker fits viewport',$('dialog').scrollWidth<=$('dialog').clientWidth+1&&$('dialog').scrollHeight<=$('dialog').clientHeight+1);
 await action('chooser');
 await action('narrow');
 const okRect=$('#pickConfirm').getBoundingClientRect();
 test('compact selector '+innerWidth+'x'+innerHeight,innerWidth<=990&&innerHeight<=680&&$('dialog').scrollWidth<=$('dialog').clientWidth+1&&$('dialog').scrollHeight<=$('dialog').clientHeight+1&&okRect.bottom<=innerHeight&&okRect.right<=innerWidth);
 await action('chooser-compact');await action('wide');
 $('#pickScroll').scrollTop=$('#pickScroll').scrollHeight;await sleep(180);
 test('last virtual role reachable',!!$('[data-entry="1001"]'));
 fill($('#voiceSearch'),'shouanren');test('full pinyin matches name',$$('.pick-person').length===1&&$('#pickPath').innerText.includes('守岸人'));
 fill($('#voiceSearch'),'fb');test('initials match name',$$('.pick-person').length===1&&$('#pickPath').innerText.includes('菲比'));
 fill($('#voiceSearch'),'温柔');test('search sample tags',$('#pickPath').innerText.includes('轻声'));
 fill($('#voiceSearch'),'no-such-label');test('empty result safely disabled',$('#pickConfirm').disabled&&!$('.pick-person'));
 fill($('#voiceSearch'),'');$('#pickLayout').click();test('list layout',$('#pickGrid').classList.contains('as-list'));
 $('[data-filter=fav]').click();test('favorite filter',$$('.pick-person').length===1&&$('#pickPath').innerText.includes('椿'));
 $('[data-filter=recent]').click();test('recent filter',$$('.pick-person').length===1&&$('#pickPath').innerText.includes('长离'));
 $('[data-filter=g1]').click();test('group filter',$('#pickCount').innerText.includes('18'));
 $('#pickLayout').click();fill($('#voiceSearch'),'fei bi');
 test('split pinyin search',$('#pickPath').innerText.includes('菲比'));
 $('#pickPlayer').muted=true;$('#pickDetail [data-hear="1"]').click();
 await wait(()=>$('#pickPlayer').currentTime>.3,'audition start');
 const audio1=$('#pickPlayer');test('local audio playing with waveform',!audio1.paused&&!!$('#pickWave i'));
 await wait(()=>$('#pickWave i.heard'),'wave progress');
 test('wave marks played bars only',!!$('#pickWave i.heard:first-child')&&!$('#pickWave i.heard:last-child'));
 $('#pickSamples [data-n="0"]').click();test('selection stops previous sample',audio1.paused);
 $('.pick-footer [data-modal]').click();await sleep(90);
 test('cancel retains reference',doc.voice===b.id);
 C.lib=real;
 await click($('.voice-face'));await wait(()=>$('#pickPin'),'favorite editor');
 $('#pickPin').click();await wait(()=>C.lib.roles[0].fav,'pin role');
 test('favorite persisted',(await api('config')).lib.roles[0].fav);
 const item=$('.pick-person');item.dispatchEvent(new MouseEvent('click',{detail:2,bubbles:true}));
 await wait(()=>!$('dialog').open,'double-click default');test('double click selects default',doc.voice===b.id);
 await loadDoc(fresh('multi'));fill($('#script'),Array.from({length:200},(_,i)=>'角色'+(i%4)+'：第'+i+'句。').join('\n'));
 await wait(()=>doc.rows.length===200,'long script');
 test('200 lines grouped into 4 speakers',$$('.cast-row').length===4&&castGroups().every(g=>g.count===50));
 await loadDoc(fresh('multi'));fill($('#script'),'主角：雨停了。\n主角：一起走吧。\n菲比：好。\n旁白：她收起了伞。');
 await wait(()=>$$('.cast-row').length===3,'speaker detection');
 test('unassigned speakers and counts',$('.cast-alert')&&castGroups()[0].count===2&&!doc.rows[0].voice);
 await choose($('[data-do=mapVoice][data-v="主角"]'),'fb',b.id);
 test('speaker-wide assignment preserves text speaker',doc.rows[0].role==='主角'&&doc.rows[0].voice===b.id&&doc.rows[1].voice===b.id);
 $('[data-do=toggle]').click();await wait(()=>$('.clip'),'show sentence editor');
 await choose($('#card1 [data-do=lineVoice]'),'旁白',c.id);
 await choose($('[data-do=mapVoice][data-v="主角"]'),'菲比',a.id);
 test('line override survives speaker-wide change',doc.rows[0].voice===a.id&&doc.rows[1].voice===c.id&&doc.rows[1].role==='主角'&&doc.rows[1].assigned);
 await sleep(350);await action('cast');
 $('[data-do=castPresets]').click();await wait(()=>$('#castName'),'preset save');
 $('#castName').value='第一季';$('[data-modal=save]').click();await wait(()=>C.casts['第一季'],'preset stored');
 test('cast preset stores IDs only',C.casts['第一季']['主角']===a.id&&!JSON.stringify(C.casts).includes('.wav'));
 await choose($('[data-do=mapVoice][data-v="主角"]'),'菲比',b.id);
 $('[data-do=castPresets]').click();await wait(()=>$('#castList'),'preset open');$('[data-modal=apply]').click();
 await wait(()=>doc.rows[0].voice===a.id,'apply preset');test('preset keeps line override',doc.rows[1].voice===c.id);
 const file=await api('save',{doc,portable:true});
 const opened=await api('open',{path:file});
 test('portable cast remains usable',!opened.missing.length&&opened.rows[1].assigned&&opened.rows[1].sample.id===c.id&&opened.cast['主角']===a.id);
 $('[data-do=toggle]').click();await wait(()=>$('#script'),'edit whole script');
 fill($('#script'),doc.text.replace('一起走吧。','一起回家吧。'));
 await wait(()=>doc.rows[1].text==='一起回家吧。','edit original line');
 test('whole-text edit keeps custom voice',doc.rows[1].assigned&&doc.rows[1].voice===c.id);
 $('[data-do=toggle]').click();await wait(()=>$('.clip'),'return to individual lines');
 $('#card1 [data-do=inherit]').click();test('reset per-line override',!doc.rows[1].assigned&&doc.rows[1].voice===a.id);
 await loadDoc(fresh('srt'));fill($('#script'),'1\n00:00:00,000 --> 00:00:02,000\n菲比：雨停了。\n\n2\n00:00:02,000 --> 00:00:04,000\n旁白：出发吧。');
 await wait(()=>$$('.cast-row').length===2,'parse SRT');
 $('[data-do=route][data-v=manual]').click();await wait(()=>$('.marked'),'manual SRT');
 $$('.marked').forEach(el=>el.click());await choose($('[data-do=assign]'),'菲比',a.id);
 test('SRT batch preserves speakers and timing',doc.rows[1].role==='旁白'&&doc.rows[1].start===2&&doc.rows.every(r=>r.assigned&&r.voice===a.id));
 $('[data-do=route][data-v=single]').click();await wait(()=>singleVoice(),'single SRT');
 await choose($('.voice-face'),'菲比',b.id);
 test('single mode uses shared card without losing overrides',doc.voice===b.id&&doc.rows[1].voice===a.id&&!$('[data-do=assign]'));
 $('[data-do=route][data-v=auto]').click();await wait(()=>!singleVoice(),'return to auto');
 test('restored manual SRT assignments',doc.rows.every(r=>r.assigned&&r.voice===a.id));
 async function result(id){
  const end=Date.now()+280000;
  while(Date.now()<end){
   const j=S.jobs.find(j=>j.id===id);
   if(j?.state==='failed')throw Error(j.error);
   if(j?.state==='done')return await api('job',{id});
   await sleep(450);await tick()
  }
  throw Error('Generation timed out '+id)
 }
 const outputs=[];
 await loadDoc(fresh('multi'));fill($('#script'),'未分配角色：你好。');
 await wait(()=>$('.cast-alert'),'unassigned warning before native click');
 await click($('[data-do=submit][data-v=now]'));await wait(()=>$('.clip'),'missing role');
 test('unmatched speaker is focused without queuing a wrong voice',document.activeElement===$('.line-voice button')&&!S.jobs.length);
 for(const [mode,how] of [['advanced','now'],['basic','queue'],['multi','now'],['multi','queue'],['srt','now'],['srt','queue'],['basic','now'],['advanced','queue']]){
  const label=mode+' '+how,d=fresh(pageMode(mode));d.mode=mode;d.name='QA '+label;d.seed=21+outputs.length;
  await loadDoc(d);await sleep(380);
  const many=mode==='multi',srt=mode==='srt';
  const text=many?'菲比：早上好。\n旁白：天气真不错。':srt?'1\n00:00:00,000 --> 00:00:02,000\n雨停了。\n\n2\n00:00:02,000 --> 00:00:04,000\n我们出发吧。':'早上好，今天的天气真不错。';
  fill($('#script'),text);
  if(srt&&how==='queue'){
   $('[data-do=toggle]').click();await wait(()=>$('.clip'),'srt cards');
  }
  await choose($('.voice-face'),'菲比',b.id);
  if(srt&&how==='queue'){
   test('default applies to imported subtitle rows',doc.rows.every(r=>r.voice===b.id));
   test('sentence choices use same names',$('.line-voice button').title===expected[1]);
   await choose($('#card1 [data-do=lineVoice]'),'旁白',c.id);
  }
  if(many&&how==='queue'){
   $('[data-do=toggle]').click();await wait(()=>$('.clip'),'role cards');
   $('.marked').click();await choose($('[data-do=assign]'),'菲比',b.id);
   test('batch selector uses same names',$('.line-voice button').title===expected[1]);$('.marked').click();
  }
  test('fresh '+label,!doc.result&&doc.rows.every(r=>!r.audio)&&!marked().length);
  const before=Math.max(0,...S.jobs.map(j=>j.id));
  await click($('[data-do=submit][data-v='+how+']'));
  await wait(()=>S.jobs.some(j=>j.id>before),'native submit '+label,15);
  const job=S.jobs.find(j=>j.id>before);
  test('single click enqueued '+label,S.jobs.filter(j=>j.id>before).length===1&&job.mode===mode&&job.total===(many||srt?2:1));
  const out=await result(job.id),info=await api('inspect',{file:out.result});
  test('non-silent '+label+' '+info.duration+'s',info.duration>.4&&Math.max(...info.peaks)>.025&&out.rows.every(r=>r.audio&&r.duration>0)&&!out.redo);
  test('correct reference snapshots '+label,out.rows[0].sample.file===saved.file&&(!many||out.rows[1].sample.id===c.id)&&(!(srt&&how==='queue')||out.rows[1].sample.id===c.id));
  outputs.push(out.result);
  if(how==='now'){
   await wait(()=>$('#preview')?.duration>0,'result preview');
   test('result loaded '+label,doc.result===out.result);
   if(many){
    $('[data-do=toggle]').click();await wait(()=>$('.clip'),'redo cards');
    $$('.marked')[1].click();await click($('[data-do=redoSelected]'));
    await wait(()=>$('#compare'),'redo result',70);
    $('[data-modal=ok]').click();await wait(()=>doc.result!==out.result,'apply redo');
    test('redo only changes checked row',doc.rows[0].audio===out.rows[0].audio&&doc.rows[1].audio!==out.rows[1].audio);
   }
   await sleep(320);await action(mode+'-result')
  }
 }
 await loadDoc(fresh('srt'));fill($('#script'),'1\n00:00:00,000 --> 00:00:02,000\n菲比：雨停了。\n\n2\n00:00:02,000 --> 00:00:04,000\n旁白：我们出发吧。');
 await wait(()=>$$('.cast-row').length===2,'single SRT rows');
 $('[data-do=toggle]').click();await wait(()=>$('.clip'),'open SRT rows');
 await choose($('#card1 [data-do=lineVoice]'),'菲比',a.id);
 $('[data-do=route][data-v=single]').click();await wait(()=>singleVoice(),'use one reference');
 await choose($('.voice-face'),'旁白',c.id);
 const maxId=Math.max(...S.jobs.map(j=>j.id));
 await click($('[data-do=submit][data-v=now]'));
 await wait(()=>S.jobs.some(j=>j.id>maxId),'single SRT scheduled');
 const shared=await result(S.jobs.find(j=>j.id>maxId).id);
 const sharedInfo=await api('inspect',{file:shared.result});outputs.push(shared.result);
 test('non-silent single SRT with preserved role and per-line assignments',shared.routing==='single'&&shared.reference.id===c.id&&shared.rows[0].voice===b.id&&shared.rows[1].assigned&&shared.rows[1].voice===a.id&&shared.rows.every(r=>r.audio&&r.duration>0)&&sharedInfo.duration>2&&Math.max(...sharedInfo.peaks)>.025);
 await wait(()=>doc.result===shared.result,'single SRT preview');await sleep(360);await action('srt-single');
 nav('voices');await sleep(400);
 await click(control(b.id,'removeSample'));await wait(()=>$('dialog').open,'delete dialog');
 $('dialog .actions [data-modal=""]').click();await sleep(150);
 test('cancel deletion preserves sample',!!control(b.id,'removeSample'));
 await click(control(b.id,'removeSample'));await wait(()=>$('dialog').open,'confirm deletion');
 $('[data-modal=ok]').click();await wait(()=>!control(b.id,'removeSample'),'delete second');
 test('delete default promotes first',C.lib.roles[0].default===a.id&&C.lib.samples.length===2);
 const old=await api('job',{id:1});
 test('deleted sample still playable from completed job',(await api('inspect',{file:old.rows[0].sample.file})).duration>0);
 await loadDoc(old);
 test('saved project identifies archived recording',$('.voice-face').innerText.includes('工程内')&&doc.reference.file===saved.file);
 $('.voice-face').click();await wait(()=>$('.voice-picker[open]'),'archived voice chooser');
 test('archived selection retained on open',$('#pickPath').innerText.includes('工程内'));
 fill($('#voiceSearch'),'菲比');
 test('search prioritizes current version and retains both sources',$$('.pick-person').length===2&&!!$('#pickSamples [data-sid="'+a.id+'"]')&&!$('#pickPath').innerText.includes('工程内'));
 $$('.pick-person').find(b=>b.title.startsWith('工程内 /')).click();
 test('archived voice remains selectable',!!$('#pickSamples [data-sid="'+b.id+'"]'));
 $('.pick-footer [data-modal]').click();await sleep(120);
 await choose($('.voice-face'),'菲比',a.id);
 test('reselecting the library voice clears old references',!doc.reference&&doc.rows.every(r=>!r.sample&&r.voice===a.id));
 nav('queue');await sleep(500);
 const count=S.historyCount;
 test('all completed tasks visible',count===10&&$$('#history input').length===count);
 $$('#history input')[0].click();$$('#history input')[2].click();const picked=selectedHistory();
 queueRefresh();test('selection survives refresh',picked.length===2&&selectedHistory().join()===picked.join()&&$('#historyAll').indeterminate);
 await action('history');
 await click($('#historyTools [data-v=selected]'));await wait(()=>$('dialog').open,'selected confirmation');
 test('confirmation shows selected count',$('dialog').innerText.includes('2 条'));
 $('[data-modal=ok]').click();await wait(()=>S.historyCount===count-2,'selected cleared');
 test('only checked records removed',!S.jobs.some(j=>picked.includes(j.id))&&selectedHistory().length===0);
 $('#historyAll').click();test('select visible history',selectedHistory().length===count-2);$('#historyAll').click();
 await click($('#historyTools [data-v=all]'));await wait(()=>$('dialog').open,'clear all confirmation');
 $('dialog .actions [data-modal=""]').click();await tick();
 test('cancel clear leaves records',S.historyCount===count-2);
 await click($('#historyTools [data-v=all]'));await wait(()=>$('dialog').open,'clear all again');
 $('[data-modal=ok]').click();await wait(()=>S.historyCount===0,'all cleared');
 test('history cleared without removing output',$('#historyTools').hidden&&!$$('#history input').length&&(await Promise.all(outputs.map(file=>api('inspect',{file})))).every(v=>v.duration>0));
 test('no uncaught JS errors',!window.faults.length);
 qa.action='done'
})().catch(e=>{qa.error=e.message+' '+e.stack;qa.action='error'})
