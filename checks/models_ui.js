(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const test=(label,ok)=>{if(!ok)throw Error(label);qa.events.push('PASS '+label)};
 async function wait(fn,seconds=6){
  for(let n=0;n<seconds*20;n++){if(fn())return;await sleep(50)}
  throw Error('timeout '+fn+' '+faults.join(' '))
 }
 async function shot(name){
  await sleep(370);$('#toast').style.display='none';qa.action=name;await wait(()=>!qa.action)
 }
 function fits(){
  return $$('#modelManager,.model-row,.model-footer,.model-group,.model-row label').every(el=>el.scrollWidth<=el.clientWidth+1)
 }
 const installed=C.paths.models,old=fresh('clone');
 const choose=k=>$('[name=defaultModel][value='+k+']').click();
 async function use(models){
  C=await api('settings',{opts:{models}});await sync();nav('settings');act.prefPage('models')
 }
 test('isolated profile',C.paths.cache.includes('qa-'));
 await use(C.opts.root+'\\models');
 const button=$('[data-do=download][data-v=repair]');
 test('no automatic download on first use',button.disabled&&$('#m_int8')&&!$('#m_int8').checked&&$('#asrOpt').disabled);
 $('#m_bf16').click();
 test('BF16 only plus shared component',$('#modelSummary').textContent.includes(sizes(S.models.bf16.need+S.models.shared.need))&&!$('#m_asr').checked);
 $('#m_int8').click();
 const total=sizes(S.models.int8.need+S.models.bf16.need+S.models.shared.need);
 choose('bf16');await wait(()=>C.opts.defaults?.model==='bf16');
 await tick();
 test('both selected, shared counted once across refresh',$('#m_int8').checked&&$('#m_bf16').checked&&$('#modelSummary').textContent.includes(total)&&$$('[name=defaultModel]:checked').length===1&&fresh('multi').model==='bf16');
 test('normal layout fits',fits());await shot('downloads');
 button.click();await wait(()=>$('dialog').open);
 test('confirmation reflects manual choices only',$('dialog').innerText.includes(total)&&!$('dialog').innerText.includes('Qwen3-ASR'));
 finish('');await tick();test('cancel does not start a task',S.transfer.state==='idle');
 $('#m_int8').click();$('#m_bf16').click();$('#m_asr').click();
 test('ASR alone has no shared dependency',$('#modelSummary').textContent.includes(sizes(S.models.asr.need))&&!$('#asrOpt').checked);
 $('[data-do=modelTab][data-v=image]').click();
 await wait(()=>$$('#imageModels .model-row').length===3);
 test('three external image files, no download actions',!$('#imageModels [data-do=download]')&&fits());
 await shot('image-models');
 $('[data-do=modelTab][data-v=voice]').click();
 test('choices retained when returning to voice',$('#m_asr').checked&&$('[name=defaultModel][value=bf16]').checked);
 await shot('narrow');test('narrow layout fits',fits());await shot('compact');
 await use(installed);
 test('installed labels and hash check available',$$('.model-ok:not([hidden])').length===4&&$('[data-do=download][data-v=repair]').hidden&&!$('[data-do=download][data-v=check]').hidden);
 test('save applies to new projects only',old.model==='int8'&&fresh('design').model==='bf16'&&modelName()==='BF16');
 speechCfg={voices:{sample:{name:'测试',model:'int8',mode:'advanced',speed:1}}};
 test('API mappings retain their own model label',speechVoices().includes('INT8 Hybrid'));
 speechCfg=null;
 $('#asrOpt').click();await wait(()=>C.opts.autoASR);
 await preferences.flush();await sync();
 test('automatic transcription saved independently',C.opts.autoASR&&C.opts.defaults.model==='bf16');
 await shot('wide');await shot('installed');
 act.modelTab('image');await wait(()=>$('#imageModels .model-row'));
 if($('#imageModels [data-do=checkImage]')&&S.runtime){
  await act.checkImage('',$('#imageModels [data-do=checkImage]'));
  await sync();test('embedded engine recognizes all three external models',S.engine==='已就绪');
 }
 act.modelTab('voice');
 await act.download('check');
 await wait(()=>S.transfer.state==='done'||S.transfer.state==='failed',180);
 test('read-only full SHA-256 check of installed files',S.transfer.msg.includes('已通过 SHA-256 校验'));
 S.models.bf16.ok=false;S.models.bf16.need=S.models.bf16.size;modelManager.refresh();
 test('unavailable preference falls back without overwriting',fresh('clone').model==='int8'&&C.opts.defaults.model==='bf16'&&!$('#m_bf16').checked);
 $('#m_bf16').click();
 test('existing codec not counted',$('#modelSummary').textContent.includes(sizes(S.models.bf16.size)));
 S.transfer={state:'paused',busy:false,job:{groups:['bf16'],repair:true},msg:'暂停',percent:31};
 modelManager.refresh();test('resume action only for paused transfer',!$('[data-do=resumeModels]').hidden&&$('[data-do=pauseDownload]').hidden);
 await sync();modelManager.refresh();test('new default restored after install',fresh('srt').model==='bf16'&&!faults.length);
 qa.action='done'
})().catch(e=>{qa.error=e.message+' '+e.stack;qa.action='error'});
