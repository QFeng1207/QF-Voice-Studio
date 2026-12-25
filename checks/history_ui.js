(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const test=(label,ok)=>{if(!ok)throw Error(label);qa.events.push('PASS '+label)};
 async function wait(fn){
  for(let i=0;i<140;i++){if(fn())return;await sleep(60)}
  throw Error('timeout '+fn+' '+faults.join(' '))
 }
 async function shot(name){
  await sleep(420);$('#toast').style.display='none';qa.action=name;await wait(()=>!qa.action)
 }
 const tab=k=>$(`#historyKinds [data-v="${k}"]`);
 const rows=()=>$$('#history [data-job]');
 const count=k=>Number(tab(k).querySelector('span').textContent);
 const fits=()=>['main','.history-head','#historyKinds','#historyTools'].every(k=>$(k).scrollWidth<=$(k).clientWidth+1);
 const clear=async scope=>{
  $(`#historyTools [data-v="${scope}"]`).click();await wait(()=>$('dialog').open)
 };
 test('isolated history database',C.paths.database.includes('qa-')&&S.historyCount===264);
 nav('queue');
 test('global counts and first page',count('all')===264&&count('image')===4&&count('audio')===260&&rows().length===250);
 const live=$('#running [data-job="265"]');
 $('#history input').click();tab('image').click();await wait(()=>rows().length===4);
 test('images beyond the first 250 global rows',rows().map(r=>r.dataset.job).join()==='4,3,2,1'&&!$('#history [data-do=play]')&&!!$('#history [data-v="removeOutput:4"]'));
 test('selection cleared, active rows unchanged',!selectedHistory().length&&live.isConnected&&$$('#running [data-job]').length===2&&fits());
 await shot('images');
 $('#historyAll').click();test('select only images',selectedHistory().length===4);
 tab('audio').click();await wait(()=>rows().length===250);
 test('audio only including ASR',!selectedHistory().length&&!!$('#history [data-do=play]')&&!!$('#history [data-v^="text:"]')&&rows().every(r=>+r.dataset.job>4));
 $('#history input').click();$('[data-do=moreHistory]').click();await wait(()=>rows().length===260);
 test('category paging retains current checks',selectedHistory().length===1&&$('#historyAll').indeterminate&&$('[data-do=moreHistory]').hidden);
 await shot('narrow');test('narrow window controls fit',fits());await shot('audio-narrow');
 await clear('all');test('confirmation scoped to audio',$('dialog').innerText.includes('260 条音频历史记录'));
 finish('');tab('image').click();await wait(()=>rows().length===4);await shot('wide');
 $('#history input').click();await clear('selected');finish('ok');await wait(()=>count('image')===3);
 test('selected image only',count('audio')===260&&rows().length===3&&!selectedHistory().length);
 await clear('all');test('confirmation scoped to images',$('dialog').innerText.includes('3 条图片历史记录'));
 finish('ok');await wait(()=>count('image')===0);
 test('empty image group preserves audio and paused tasks',count('audio')===260&&count('all')===260&&$('#historyTools').hidden&&$('#history').innerText.includes('暂无图片')&&live.isConnected);
 tab('all').click();test('all resets to first page',rows().length===250&&!$('[data-do=moreHistory]').hidden);
 tab('audio').click();await clear('all');finish('ok');await wait(()=>!count('all'));
 test('clear whole category includes unloaded rows without touching unfinished jobs',!rows().length&&S.jobs.length===2&&live.isConnected&&!faults.length);
 qa.action='done'
})().catch(e=>{qa.error=e.message+' '+e.stack;qa.action='error'});
