(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const test=(label,ok)=>{if(!ok)throw Error(label);qa.events.push('PASS '+label)};
 async function wait(fn,seconds=8){for(let i=0;i<seconds*1000/60;i++){if(fn())return;await sleep(60)}throw Error('timeout '+fn+' '+faults.join())}
 async function shot(name){await sleep(410);$('#toast').style.display='none';qa.action=name;await wait(()=>!qa.action)}
 const tab=k=>$('#pref-tab-'+k).click();
 const set=(key,val)=>{
  const el=$('[data-pref="'+key+'"]');
  if(el.type==='checkbox'){if(el.checked!==val)el.click();return}
  el.value=String(val);
  for(const event of ['input','change'])el.dispatchEvent(new Event(event,{bubbles:true}))
 };
 const fits=()=>['main','#preferences','.pref-nav','.pref-panel:not([hidden])'].every(k=>$(k).scrollWidth<=$(k).clientWidth+1)&&
  $$('.pref-panel:not([hidden]) .box,.pref-panel:not([hidden]) .pref-row').every(el=>el.scrollWidth<=el.clientWidth+1);
 const original=fresh('clone');
 test('isolated application profile',C.paths.cache.includes('qa-'));
 nav('settings');test('five panels and only general initially visible',$$('.pref-nav button').length===5&&$$('.pref-panel:not([hidden])').length===1&&!$('#pref-general').hidden);
 $('[data-mode=light]').click();await preferences.flush();
 test('general layout at 1430',fits());await shot('general');
 set('bottomPlayer',false);set('metrics',false);set('motion',false);set('glass',67);await preferences.flush();
 test('live changes persist together',!C.opts.bottomPlayer&&!C.opts.metrics&&$('#miniPlayer').hidden&&$('#miniMetrics').hidden&&$('footer').hidden&&document.documentElement.classList.contains('still')&&C.opts.glass===67);
 set('motion',true);set('bottomPlayer',true);set('metrics',true);set('glass',46);
 $('[data-swatch="1"]').click();await preferences.flush();
 test('palette and preview linked',$('#themeName').innerText==='海盐青'&&C.opts.color==='#087b87'&&$('#color').value==='#087b87');
 await act.undoPref();test('undo restores both colors',C.opts.color==='#545aea'&&C.opts.accent==='#7864fa');
 $('[data-mode=dark]').click();await preferences.flush();
 test('dark mode applied and saved',document.documentElement.classList.contains('dark')&&C.opts.theme==='dark');await shot('dark');
 $('#pref-tab-general').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
 test('keyboard changes tab and focus',document.activeElement.id==='pref-tab-creation'&&!$('#pref-creation').hidden);
 set('cloneMode','basic');set('speed',1.15);set('gap',0);set('format','flac');set('imageEdge',1024);set('imageReference',false);set('imageChain',true);set('retryLock',false);
 await preferences.flush();await sync();
 const next=fresh('clone');
 test('default changes only affect new audio projects',original.mode==='advanced'&&original.speed===1&&next.mode==='basic'&&next.speed===1.15&&next.format==='flac'&&next.gap===0);
 const source=document.createElement('canvas');source.width=320;source.height=200;
 const ctx=source.getContext('2d');ctx.fillStyle='#d9e5fb';ctx.fillRect(0,0,320,200);
 ctx.fillStyle='#4163dc';ctx.beginPath();ctx.arc(160,100,43,0,Math.PI*2);ctx.fill();
 const image=await api('image',{op:'import',name:'QA.png',data:source.toDataURL()});
 test('new image project uses all four preferences',image.draft.hide&&image.draft.edge===1024&&image.draft.chain&&!image.draft.retryLock);
 set('imageEdge',768);await preferences.flush();
 test('existing image project not changed',(await api('image',{op:'open',project:image.id})).draft.edge===1024);
 await shot('creation-dark');tab('models');
 test('existing model controls integrated',!!$('#modelManager')&&$$('[name=defaultModel]').length===2&&$('#modelManager').offsetWidth>0);
 $('[name=defaultModel][value=bf16]').click();await preferences.flush();await wait(()=>C.opts.defaults.model==='bf16');
 test('model changes preserve creation defaults',fresh('multi').speed===1.15&&fresh('srt').gap===0&&fresh('clone').model==='bf16');
 await shot('models-dark');tab('engine');
 test('unload opt-in default',!$('#unloadAfterTask').checked&&!$('#idleMinutes').disabled);
 set('idleMinutes',15);set('unloadAfterTask',true);set('autosaveSeconds',60);set('backupCount',20);await preferences.flush();
 test('release timer disabled but kept',C.opts.unloadAfterTask&&$('#idleMinutes').disabled&&$('#idleMinutes').value==='15'&&!$('#idleNote').hidden);
 await shot('engine-dark');
 nav('home');await shot('home-dark');nav('clone');await shot('clone-dark');nav('image');await wait(()=>$('#imPhoto')?.naturalWidth===320);await shot('image-dark');
 if(C.opts.preferenceGPU){
  const b=k=>$('[data-im="'+k+'"]');
  const input=(sel,v)=>{const el=$(sel);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))};
  b('edge512').click();input('#im-steps',3);input('#imSize',108);
  const rect=$('#imMask').getBoundingClientRect();qa.xy=[rect.x+rect.width/2,rect.y+rect.height/2].map(Math.round);
  qa.action='click';await wait(()=>!qa.action);
  input('#imPrompt','把蓝色圆形变为橙色的球体。');b('submit').click();
  const done=n=>{
   const job=S.jobs.find(x=>x.mode==='image');
   if(job?.state==='failed')throw Error(job.error);
   return job?.state==='done'&&$$('[data-version]').length===n+1&&!$('#imAfter').hidden&&$('#imInfo').textContent.includes('底图 V0'+n)
  };
  await wait(()=>done(1),320);await shot('auto-base');
  const first=await api('image',{op:'open'});
  test('first GPU result became the base, mask cleared, engine remains up',first.draft.base===first.versions[0].id&&!first.draft.mask&&!S.loadedModel&&S.engine==='已就绪');
  input('#imPrompt','把圆形变成绿色的球体。');b('again').click();
  await wait(()=>done(2),240);await shot('reroll');
  const next=await api('image',{op:'open'}),[v1,v2]=next.versions;
  test('unlocked reroll uses latest prompt and previous mask with a new seed',v2.settings.prompt.includes('绿色')&&v1.settings.mask===v2.settings.mask&&v1.settings.seed!==v2.settings.seed&&!S.loadedModel);
  b('back').click();await wait(()=>!$('#imMask').hidden&&$('#imPrompt').value.includes('绿色'));
  test('undo adoption restores editable parameters',!$('#imPrompt').readOnly&&!b('submit').disabled);
 }
 nav('settings');tab('general');$('[data-mode=light]').click();await preferences.flush();await sync();tab('engine');
 test('saved across page changes',C.opts.unloadAfterTask&&$('#unloadAfterTask').checked&&$('#idleMinutes').disabled&&C.opts.autosaveSeconds===60&&C.opts.backupCount===20);
 await shot('engine');set('unloadAfterTask',false);await preferences.flush();
 test('turning unload off restores previous timeout',!$('#idleMinutes').disabled&&$('#idleMinutes').value==='15'&&$('#idleNote').hidden);
 await act.undoPref();test('undo restores dependent controls',$('#unloadAfterTask').checked&&$('#idleMinutes').disabled);
 const naming=$('#nameStyle');naming.value='{工程}_{序号}';naming.dispatchEvent(new Event('change',{bubbles:true}));await preferences.flush();
 test('naming template and example',C.opts.naming==='{工程}_{序号}'&&$('#fileExample').textContent.includes('春日来信_001.flac'));
 tab('about');test('version and update controls',!!$('#updateSummary')&&!!$('[data-do=updates]')&&$('#pref-about').innerText.includes(C.version));await shot('about');
 tab('creation');await shot('creation');tab('models');await shot('models');
 await shot('narrow');
 for(const id of ['general','creation','models','engine','about']){
  tab(id);await sleep(270);test('no horizontal overflow at 980 '+id,fits());
  if(id==='engine'||id==='general')await shot('narrow-'+id)
 }
 test('no unhandled errors',!faults.length);
 qa.action='done'
})().catch(e=>{qa.error=e.stack;qa.action='error'});
