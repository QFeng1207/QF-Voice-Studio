"use strict";
const audioTime=seconds=>{
 const s=Number.isFinite(seconds)?Math.floor(seconds):0;
 return [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')
};
function waveTrack(){
 return `<div class="wave-scroll"><div class="wave-track"><div id="peaks" aria-hidden="true"></div>
 <input type="range" id="seek" aria-label="播放位置" min="0" value="0" step="0.01" disabled></div></div>`
}
function resultActions(){
 return `<div class="row result-actions">
 ${page==='srt'?btn('zoom','缩放时间轴','search','link small'):''}
 ${btn('tools','音频处理','tool','link small',doc.result)}
 ${btn('addVoice','存为音色','voices','link small',doc.result)}
 ${btn('export','导出音频','down','tiny')}</div>`
}
function inlineResult(){
 return `<div class="inline-result stack"><div class="spread wrap"><h3>输出结果</h3>${btn('reveal','打开位置','folder','link small',doc.result)}</div>
 ${waveTrack()}<audio controls id="preview"></audio>${resultActions()}</div>`
}
function bottomPlayer(){
 const file=doc.result;
 return `<div class="transport glass ${file?'':'waiting'}">
 <button id="transportPlay" class="primary" aria-label="播放" title="播放" disabled>${ico('play')}</button>
 <div class="track-title">${file?`<button class="link ell" data-do="reveal" data-v="${esc(file)}" title="打开位置 · ${esc(last(file))}">${esc(last(file))}</button>`:'<b>等待生成</b>'}
 <small id="elapsed">00:00 / 00:00</small></div>
 ${file?waveTrack():'<div class="wave-empty grow">生成后可在这里试听</div>'}
 <button id="loop" class="link" aria-pressed="false" title="循环播放" aria-label="循环播放">${ico('loop')}</button>
 <select id="playRate" aria-label="播放倍速" title="播放倍速">${[.5,.75,1,1.25,1.5,2].map(v=>`<option value="${v}" ${v===1?'selected':''}>${v}×</option>`).join('')}</select>
 <div class="row volume"><button id="mute" class="link" aria-label="静音" aria-pressed="false" title="静音">${ico('volume')}</button>
 <input type="range" min="0" max="1" step=".01" value="1" id="volume" aria-label="播放音量" title="播放音量"></div>
 ${file?resultActions()+'<audio id="preview" hidden></audio>':''}</div>`
}
function renderPlayer(){
 const dock=$('#dock'),pinned=isEditor()&&C.opts.bottomPlayer!==false;
 const file=isEditor()?doc.result:'';
 if(pinned&&dock.dataset.file!==(file||'')&&!$('#playing').hidden)act.stopAudio();
 if(pinned&&!dock.hidden&&dock.dataset.file===(file||'')&&dock.dataset.page===page)return;
 dock.querySelector('audio')?.pause();
 dock.hidden=!pinned;
 dock.innerHTML=pinned?bottomPlayer():'';
 if(pinned){
  dock.dataset.file=file||'';dock.dataset.page=page;
  if(!file){dock.querySelectorAll('select,button,input').forEach(el=>el.disabled=true);return}
 }
 if(file)loadResult(file,$('#preview'),$('#peaks'),pinned)
}
async function loadResult(file,audio,wave,pinned){
 const seek=$('#seek'),track=seek.parentNode;
 const play=$('#transportPlay'),elapsed=$('#elapsed');
 const start=()=>audio.play().catch(e=>{if(audio.isConnected&&e.name!=='AbortError')toast('音频无法播放，请检查输出文件')});
 let heard=0,frameId=0;
 function progress(){
  if(!audio.isConnected||!Number.isFinite(audio.duration)||!audio.duration)return;
  const t=audio.currentTime,ratio=t/audio.duration,n=Math.round(ratio*wave.childElementCount);
  seek.value=t;
  const text=audioTime(t)+' / '+audioTime(audio.duration);
  if(seek.getAttribute('aria-valuetext')!==text){
   seek.setAttribute('aria-valuetext',text);
   if(elapsed)elapsed.textContent=text
  }
  track.style.setProperty('--played',(ratio*100)+'%');
  while(heard<n)wave.children[heard++].classList.add('heard');
  while(heard>n)wave.children[--heard].classList.remove('heard')
 }
 function follow(){
  progress();
  if(audio.isConnected&&!audio.paused)frameId=requestAnimationFrame(follow)
 }
 function playback(){
  cancelAnimationFrame(frameId);
  if(play){
   play.innerHTML=ico(audio.paused?'play':'pause');
   play.title=audio.paused?'播放':'暂停';play.setAttribute('aria-label',play.title)
  }
  follow()
 }
 audio.onplay=audio.onpause=playback;
 audio.onseeked=progress;
 audio.onloadedmetadata=()=>{
  if(!Number.isFinite(audio.duration)||!audio.duration)return;
  seek.max=audio.duration;seek.disabled=false;
  if(play)play.disabled=false;
  progress()
 };
 seek.oninput=()=>{audio.currentTime=Number(seek.value);progress()};
 seek.onchange=()=>{if(audio.paused)start()};
 if(pinned){
  const loop=$('#loop'),volume=$('#volume'),mute=$('#mute');
  play.onclick=()=>audio.paused?start():audio.pause();
  loop.onclick=()=>{audio.loop=!audio.loop;loop.setAttribute('aria-pressed',String(audio.loop))};
  $('#playRate').onchange=e=>audio.playbackRate=Number(e.target.value);
  volume.oninput=()=>{audio.volume=Number(volume.value);audio.muted=false};
  mute.onclick=()=>{
   if(!audio.volume){audio.volume=1;audio.muted=false}else audio.muted=!audio.muted
  };
  audio.onvolumechange=()=>{
   const silent=audio.muted||!audio.volume;
   mute.innerHTML=ico(silent?'muted':'volume');
   mute.setAttribute('aria-pressed',String(silent));
   mute.title=silent?'取消静音':'静音';mute.setAttribute('aria-label',mute.title);
   volume.value=audio.muted?0:audio.volume
  }
 }
 function unavailable(){
  if(!audio.isConnected)return;
  audio.onplay=audio.onpause=audio.onseeked=null;cancelAnimationFrame(frameId);
  audio.pause();seek.hidden=true;
  wave.textContent='音频不可用，请检查输出文件';
  if(play)play.disabled=true
 }
 audio.onerror=unavailable;
 try{
  const url=await api('@media',{path:file});
  if(!audio.isConnected)return;
  audio.src=url;
  const info=await api('inspect',{file});
  if(!wave.isConnected||audio.error)return;
  const peaks=info.peaks,bars=[];
  for(let i=0;i<peaks.length;i+=2)bars.push(Math.max(peaks[i],peaks[i+1]??0));
  showPeaks(wave,bars);progress()
 }catch{unavailable()}
}
act.zoom=()=>{
 const track=$('.wave-track');
 if(track)track.classList.toggle('zoomed')
};
