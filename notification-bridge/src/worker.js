const categories = new Set(["development","market","alert","system","approval","test"]);
const reply = (status, data) => Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
async function digest(s) {
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))), b=>b.toString(16).padStart(2,"0")).join("");
}
async function authorized(request, env) {
 if (!env.BRIDGE_TOKEN || env.BRIDGE_TOKEN.length < 32) return false;
 const a=await digest(request.headers.get("Authorization")||"");
 const b=await digest("Bearer "+env.BRIDGE_TOKEN);
 let diff=0; for(let i=0;i<a.length;i++) diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
export default {async fetch(request,env) {
 try {
  if(new URL(request.url).pathname!=="/v1/notify") return reply(404,{error:"not_found"});
  if(request.method!=="POST") return reply(405,{error:"method"});
  if(!await authorized(request,env)) return reply(401,{error:"unauthorized"});
  if(!env.TELEGRAM_BOT_TOKEN || !/^[1-9][0-9]*$/.test(env.TELEGRAM_CHAT_ID||"")) return reply(503,{error:"configuration"});
  const reader=request.body?.getReader(); if(!reader) return reply(400,{error:"body"});
  let size=0; const decoder=new TextDecoder(); let raw="";
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16000){await reader.cancel();return reply(413,{error:"size"});}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
  let body;try{body=JSON.parse(raw);}catch{return reply(400,{error:"json"});}
  if(!body || typeof body.id!=="string" || !/^[A-Za-z0-9._:-]{1,128}$/.test(body.id) || !categories.has(body.category) || typeof body.text!=="string" || !body.text.trim() || body.text.length>3500) return reply(400,{error:"validation"});
  const hash=await digest(JSON.stringify([body.category,body.text]));
  const inserted=await env.DB.prepare("INSERT OR IGNORE INTO notifications(id,category,digest,status) VALUES(?,?,?,'reserved')").bind(body.id,body.category,hash).run();
  if(inserted.meta.changes!==1){
   const old=await env.DB.prepare("SELECT digest,status FROM notifications WHERE id=?").bind(body.id).first();
   if(!old || old.digest!==hash)return reply(409,{error:"id_conflict"});
   return reply(200,{duplicate:true,status:old.status});
  }
  try{
   const r=await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,text:"[GRT TEST / "+body.category+"]\n"+body.text}),signal:AbortSignal.timeout(10000)});
   const data=await r.json();
   if(!r.ok||data.ok!==true||!Number.isInteger(data.result?.message_id))throw Error("delivery");
   await env.DB.prepare("UPDATE notifications SET status='sent',sent_at=CURRENT_TIMESTAMP,telegram_message_id=? WHERE id=?").bind(data.result.message_id,body.id).run();
   return reply(200,{status:"sent"});
  }catch{
   await env.DB.prepare("UPDATE notifications SET status='uncertain' WHERE id=? AND status='reserved'").bind(body.id).run();
   return reply(502,{status:"uncertain",retry:false});
  }
 }catch{return reply(503,{error:"internal"});}
}};
