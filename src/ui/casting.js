"use strict";
const multiVoice=()=>['multi','srt'].includes(doc.mode);
const singleVoice=()=>doc.mode==='srt'&&doc.routing==='single';
const speaker=r=>r.inherited?'':(r.role||'').trim();
function defaultFor(name){
 if(!name)return doc.voice||'';
 if(Object.hasOwn(doc.cast||{},name))return doc.cast[name];
 if(doc.routing==='manual')return '';
 const full=C.lib.roles.find(r=>r.name===name);
 const matches=full?[full]:C.lib.roles.filter(r=>shortName(r)===name);
 return matches.length===1?matches[0].default||'':''
}
function inheritVoice(row){
 const name=speaker(row);
 row.voice=defaultFor(name);delete row.assigned;delete row.sample;
 if(!name&&row.inherited)row.role='';
 const ref=doc.rows.find(r=>r!==row&&!r.assigned&&speaker(r)===name&&r.sample?.id===row.voice)?.sample;
 if(ref)row.sample=ref
}
function setVoice(id,selection){
 doc.voice=id;delete doc.reference;
 if(selection&&savedVoice(selection))doc.reference=selection;
 for(const row of doc.rows){
  if(!multiVoice()||(!speaker(row)&&!row.assigned)){
   row.voice=id;delete row.sample;if(row.inherited)row.role=''
  }
 }
}
function setCast(name,s){
 if(!name)return setVoice(s.id,s);
 doc.cast={...doc.cast,[name]:s.id};
 for(const row of doc.rows){
  if(speaker(row)!==name||row.assigned)continue;
  row.voice=s.id;row.sample=s
 }
}
function roleButton(s,cmd,key,placeholder='选择音色'){
 if(!s)return btn(cmd,placeholder,'plus','tiny soft needs-voice',key);
 const v=voiceParts(s);
 return `<button class="voice-chip" data-do="${cmd}" data-v="${esc(key)}" title="${esc(voiceLabel(s))}${savedVoice(s)?'（工程内）':''}">${avatar(v.role)}<span class="ell"><b>${esc(v.name)}</b> · ${esc(v.label)}${savedVoice(s)?'（工程内）':''}</span>${ico('arrow')}</button>`
}
function lineChoice(row,i){
 const s=singleVoice()?selectedVoice():selectedVoice(row);
 return `<div class="line-voice"><label class="speaker-name"><span>说话人</span><input aria-label="第 ${i+1} 句说话人" data-index="${i}" data-col="role" value="${esc(speaker(row))}" placeholder="未标注"></label>
 <div class="row grow">${roleButton(s,singleVoice()?'chooseRef':'lineVoice',i)}${row.assigned&&!singleVoice()?btn('inherit','恢复跟随','refresh','link small',i):''}</div></div>`
}
function castGroups(){
 const map=new Map();
 for(const [i,row] of doc.rows.entries()){
  const name=speaker(row);
  if(!map.has(name))map.set(name,{name,count:0,overrides:0,missing:[],first:i});
  const item=map.get(name);item.count++;
  const s=singleVoice()?selectedVoice():selectedVoice(row);
  if(row.assigned&&!singleVoice())item.overrides++;
  else if(!item.sample&&s)item.sample=s;
  if(!s||!s.text?.trim())item.missing.push(i)
 }
 for(const g of map.values()){
  if(!g.sample&&g.overrides===g.count){
   const id=defaultFor(g.name);
   g.sample=g.name?C.lib.samples.find(s=>s.id===id):selectedVoice()
  }
 }
 return [...map.values()]
}
function castPanel(){
 const groups=castGroups(),missing=groups.filter(g=>g.missing.length);
 const routing=doc.routing||'auto';
 const modes=doc.mode==='srt'?{single:'单人配音',auto:'自动匹配',manual:'手动分配'}:{auto:'自动匹配',manual:'手动分配'};
 return `<div class="cast-top spread wrap"><div class="row"><strong>角色分配</strong>${groups.length?`<small>${groups.length} 位 · ${doc.rows.length} 句</small>`:''}</div>
 <div class="row">${btn('castPresets','分配预设','save','link small')}${btn('expandCast',doc.castClosed?'展开':'收起','','link small')}</div></div>
 ${doc.castClosed?'':`<div class="tabs cast-modes">${Object.entries(modes).map(([k,label])=>btn('route',label,'',routing===k?'sel':'',k)).join('')}</div>
 ${singleVoice()?'<small>整份字幕使用左侧音色。切回多角色模式时恢复原有分配。</small>':`
 ${missing.length?`<div class="spread cast-alert"><span>${missing.length} 组待处理，涉及 ${missing.reduce((n,g)=>n+g.missing.length,0)} 句</span>${btn('locateVoice','定位首句','arrow','link small',missing[0].missing[0])}</div>`:''}
 ${groups.length?`<div class="cast-rows">${groups.map(g=>`<div class="cast-row" data-speaker="${esc(g.name)}">
 <button class="link speaker-link" data-do="locateVoice" data-v="${g.missing[0]??g.first}" title="定位到${esc(g.name||'未标注')}的台词"><b class="ell">${esc(g.name||'未标注')}</b><small>${g.count} 句${g.overrides?' · '+g.overrides+' 句单独设置':''}</small></button>
 ${roleButton(g.sample,'mapVoice',g.name,g.overrides===g.count?'设置角色音色':'待分配')}
 ${g.missing.length?`<button class="link small cast-warning" data-do="locateVoice" data-v="${g.missing[0]}">${g.sample&&!g.sample.text.trim()?'缺转录':g.missing.length+' 句待处理'}</button>`:''}</div>`).join('')}</div>`:
 '<small>输入台词或导入字幕后，按说话人分配音色。</small>'}
 ${routing==='manual'?'<small>可为每位说话人指定音色，也可进入逐句编辑后勾选多句批量分配。</small>':''}`}`}`
}
function refreshCast(){
 const el=$('#casting');if(!el)return;
 const top=el.querySelector('.cast-rows')?.scrollTop||0;
 el.innerHTML=castPanel();loadAvatars(el);
 if(el.querySelector('.cast-rows'))el.querySelector('.cast-rows').scrollTop=top
}
let castTimer;
function scheduleCast(delay=280){
 clearTimeout(castTimer);
 if(!multiVoice()||doc.cards)return;
 const d=doc,text=d.text;
 castTimer=setTimeout(async()=>{
  if(d!==doc||doc.cards||text!==doc.text||!$('#casting'))return;
  try{
   if(!text.trim())d.rows=[];else await parseDoc();
   if(d===doc&&text===doc.text&&!d.cards)refreshCast()
  }catch(ex){
   if(d===doc&&text===doc.text&&$('#casting'))$('#casting').innerHTML=`<small class="error">${esc(ex.message)}</small>`
  }
 },delay)
}
function redrawVoices(){
 const checked=marked(),scroll=$('main').scrollTop,offset=$('.cast-rows')?.scrollTop||0;
 change();draw();
 for(const el of $$('.marked'))el.checked=checked.includes(+el.value);
 if($('#allRows'))$('#allRows').checked=checked.length>0&&checked.length===doc.rows.length;
 if($('.cast-rows'))$('.cast-rows').scrollTop=offset;
 $('main').scrollTop=scroll
}
async function assignLines(ids){
 if(!ids.length)return toast('请先勾选台词');
 const s=await chooseVoice(selectedVoice(doc.rows[ids[0]]),ids.length===1?'为第 '+(ids[0]+1)+' 句选择音色':'为 '+ids.length+' 句选择音色');
 if(!s)return;
 for(const i of ids)Object.assign(doc.rows[i],{voice:s.id,sample:s,assigned:true});
 redrawVoices()
}
async function ensureRows(){
 clearTimeout(castTimer);
 if(!doc.cards){
  if(doc.text.trim())await parseDoc();else doc.rows=[]
 }
}
Object.assign(act,{
 expandCast:()=>{doc.castClosed=!doc.castClosed;refreshCast()},
 lineVoice:i=>assignLines([Number(i)]),
 assign:()=>assignLines(marked()),
 inherit:i=>{inheritVoice(doc.rows[i]);redrawVoices()},
 mapVoice:async name=>{
  await ensureRows();
  const item=castGroups().find(g=>g.name===name);if(!item)return refreshCast();
  const s=await chooseVoice(item.sample,'为“'+(name||'未标注台词')+'”选择音色');
  if(!s)return;
  setCast(name,s);redrawVoices();
  if(item.overrides)toast('已保留 '+item.overrides+' 句单独设置的音色')
 },
 locateVoice:i=>{
  const row=doc.rows[i];if(!row)return;
  if(!doc.cards){doc.cards=true;draw()}
  const card=$('#card'+i);
  card.scrollIntoView({block:'center'});card.querySelector('.line-voice button')?.focus({preventScroll:true})
 },
 route:async mode=>{
  if(mode===(doc.routing||'auto'))return;
  await ensureRows();doc.routing=mode;
  if(mode!=='single'){
   for(const r of doc.rows){
    if(r.assigned||!speaker(r)||Object.hasOwn(doc.cast||{},speaker(r)))continue;
    if(mode==='auto'&&!r.voice)inheritVoice(r)
   }
  }
  redrawVoices();
  if(mode==='manual'&&!doc.cards&&doc.rows.length){doc.cards=true;draw()}
 },
 castPresets:async()=>{
  await ensureRows();
  const choices=Object.keys(C.casts||{});
  const op=await modal('角色分配预设',`<p>按原文说话人匹配，保留单独指定的句子。预设只保存音色库中的样本编号。</p>
   ${field('已有预设',`<select id="castList">${opt(Object.fromEntries(choices.map(n=>[n,n])),choices[0])}</select>`)}
   ${field('另存为',`<input id="castName" maxlength="80" placeholder="例如，第一季常用角色">`)}`,
   [['apply','应用预设','primary'],['save','保存当前分配'],['remove','删除'],['','取消']]);
  if(!op)return;
  const name=op==='save'?$('#castName').value.trim():$('#castList').value;
  if(!name)return toast('请填写或选择预设名称');
  if(op==='apply'){
   const preset=C.casts[name],names=new Set(castGroups().map(g=>g.name));
   let applied=0,missing=0;
   for(const [key,id] of Object.entries(preset)){
    if(key&&!names.has(key)&&doc.rows.length)continue;
    const s=C.lib.samples.find(x=>x.id===id);
    if(!s){missing++;continue}
    setCast(key,s);applied++
   }
   redrawVoices();return toast('已应用 '+applied+' 项分配'+(missing?'，'+missing+' 个样本已移除，保留原分配':''))
  }
  let params=null;
  if(op==='save'){
   params=Object.create(null);
   const def=selectedVoice();if(def&&!savedVoice(def))params['']=def.id;
   if(!singleVoice())for(const g of castGroups()){
    const s=g.sample||C.lib.samples.find(x=>x.id===defaultFor(g.name));
    if(s&&!savedVoice(s))params[g.name]=s.id
   }
   if(!Object.keys(params).length)return toast('请先选择音色库中的样本');
   if(Object.hasOwn(C.casts,name)&&!await ask('覆盖预设','替换“'+name+'”的角色分配吗？'))return
  }else if(!await ask('删除预设','删除“'+name+'”？当前工程的分配会保留。'))return;
  C.casts=await api('castPreset',{name,params});toast(op==='save'?'角色分配已保存':'已删除预设')
 }
});
