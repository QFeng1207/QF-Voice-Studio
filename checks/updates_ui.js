(async()=>{
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const test=(label,ok)=>{if(!ok)throw Error(label);qa.events.push('PASS '+label)};
 async function shot(name){
  await sleep(480);$('#toast').style.display='none';qa.action=name;
  while(qa.action===name)await sleep(80)
 }
 nav('home');
 test('branded title, sidebar and home',document.title==='QF STUDIO'&&$('#brand strong').textContent==='QF STUDIO'&&$('.hero h2 b').textContent==='QF STUDIO');
 nav('settings');act.prefPage('about');
 test('official desktop name and version',$('#pref-about h2').textContent==='QF STUDIO'&&C.version==='v3.0');
 const open=$('[data-do=updates]');
 open.scrollIntoView({block:'center'});
 test('About shows version and author without a build label',$('main').innerText.includes('版本 '+C.version+' · by QFeng1207')&&!$('main').innerText.includes('本地开发版'));
 await shot('about');
 const dialog=act.updates();
 for(let i=0;i<80&&!$('#updateMode');i++)await sleep(50);
 test('New profiles use public downloads without requesting credentials',$('#updateMode').value==='download'&&!$('#githubAuth').checked);
 test('No repository entry or token input required',!$('#repo')&&!$('dialog input[type=password]'));
 test('Release URL points to the pinned project',$('dialog a').href==='https://github.com/'+C.repo+'/releases');
 await shot('updates');
 $('#updateMode').value='manual';await act.saveUpdate();
 test('Manual preference persisted',(await api('config')).opts.updates==='manual');
 finish('');await dialog;
 const runtime=act.runtime();
 test('Runtime can download verified parts or use a local zip',!!$('[data-modal=github]')&&!!$('[data-modal=local]')&&!!$('#rtUrl'));
 await shot('runtime');
 finish('');await runtime;
 test('No JS errors',!faults.length);
 qa.action='done'
})().catch(error=>{qa.error=error.stack;qa.action='error'});
