(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 function test(name,ok){if(!ok)throw Error(name);qa.events.push('PASS '+name)}
 async function wait(fn,label,seconds=10){
  const end=performance.now()+seconds*1000;
  while(!fn()){
   if(window.faults.length)throw Error(label+' / '+window.faults.join(' / '));
   if(performance.now()>end)throw Error('Timeout '+label+' '+$('#toast').innerText);
   await sleep(70)
  }
 }
 async function capture(name){await sleep(380);$('#toast').style.display='none';qa.action=name;await wait(()=>!qa.action,name)}
 const tap=(cmd,id)=>$('[data-do="'+cmd+'"]'+(id===undefined?'':'[data-v="'+id+'"]')).click();
 const confirm=()=>{const b=$('dialog[open] .actions .primary');if(!b)throw Error('no modal action');b.click()};
 const fits=()=>[$('body'),$('main'),$('.speech-page'),$('dialog[open]')].filter(Boolean).every(x=>x.scrollWidth<=x.clientWidth+2);
 const reference='你好，欢迎使用语音工作室。今天的天气真不错。';
 const add=name=>api('add',{file:qa.file,name,role:'示例音色',text:reference,group:'测试'});
 const a=await add('自然'),b=await add('轻声');
 await preferences.save({unloadAfterTask:true});
 await sync();nav('api');
 await wait(()=>speechCfg&&speechDetail?.stats,'load API');
 test('starts stopped, no startup side effect',!speechDetail.on&&!$('#speechLogin').checked&&!$('#speechAuto').checked);
 const original=navigator.clipboard.writeText;
 let copied='';
 navigator.clipboard.writeText=async text=>{copied=text};
 tap('speechCopy');await wait(()=>copied,'copy action');
 test('copy button passes configured base URL without touching system clipboard',copied==='http://127.0.0.1:'+speechCfg.port+'/v1');
 test('plugin location exposed by shell',(await api('@plugin')).endsWith('astrbot_plugin_qf_voice.zip'));
 tap('speechTab','voices');tap('speechVoice','');
 async function sample(id){
  await wait(()=>$('.voice-picker[open]'),'show sample chooser');
  $('.pick-person').click();
  await wait(()=>$('#pickSamples [data-sid="'+id+'"]'),'sample '+id);
  $('#pickSamples [data-sid="'+id+'"]').click();$('#pickConfirm').click();
  await wait(()=>$('#apiAlias')&&$('dialog').open,'mapping editor')
 }
 await sample(a.id);$('#apiAlias').value='fish';$('#apiVoiceName').value='大肥鱼';
 $('#apiEmotion').value='自然、轻松';$('#apiSeed').value='72';
 $('dialog [data-modal=backup]').click();await sample(b.id);
 test('picker preserves mapping draft',$('#apiAlias').value==='fish'&&$('#apiSeed').value==='72'&&$('#apiEmotion').value==='自然、轻松');
 await capture('mapping');confirm();await wait(()=>speechCfg.voices.fish,'save mapping');
 test('primary, backup and alias persisted',speechCfg.voices.fish.sample===a.id&&speechCfg.voices.fish.backup===b.id);
 tap('speechVoice','fish');await wait(()=>$('#apiSpeed')&&$('dialog').open,'edit saved mapping');
 test('alias stable on edit',$('#apiAlias').readOnly);$('#apiSpeed').value='1.05';confirm();
 await wait(()=>speechCfg.voices.fish.speed===1.05,'edit mapping');
 tap('speechTab','apps');tap('speechPair');
 await wait(()=>$('#botReply')&&$('dialog').open,'pairing');
 $('#botReply').value='random';$('#botReply').dispatchEvent(new Event('change'));$('#botProbability').value='35';
 $('#botAdmins').value='12345,67890';await capture('pairing');confirm();
 const bot=()=>Object.values(speechCfg.apps).find(a=>a.bot);
 await wait(()=>bot(),'pair completed');
 test('pairing reply policy, admin list and grant',bot().probability===35&&bot().admins==='12345,67890'&&bot().voices.join()==='fish'&&!bot().paired&&!bot().hash);
 tap('speechEditApp','');await wait(()=>$('#speechAppName')&&$('dialog').open,'app dialog');
 $('#speechAppName').value='桌宠';$('#speechAppRpm').value='10';confirm();
 await wait(()=>$('#speechKey')&&$('dialog').open,'key visible once');
 tap('speechCopyKey');await wait(()=>copied.startsWith('sk-qf-'),'copy key');
 $('dialog .actions button').click();await wait(()=>!$('#speechKey'),'key DOM removed');
 const appId=Object.keys(speechCfg.apps).find(k=>!speechCfg.apps[k].bot);
 test('ordinary key hidden after creation',!!appId&&!document.body.innerHTML.includes(copied));
 navigator.clipboard.writeText=original;copied='';
 tap('speechEditApp',appId);$('#speechAppLimit').value='127';confirm();
 await wait(()=>speechCfg.apps[appId].limit===127,'app change');
 test('existing app edited without displaying a new key',!$('dialog').open);
 tap('speechAppToggle',appId);await wait(()=>!speechCfg.apps[appId].enabled,'app disabled');
 await capture('apps');
 tap('speechTab','overview');$('#speechIdle').value='30';tap('speechSave');
 await wait(()=>speechCfg.idle===30,'save options');
 tap('speechToggle');await wait(()=>speechDetail.on&&$('#speechStatus').innerText.includes('运行中'),'start');
 test('live state and port lock after starting',$('#speechPort').disabled&&$('[data-do=speechToggle]').innerText.includes('停止服务'));
 const close=closeApp();
 await wait(()=>$('dialog[open]')?.innerText.includes('本机 API 正在运行'),'close while API idle');
 $('dialog .actions [data-modal=""]').click();await close;
 test('cancel closing leaves idle service available',speechDetail.on&&!$('dialog').open);
 await capture('overview');await capture('narrow');
 for(const tab of Object.keys(apiTabs)){
  act.speechTab(tab);await sleep(120);test('no horizontal overflow at 980px: '+tab,fits())
 }
 await capture('wide');act.speechTab('overview');
 const play=act.play;act.play=async path=>{await play(path);$('#playing audio').muted=true};
 $('#speechText').value='这是一条接口测试语音。';tap('speechTest');
 await wait(()=>speechPreview,'non-blocking submission');
 tap('speechTab','records');await wait(()=>$('#speechRecords [data-do=speechCancel]'),'live task');
 test('status updates while engine is loading',!!speechDetail.live.length&&!$('#speechRecords').innerText.includes('这是一条'));
 await wait(()=>$('#playing audio')?.duration>0,'real synthesis',230);
 test('desktop preview and statistics',speechDetail.stats[0]===1&&speechDetail.stats[1]>.3&&$('#playing audio').duration>.3);
 const after=await api('status');
 test('API releases the model while keeping the local engine ready',after.engine==='已就绪'&&!after.loadedModel&&!after.releaseError);
 test('no chat text in call history',!$('#speechRecords').innerText.includes('这是一条')&&!!$('#speechRecords [data-do=play]'));
 await capture('records');act.stopAudio();tap('speechClear');confirm();
 await wait(()=>!speechDetail.recent.length,'clear cache');
 tap('speechToggle');await wait(()=>!speechDetail.on,'stop');
 test('stops service, port unlocked and usage cleared',!$('#speechPort').disabled&&!speechDetail.stats[0]);
 nav('home');nav('api');await wait(()=>speechCfg&&!$('.speech-page').inert,'reopen service');
 test('reopen refreshes API configuration and state',!!speechCfg.voices.fish&&!speechDetail.on);
 test('no script errors',!window.faults.length);qa.action='done'
})().catch(e=>{qa.error=e.message+' '+e.stack;qa.action='error'})
