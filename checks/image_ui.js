(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const test=(name,ok)=>{if(!ok)throw Error(name);qa.events.push('PASS '+name)};
 const wait=async(fn,name,seconds=12)=>{
  const end=performance.now()+seconds*1000;
  while(!fn()){
   if(faults.length||performance.now()>end)throw Error(name+' '+faults.join(' / ')+' '+$('#toast').innerText);
   await sleep(100)
  }
 };
 const snap=async n=>{await sleep(400);$('#toast').style.display='none';qa.action=n;await wait(()=>!qa.action,n)};
 const b=k=>$(`[data-im="${k}"]`);
 const input=(sel,v)=>{const e=$(sel);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))};
 const fits=()=>['main','.img-panel','.img-toolbar','.img-work','.img-left','header','.img-scroll'].every(sel=>$(sel).scrollWidth<=$(sel).clientWidth+1);
 const alpha=()=>$('#imMask').getContext('2d').getImageData(576,384,1,1).data[3];
 const state=()=>api('image',{op:'open'});
 const deselect=async pid=>{
  const x=b('deselect'),box=x.getBoundingClientRect();
  test('original X is a separate deselect action',x.previousElementSibling.dataset.version==='original'&&x.title.includes('取消选择')&&box.width===24);
  qa.xy=[box.x+box.width/2,box.y+box.height/2].map(Math.round);
  qa.action='click';await wait(()=>!qa.action&&$('#imEmpty').offsetWidth&&b('submit').disabled,'deselect original');
  test('deselect returns to import without deleting',!$('dialog').open&&!$('#imFilm button')&&!(await state()));
  b('projects').click();await wait(()=>$(`.im-projects [data-modal="${pid}"]`),'saved project');
  $(`.im-projects [data-modal="${pid}"]`).click();
  await wait(()=>$('#imPhoto').naturalWidth===1152&&!b('submit').disabled,'reopen saved project')
 };
 C=await api('settings',{opts:{imageChain:false}});
 nav('image');await sleep(600);
 test('version and image entry',C.version==='v3.0'&&$('#voiceTabs').hidden&&$('.img-desk')&&$('#imEmpty').offsetWidth);
 test('wide layout',fits());await snap('empty');
 const c=document.createElement('canvas');c.width=1152;c.height=768;
 const ctx=c.getContext('2d');ctx.fillStyle='#eef2fa';ctx.fillRect(0,0,c.width,c.height);
 ctx.strokeStyle='#d7e1f5';ctx.beginPath();
 for(let x=0;x<=1152;x+=48){ctx.moveTo(x,0);ctx.lineTo(x,768);ctx.moveTo(0,x);ctx.lineTo(1152,x)}
 ctx.stroke();
 const ellipse=(color,x,y,rx,ry)=>{ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill()};
 ellipse('#ced9ef',580,420,185,190);ellipse('#608af0',576,384,170,170);ellipse('#aac6fc',520,300,60,40);
 const dt=new DataTransfer();dt.items.add(new File([await new Promise(r=>c.toBlob(r))],'蓝色球体.png',{type:'image/png'}));
 $('#imStage').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
 await wait(()=>!b('brush').disabled&&$('#imPhoto').naturalWidth===1152,'import');
 test('native size canvas and workflow defaults',$('#imMask').width===1152&&b('edge768').classList.contains('im-on')&&$('#im-steps').value==='25'&&$('#im-expand').value==='50');
 input('#imSize','400');
 const box=$('#imMask').getBoundingClientRect();qa.xy=[box.x+box.width/2,box.y+box.height/2].map(Math.round);
 qa.action='click';await wait(()=>!qa.action&&alpha()>0,'paint native click');
 b('undo').click();await wait(()=>alpha()===0,'undo');b('redo').click();await wait(()=>alpha()>0,'redo');
 test('paint undo redo',alpha()===255);
 b('memory').click();await wait(()=>$('#named'),'memory');input('#named','保留浅色网格和投影');finish('ok');await wait(()=>$('.im-keep'),'kept');
 b('hide').click();test('blue reference mode',b('hide').classList.contains('im-on'));b('normal').click();
 input('#imPrompt','将选区中的蓝色球体改成橙色，保持球体轮廓与原有高光。');b('lock').click();
 test('locked exact prompt',$('#imPrompt').readOnly);
 b('favorite').click();await wait(()=>$('#imFavText'),'favorite');finish('ok');await sleep(240);
 b('library').click();await wait(()=>$('#imEntries .im-entry'),'saved favorite');test('favorite survives reopening',$('#imEntries').innerText.includes('橙色'));finish('');
 await imageDesk.flush();let p=await state();
 test('draft saved with alpha mask and explicit memory',p.draft.mask&&p.draft.memory[0].on&&p.draft.locked);
 await snap('editor');await snap('narrow');await snap('small');test('narrow layout',fits()&&$('#imStage').offsetHeight>=170);
 await snap('wide');
 await deselect(p.id);
 test('deselect retained prompt, mask and memory',alpha()>0&&$('#imPrompt').value===p.draft.prompt&&$('.im-keep').innerText.includes('网格'));
 nav('clone');test('six voice tools retained',$$('.voice-strip button').length===6&&!$('#voiceTabs').hidden);nav('image');
 await wait(()=>$('#imMask')?.width===1152&&alpha()>0&&!b('submit').disabled,'reload draft');
 test('reopened mask, prompt, memory',$('#imPrompt').readOnly&&$('.im-keep').innerText.includes('网格'));
 b('settings').click();await wait(()=>$('#imRule'),'settings');
 test('embedded image engine with shared model directory, no external port',$('#imModels')&&$('#imBrowse')&&!$('#imPort')&&$('dialog').innerText.includes('内嵌 ComfyUI'));
 test('vision default no credentials',$('#imRule').value.includes('Qwen Image 2.1')&&$('#imKey').type==='password'&&!$('#imKey').value);
 await snap('settings');
 if(C.opts.imageQA){
  input('#imURL','http://127.0.0.1:'+C.opts.visionPort+'/v1');input('#imModel','local-test-VL');finish('save');
  await sleep(500);
  b('lock').click();b('assistant').click();
  await wait(()=>$('dialog[open] .im-tiles img')?.naturalWidth===768,'cloud preview',130);
  await wait(()=>S.engine==='已就绪'&&S.url,'embedded engine started');
  test('crop and audio share the same embedded engine',await api('image',{op:'check'})===S.url&&new URL(S.url).hostname==='127.0.0.1');
  test('before sending: cropped image, locator and explicit memory',$$('.im-tiles img').length===2&&$('dialog').innerText.includes('网格'));
  await snap('consent');finish('ok');await wait(()=>$('#imCandidate'),'mock provider');
  test('model output is editable before applying',$('#imCandidate').value.includes('橙色')&&!$('#imCandidate').readOnly);
  finish('ok');await wait(()=>$('#imPrompt').readOnly&&$('#imPrompt').value.includes('左上方'),'apply and lock');
  test('accepted prompt auto-locks',!b('lock').disabled);
  b('preview').click();await wait(()=>$('.im-tiles img')?.naturalWidth===768,'real crop',90);await snap('crop');finish('');
  await wait(()=>!b('submit').disabled,'available');
  $('#imStrict').click();b('submit').click();
  await wait(()=>S.jobs.find(j=>j.mode==='image'),'queue submission');
  const ready=()=>{
   const j=S.jobs.find(j=>j.mode==='image');
   if(j?.state==='failed')throw Error(j.error);
   return $('#imAfter')?.naturalWidth===1152&&!$('#imAfter').hidden
  };
  await wait(ready,'real sampler and comparison',360);
  test('GPU full-size result',ready()&&$$('[data-version]').length===2);
  await snap('compare');const result=await state();
  test('seed and locked prompt in history',result.versions[0].settings.seed===result.draft.lastSeed&&result.versions[0].settings.locked);
  b('adopt').click();await wait(()=>$('#imMask')&&!$('#imMask').hidden&&$('#imPrompt').value===''&&alpha()===0,'adopt');
  test('adopt retains explicit memory and clears mask',$('.im-keep').innerText.includes('网格'));
  b('back').click();await wait(()=>$('#imInfo').textContent.includes('原图')&&alpha()>0,'base undo');
  test('undo adoption restores prior mask and memory',$('.im-keep').innerText.includes('网格')&&$('#imPrompt').readOnly);
  nav('queue');await sleep(350);
  test('image history is not sent to audio player',!$('[data-job] [data-do=play]')&&$('[data-job] [data-v^="edit:"]'));
  $('[data-job] [data-v^="edit:"]').click();await wait(()=>$('#imPhoto')?.naturalWidth===1152&&b('result')?.classList.contains('im-on'),'open job');
  b('restore').click();await wait(()=>!$('#imMask').hidden&&alpha()>0&&$('#imSeed').value!=='','restore settings');
  test('reopened version recovers its own mask and seed',$('#imPrompt').readOnly&&$('#imSeed').value==String(result.draft.lastSeed));
  await wait(()=>!b('again').disabled,'reroll button');b('again').click();
  await wait(()=>{const jobs=S.jobs.filter(j=>j.mode==='image');if(jobs.some(j=>j.state==='failed'))throw Error('reroll failed');return $$('[data-version]').length===3},'real reroll',310);
  const [a,b2]=(await state()).versions.map(v=>v.settings);
  test('reroll changed only seed without a second cloud call',a.seed!==b2.seed&&JSON.stringify({...a,seed:0})===JSON.stringify({...b2,seed:0}));
  await snap('reroll');
  const buttons=()=>$$('#imFilm [data-im^="removeVersion:"]');
  const selection=()=>$('#imFilm .current')?.dataset.version;
  const current=selection();
  test('each result has its own X',buttons().length===2&&buttons()[1].title.includes('V02'));
  buttons()[0].click();await wait(()=>$('dialog[open]'),'delete version confirmation');
  test('delete identifies exact version without switching preview',$('dialog h3').textContent.includes('V01')&&selection()===current);
  finish('');
  test('cancel keeps both versions and comparison',(await state()).versions.length===2&&selection()===current&&!$('#imAfter').hidden);
  await deselect(p.id);
  test('reopening retains both results and selection',buttons().length===2&&selection()===current&&alpha()>0);
  const job=S.jobs.find(j=>j.mode==='image');
  nav('queue');await imageDesk.flush();await tick();
  const row=()=>$(`#history [data-job="${job.id}"]`);
  const remove=()=>row()?.querySelector('[data-v^="removeOutput:"]');
  await wait(remove,'image output action');
  test('delete output follows clear history',remove().textContent==='删除成品'&&remove().previousElementSibling.textContent==='清除记录');
  await snap('image-history');
  remove().click();await wait(()=>$('dialog[open]'),'confirm image delete');
  test('confirm identifies image and task',$('dialog').innerText.includes('成品图片')&&$('dialog').innerText.includes('#'+job.id));
  $('dialog .actions [data-modal=""]').click();
  test('cancel retains both results',(await state()).versions.length===2&&remove());
  remove().click();$('dialog [data-modal="ok"]').click();
  await wait(()=>row()&&!remove()&&!row().querySelector('[data-do=reveal]'),'remove image, keep row');
  test('delete retains original and other result',(await state()).versions[0].file===result.versions[0].file&&S.historyCount===2);
  row().querySelector('[data-v^="edit:"]').click();
  await wait(()=>$('#imPhoto')?.naturalWidth===1152&&$$('[data-version]').length===2,'reopen after deletion');
  test('no broken thumbnails after deletion',$$('[data-version] img').every(i=>i.naturalWidth>0));
  b('compare').click();await wait(()=>!$('#imAfter').hidden,'compare remaining version');
  const remaining=S.jobs.find(j=>j.mode==='image'&&j.output);
  buttons()[0].click();await wait(()=>$('dialog[open]'),'remove final version');finish('ok');
  await wait(()=>!buttons().length&&$('#imAfter').hidden&&$('#imPhoto').naturalWidth===1152&&b('result').disabled,'back to original');
  await wait(()=>!S.jobs.find(j=>j.id===remaining.id)?.output,'job output cleared');
  test('last X retains original, mask and history',selection()==='original'&&b('deselect')&&alpha()>0&&S.historyCount===2&&!(await state()).versions.length);
  nav('queue');await tick();
  test('thumbnail deletion also removes queue actions',!$('#history [data-v^="removeOutput:"]')&&!$('#history [data-do=reveal]')&&$$('#history [data-job]').length===2)
 }else finish('');
 await wait(()=>!working,'queue clock setup');
 const saved=S;
 working=true;
 try{
  const job={id:28,mode:'image',name:'图片2 · 局部编辑',state:'working',stamp:'09:25:01',elapsed:10,started:Date.now()/1000-39,done:0,total:1};
  S={...S,active:job.id,jobs:[job,{...job,id:27,state:'done',done:1,elapsed:35}],historyCount:1,historyCounts:{all:1,image:1,audio:0}};
  nav('queue');
  const clock=()=>$('#running .job-time'),seconds=()=>parseInt(clock().textContent);
  const row=clock(),start=seconds(),box=$('#history input');box.click();
  await sleep(1100);frame();await sleep(1100);
  test('0/1 image time advances without rebuilding rows',seconds()>=start+2&&clock()===row&&box.isConnected&&box.checked&&row.textContent.includes('0 / 1'));
  await act.historyKind('audio');
  test('empty audio history keeps the live image clock',clock()===row&&$('#historyTools').hidden&&!$('#history input'));
  await act.historyKind('image');
  test('switching categories clears selection without resetting elapsed time',clock()===row&&!$('#history input').checked);
  S.active=null;job.state='paused';job.elapsed=seconds();frame();
  const paused=seconds();await sleep(1150);
  test('paused and completed times stay fixed',seconds()===paused&&parseInt($('#history .job-time').textContent)===35);
  Object.assign(job,{mode:'multi',state:'working',started:Date.now()/1000,done:1,total:3});S.active=job.id;frame();
  await sleep(1150);
  test('resuming retains elapsed time and updates ETA',seconds()>paused&&clock().textContent.includes('约剩 '+seconds()*2+' 秒'));
  const old=clock();nav('image');const oldTime=old.textContent;await sleep(1100);
  test('leaving queue stops detached clock',!old.isConnected&&old.textContent===oldTime)
 }finally{S=saved;working=false}
 test('no unhandled UI faults',!faults.length);qa.action='done'
})().catch(e=>{qa.error=e.stack+' / '+e.message+' / '+(document.querySelector('#toast')?.textContent||'');qa.action='error'})
