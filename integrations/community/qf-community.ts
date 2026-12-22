// Supabase Edge Function "qf-community". verify_jwt=false for this public route only.
// The project publishable key identifies the app. It never grants moderation rights.
import { withSupabase } from "jsr:@supabase/server@^1";

const headers = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };
const reply = (data: unknown, status=200) => Response.json(data, {status,headers});
const fail = (status: number) => reply({error:"Unavailable"},status);
const validId = (s: string) => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
const hash = async (b: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)),
  x=>x.toString(16).padStart(2,"0")).join("");
const text = (v: unknown,max: number) => typeof v==="string" && v.trim().length && v.length<=max && !v.includes("\0");
const fields = "id,role_name,author_name,game_name,state,version,created_at,allow_guests,samples:qf_pilot_samples(id,pack_id,label,transcript,sha256,bytes)";

export default {
 fetch: withSupabase({auth:"publishable"}, async (req,ctx) => {
  if(req.method!=="POST")return fail(405);
  const n=Number(req.headers.get("content-length"));
  if(!Number.isSafeInteger(n)||n<2||n>8500000)return fail(413);
  const body=await req.json().catch(()=>null);
  if(!body || typeof body!=="object")return fail(400);
  const db=ctx.supabaseAdmin;
  const storage=db.storage.from("qf-voice-pilot");
  const device=typeof body.device==="string" && /^[0-9a-f]{64}$/.test(body.device)
    ? await hash(new TextEncoder().encode(body.device)) : null;

  if(body.op==="audio"){
   if(!validId(body.sample))return fail(400);
   const {data:s,error}=await db.from("qf_pilot_samples")
    .select("id,pack_id,bytes,pack:qf_pilot_packs!inner(state,allow_guests)")
    .eq("id",body.sample).eq("pack.allow_guests",true).in("pack.state",["pending","approved"]).maybeSingle();
   if(error)return fail(503);
   if(!s || s.bytes<1 || s.bytes>2097152)return fail(404);
   if(s.pack.state!=="approved"){
    if(!device)return fail(404);
    const {data:owner}=await db.from("qf_guest_owners").select("pack_id").eq("pack_id",s.pack_id).eq("device_hash",device).maybeSingle();
    if(!owner)return fail(404);
   }
   const {data}=await storage.download(s.pack_id+"/"+s.id+".flac");
   if(!data||data.size!==s.bytes)return fail(404);
   return new Response(data,{headers:{...headers,"Content-Type":"audio/flac","Content-Length":String(data.size)}});
  }
  if(!device)return fail(403);
  if(body.op==="forget"){
   if(!validId(body.pack))return fail(400);
   const {data,error}=await db.rpc("qf_guest_forget",{device,pack:body.pack});
   if(error)return fail(503);
   return data?reply("removed"):fail(404);
  }
  if(body.op==="mine"||body.op==="withdraw"){
   const {data:entries,error}=await db.from("qf_guest_owners").select("pack_id").eq("device_hash",device).is("removed_at",null);
   if(error)return fail(503);
   const ids=entries.map(r=>r.pack_id);
   if(body.op==="mine"){
    if(!ids.length)return reply([]);
    const {data,error}=await db.from("qf_pilot_packs").select(fields).in("id",ids).is("owner_id",null)
     .in("state",["pending","approved","withdrawn"]).order("created_at",{ascending:false});
    return error?fail(503):reply(data);
   }
   if(!validId(body.pack)||!ids.includes(body.pack))return fail(404);
   const {data}=await db.from("qf_pilot_packs").update({state:"withdrawn"}).eq("id",body.pack)
     .is("owner_id",null).in("state",["pending","approved"]).select("id").maybeSingle();
   return data?reply("withdrawn"):fail(404);
  }
  const game=body.game??"";
  if(!["","鸣潮","崩坏：星穹铁道","绝区零","原神","蔚蓝档案"].includes(game))return fail(400);
  if(body.op!=="submit"||body.consent!==true||!text(body.title,40)||!text(body.author,40)||
     !Array.isArray(body.clips)||!body.clips.length||body.clips.length>3)return fail(400);
  const clips=[],files=[];
  for(const c of body.clips){
   if(!c||!text(c.label,40)||!text(c.transcript,600)||typeof c.audio!=="string"||c.audio.length>2796204)return fail(400);
   let raw;
   try{raw=Uint8Array.from(atob(c.audio),s=>s.charCodeAt(0))}catch{return fail(400)}
   // FLAC, STREAMINFO, 24 kHz, mono, 16-bit. The reviewer also decodes the entire clip.
   if(raw.length<44||raw.length>2097152||new DataView(raw.buffer).getUint32(0)!==0x664c6143||
      (raw[4]&127)!==0||raw[5]||raw[6]||raw[7]!==34||
      ((raw[18]<<12)|(raw[19]<<4)|(raw[20]>>4))!==24000||
      ((raw[20]>>1)&7)!==0||(((raw[20]&1)<<4)|(raw[21]>>4))!==15)return fail(400);
   clips.push({id:crypto.randomUUID(),label:c.label.trim(),transcript:c.transcript.trim(),bytes:raw.length,sha256:await hash(raw)});
   files.push(raw);
  }
  if(new Set(clips.map(s=>s.label)).size!==clips.length)return fail(400);
  const {data:pid,error}=await db.rpc("qf_guest_start",{device,title:body.title.trim(),credit:body.author.trim(),clips});
  if(error)return fail(error.code==="P0429"?429:503);
  const paths=clips.map(s=>pid+"/"+s.id+".flac");
  try{
   for(let i=0;i<clips.length;i++){
    const {error}=await storage.upload(paths[i],files[i],{contentType:"audio/flac",cacheControl:"0",upsert:false});
    if(error)throw Error("upload failed");
   }
   const {data}=await db.from("qf_pilot_packs").update({state:"pending",game_name:game}).eq("id",pid).eq("state","draft").select("id").single();
   if(!data)throw Error("submit failed");
   return reply(pid);
  }catch{
   // If a response was lost after submission, leave a committed pack intact.
   const {data}=await db.from("qf_pilot_packs").delete().eq("id",pid).eq("state","draft").select("id").maybeSingle();
   if(data)await storage.remove(paths);
   return fail(503);
  }
 })
};
