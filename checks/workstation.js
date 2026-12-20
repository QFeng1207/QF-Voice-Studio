(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const test=(name,ok)=>{if(!ok)throw Error(name);qa.events.push('PASS '+name)};
 const input=(el,value,type='input')=>{el.value=value;el.dispatchEvent(new Event(type,{bubbles:true}))};
 async function wait(fn,name,seconds=10){
  const until=performance.now()+seconds*1000;
  while(!fn()){
   if(faults.length||performance.now()>until)throw Error(name+' '+faults.join(' / ')+' '+$('#toast').innerText);
   await sleep(80)
  }
 }
 async function snapshot(name){
  await sleep(410);$('#toast').style.display='none';qa.action=name;await wait(()=>!qa.action,name)
 }
 function fits(){
  return ['header','main','#dock','footer','.transport','.editor','.script-panel','.controls'].every(id=>{
   const el=$(id);
   return el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1
  })
 }
 const sample=await api('add',{file:qa.file,role:'林汐',name:'轻声旁白',group:'旁白',text:'你好，欢迎使用语音工作室。今天的天气真不错。'});
 await sync();nav('clone');
 test('default player on, no misleading audio before generation',!$('#dock').hidden&&$('#transportPlay').disabled&&!$('#preview'));
 test('project name is editable in integrated title bar',getComputedStyle($('#pname')).webkitAppRegion==='no-drag');
 await wait(()=>S.meter.ramTotal>0&&$('footer').innerText.includes(S.meter.ram+'%'),'physical memory');
 test('real CPU, RAM, GPU and VRAM with memory capacity',$$('footer .meter').length===4&&$('footer').innerText.includes(S.meter.ram+'%')&&$$('footer .meter')[1].title.includes((S.meter.ramTotal/2**30).toFixed(1)+' GB'));
 input($('#pname'),'海边来信');setVoice(sample.id,sample);draw();
 await wait(()=>$('#refWave i'),'reference waveform');
 test('reference metadata, waveform and audition',!!$('#refPlayer')&&$('.voice-face').title==='旁白 - 林汐 - 轻声旁白');
 input($('#pace'),'1.25');test('slider updates generation speed',doc.speed===1.25&&$('[data-param=speed]').value==='1.25');
 input($('[data-param=speed]'),'1.1','change');test('precise speed sync',+$('#pace').value===1.1&&doc.speed===1.1);
 $('[data-do=resetSpeed]').click();test('reset speed',doc.speed===1&&+$('#pace').value===1);
 for(const f of ['mp3','flac','wav']){
  $('.formats [value='+f+']').click();test('format '+f,doc.format===f&&$('.formats input:checked').value===f)
 }
 input($('#script'),'海边');$('#script').setSelectionRange(1,1);
 $('[data-do=insertCue][data-v=pause]').click();test('insert pause at caret',doc.text==='海……边');
 $('[data-do=insertCue][data-v=""]').click();await wait(()=>$('dialog').open,'cue dialog');
 $('dialog button[data-modal="[笑]"]').click();await wait(()=>doc.text==='海……[笑]边','speech cue');
 test('speech cue in text and counter',$('#count').innerText===doc.text.length+' 字');
 input($('#script'),'傍晚的海边，风慢了下来。\n远处的灯塔亮了，浪花轻轻漫过脚背。\n我想，把这一刻的声音寄给你。');
 $('.moods [data-v=开心]').click();test('mood sets generation instruction',doc.instruction===moods.开心);
 input($('#instruction'),'自然一些，强调最后一句。');
 test('custom mood preserves typed text',$('.moods [aria-pressed=true]').dataset.v==='自定义'&&doc.instruction===$('#instruction').value);
 $('.moods [data-v=温柔]').click();
 test('window fits before generation',fits());
 await snapshot('editor');
 $('[data-do=submit][data-v=now]').click();
 await wait(()=>doc.result||S.jobs.some(j=>j.state==='failed'),'real INT8 generation',260);
 test('real synthesis yields output '+(S.jobs[0]?.error||''),!!doc.result&&doc.instruction===moods.温柔);
 await wait(()=>$('#preview')?.duration>0&&$('#peaks i'),'real output and waveform');
 const audio=$('#preview');audio.muted=true;
 test('duration '+audio.duration+'s, actual waveform',audio.duration>1&&$$('#peaks i').length===120);
 $('#transportPlay').click();await wait(()=>audio.currentTime>.28,'play');$('#transportPlay').click();
 test('play and pause, time and waveform',audio.paused&&$('#peaks i.heard')&&$('#elapsed').textContent.endsWith(audioTime(audio.duration)));
 input($('#seek'),audio.duration*.38);await sleep(280);
 test('seek to 38%',Math.abs(audio.currentTime/audio.duration-.38)<.02);
 $('#loop').click();input($('#playRate'),'1.5','change');
 test('loop and playback rate are independent from synthesis speed',audio.loop&&audio.playbackRate===1.5&&doc.speed===1);
 input($('#volume'),'.42');test('volume set',audio.volume===.42&&!audio.muted);
 $('#mute').click();test('mute',audio.muted);$('#mute').click();test('unmute restores volume',!audio.muted&&audio.volume===.42);
 $('#loop').click();input($('#playRate'),'1','change');input($('#volume'),'.75');
 await act.save();test('save retains transport and position',audio===$('#preview')&&audio.currentTime>0);
 const project=path;
 await snapshot('result');
 test('full editor and dock without overflow',fits()&&$('.generate').getBoundingClientRect().bottom<$('#dock').getBoundingClientRect().top);
 await snapshot('narrow');await snapshot('narrow-result');
 test('980px editor, player, memory and window controls fit',fits()&&$('#close').getBoundingClientRect().right<=innerWidth&&$('footer').innerText.includes('内存'));
 await snapshot('wide');
 nav('settings');test('player setting independent from metrics',$('#bottomPlayer').checked&&$('#metrics').checked&&$('#dock').hidden);
 await snapshot('settings');
 $('#bottomPlayer').click();await act.prefs();await sync();
 test('disabled preference persisted by local backend',C.opts.bottomPlayer===false&&C.opts.metrics===true);
 qa.action='checkSettings';await wait(()=>!qa.action,'saved settings file');
 await act.open(project);
 await wait(()=>$('.inline-result #preview')?.duration>0&&$('#peaks i'),'inline preview');
 test('reopened project uses inline preview with export, tools and no pinned bar',$('#dock').hidden&&$('.inline-result audio').controls&&$('.inline-result [data-do=export]')&&$('.inline-result [data-do=tools]')&&$$('#preview').length===1);
 const inline=$('#preview');inline.muted=true;await inline.play();await wait(()=>inline.currentTime>.2,'inline playback');inline.pause();
 test('inline audio plays while disabled',inline.currentTime>0);
 const manual=act.play(qa.file);await wait(()=>$('#temporaryAudio'),'audio dialog');$('#temporaryAudio').muted=true;await manual;await wait(()=>$('#temporaryAudio')?.duration>0,'temporary sample');
 test('manual audition respects hidden player',!!$('dialog[open] #temporaryAudio')&&$('#playing').hidden);finish('');

 await snapshot('inline');
 nav('settings');test('disabled state reflected on settings page',!$('#bottomPlayer').checked);
 $('#bottomPlayer').click();$('#metrics').click();await act.prefs();await sync();nav('clone');
 await wait(()=>$('#dock #preview')?.duration>0,'re-enable');
 test('re-enable player independently of hidden metrics',C.opts.bottomPlayer===true&&$('footer').hidden&&!$('#dock').hidden&&!$('.inline-result'));
 nav('settings');$('#metrics').click();await act.prefs();
 for(const mode of ['design','multi','srt']){
  nav(mode);test(mode+' has own player, no stale output',!$('#dock').hidden&&!$('#preview')&&$('#transportPlay').disabled);
  if(mode==='srt'){
   doc.result=qa.file;draw();await wait(()=>$('#preview')?.duration>0&&$('#peaks i'),'subtitle player');
   $('[data-do=zoom]').click();test('SRT timeline zoom',$('.wave-scroll').scrollWidth>$('.wave-scroll').clientWidth);
   $('[data-do=zoom]').click();test('SRT zoom reset',$('.wave-scroll').scrollWidth===$('.wave-scroll').clientWidth)
  }
 }
 nav('queue');test('other pages have no pinned player',$('#dock').hidden&&!$('#preview'));
 test('no script errors',!faults.length);
 qa.action='done'
})().catch(error=>{qa.error=error.stack;qa.action='error'});
