// Network responses are isolated fixtures. Storage, playback and the desktop UI are real.
(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const test=(name,ok)=>{if(!ok)throw Error(name);qa.events.push('PASS '+name)};
 const wait=async(fn,label)=>{
  const deadline=performance.now()+55000;
  while(!fn()){
   if(faults.length||$('.market .signed-out')||performance.now()>deadline)throw Error(label+' '+faults.join(' / ')+' '+$('#toast').innerText+' '+$('main').innerText.slice(0,380));
   await sleep(80)
  }
 };
 const snap=async name=>{await sleep(450);$('#toast').style.display='none';qa.action=name;await wait(()=>!qa.action,name)};
 const btn=(id,value)=>'[data-do="'+id+'"]'+(value==null?'':'[data-v="'+value+'"]');
 const click=async s=>{await wait(()=>$(s)&&!$(s).disabled,s);$(s).click()};
 const tab=k=>click(btn('marketTab',k));
 const modal=k=>click('dialog[open] [data-modal="'+k+'"]');
 const type=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('input',{bubbles:true}))};
 const row=name=>$$('.marketRow').find(r=>r.querySelector('strong').textContent===name);
 const fits=()=>$('.market').scrollWidth<=$('.market').clientWidth+1&&$('aside').scrollWidth<=$('aside').clientWidth+1;
 const chosen=name=>$('#marketInfo h2')?.textContent===name;
 const play=async()=>{
  await click(btn('marketPlay'));await wait(()=>$('#playing audio')?.currentTime>0&&$('#marketWave i'),'cloud playback');
  test('player shows role instead of file id',$('#playing strong').textContent.startsWith($('#marketInfo h2').textContent+' · '));await click(btn('stopAudio'))
 };
 test('clean test library',!C.lib.samples.length);
 nav('community');await wait(()=>row('林汐'),'anonymous discovery');
 test('no login or account switch',!$(btn('marketAccount'))&&!$('main').innerText.includes('登录')&&!$('main').innerText.includes('注册'));
 test('public contribution without moderator controls',!!$(btn('marketPost'))&&!$(btn('marketTab','review'))&&!!$(btn('marketTab','posts')));
 await tab('local');await wait(()=>row('本机角色')&&$('#marketInfo img')?.naturalWidth&&$('.marketRow img')?.naturalWidth,'game portraits');
 test('local catalog and portraits',$('#marketInfo').innerText.includes('仅本机')&&!!$(btn('marketDownload','all')));
 const kind=$('#marketKind');kind.value='story';kind.dispatchEvent(new Event('change'));
 test('story filter hides regular collection',!row('本机角色'));kind.value='roster';kind.dispatchEvent(new Event('change'));
 test('roster filter restores local collection',!!row('本机角色'));await play();await tab('discover');await wait(()=>row('林汐'),'return from local material');
 test('five game filters and no demo player',$$('.market-games button').length===7&&!$(btn('marketAB')));
 await click(btn('marketGame','鸣潮'));test('game filters isolate packs',!!row('林汐')&&!row('同名测试'));
 await click(btn('marketGame',''));type('#marketFind','疑惑');test('emotion search',$$('.marketRow').length===2);
 type('#marketFind','原神');test('game name search',!!row('同名测试')&&!row('林汐'));
 type('#marketFind','lx');test('search by pinyin',row('林汐')&&$$('.marketRow').length===1);type('#marketFind','');
 row('林汐').click();await play();await snap('community');
 test('verified FLAC played with waveform',fits()&&!!$('#marketWave i'));
 await snap('narrow');test('narrow layout',fits()&&$('.marketfoot').getBoundingClientRect().bottom<$('footer').getBoundingClientRect().top+1);await snap('compact-community');await snap('wide');
 await click(btn('marketDownload','one'));await modal('ok');await wait(()=>$(btn('use'))&&C.lib.samples.length===1,'single download');
 await click(btn('marketDownload','all'));await modal('ok');await wait(()=>C.lib.samples.length===3&&!$(btn('marketDownload','all')),'bundle');
 test('single then bundle imports three unique samples into game group',C.lib.samples.every(s=>s.community_sample&&s.text)&&C.lib.roles.length===1&&C.lib.roles[0].group==='鸣潮'&&C.lib.roles[0].community_game==='鸣潮');
 await tab('library');await wait(()=>chosen('林汐')&&$(btn('use')),'installed');await snap('downloaded');
 await click(btn('use'));await wait(()=>page==='clone'&&doc.voice&&$('#refWave i'),'clone');
 test('selected voice is a real Studio sample',C.lib.samples.some(s=>s.id===doc.voice));await snap('clone');
 nav('community');await wait(()=>row('林汐'),'return to community');
 const name='海边来信';
 const file=qa.file;
 const clip=await api('add',{file,role:name,name:'海边旁白',group:'原神',text:'傍晚的海边，风慢了下来。'});
 await sync();await click(btn('marketPost'));await wait(()=>$('#pubConsent')&&$('dialog').open,'publish');
 test('downloaded voices excluded and no default uploads',$$('#pubRole option').length===1&&$$('[data-clip]').length===1&&$('[data-clip]').dataset.clip===clip.id&&!$('[data-clip]').checked);
 test('game defaults to local group',$('#pubGame').value==='原神'&&$('#pubGame').options.length===6);
 $('[data-clip]').click();
 test('explicit consent required',$('[data-modal="post"]').disabled);
 $('#pubConsent').click();await snap('submit');
 test('explicit public permission and anonymous signature',!$('[data-modal="post"]').disabled&&$('dialog').innerText.includes('任何人'));
 await modal(''); await tab('posts');await wait(()=>row('撤回测试'),'withdrawn post');
 row('待审测试').click();test('pending cannot be deleted',!$(btn('marketForget'))&&!!$(btn('marketRemove')));
 row('撤回测试').click();await snap('withdrawn');await click(btn('marketForget'));
 test('single record confirmation names the item',$('dialog').innerText.includes('撤回测试')&&!$(btn('marketPlay')));
 await modal('');test('cancel keeps both posts',$$('.marketRow').length===2);
 await click(btn('marketForget'));await modal('ok');await wait(()=>!row('撤回测试')&&row('待审测试'),'remove only withdrawn');
 test('single deletion keeps pending post and local samples',$$('.marketRow').length===1&&C.lib.samples.length===4);
 await tab('library');await wait(()=>row('林汐'),'local downloads');await play();
 test('downloaded samples remain playable',!!$(btn('use'))&&!window.faults.length);
 nav('voices');
 const downloaded=C.lib.roles.find(r=>r.community_id);
 await click(btn('role',downloaded.id));
 const sampleId=roleSamples(downloaded)[0].id;
 type('#tx'+sampleId,'暂存的样本文本');
 await snap('role-actions');
 await click(btn('removeRole',downloaded.id));await snap('remove-role');
 test('confirm exact role and sample count',$('dialog').innerText.includes('林汐')&&$('dialog').innerText.includes('3 个样本'));
 await modal('');test('cancel keeps role and draft',roleSamples(downloaded).length===3&&voiceDrafts.has(sampleId));
 await click(btn('removeRole',downloaded.id));await modal('remove');
 await wait(()=>!$(btn('role',downloaded.id)),'deleted community role');
 test('remaining role selected, unrelated sample intact',selectedRole()?.id===clip.role&&C.lib.samples.length===1&&C.lib.samples[0].id===clip.id&&!voiceDrafts.has(sampleId));
 await click(btn('removeSample',clip.id));await modal('ok');await wait(()=>!C.lib.samples.length,'empty role');
 await click(btn('removeRole',clip.role));
 test('empty role can be removed',$('dialog').innerText.includes('空角色'));
 await modal('remove');await wait(()=>!C.lib.roles.length,'empty library');
 const current=(await api('config')).lib;
 test('library empty after refresh',!current.roles.length&&!current.samples.length&&!$('.person')&&!$(btn('removeRole')));
 nav('community');await wait(()=>$('#marketRows')&&!$('.marketRow'),'empty downloads');
 await tab('discover');await wait(()=>row('林汐'),'public original retained');
 row('林汐').click();
 test('local deletion allows a fresh download',!!$(btn('marketDownload','all'))&&!$(btn('use'))&&!window.faults.length);
 qa.action='done'
})().catch(error=>{qa.error=error.stack;qa.action='error'})
