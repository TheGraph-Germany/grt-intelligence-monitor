'use strict';
function validateReports(a){
 if(!a||a.schema_version!==1||!Array.isArray(a.reports)||a.reports.length>2000)throw Error('Ungültiges Berichtsarchiv');
 const str=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 return a.reports.map(r=>{
 if(!r||!str(r.id,200)||!Number.isSafeInteger(r.revision)||r.revision<1||!['fundamental','technical'].includes(r.type)||!date(r.report_date)||!str(r.title,500)||!str(r.body,200000)||!str(r.origin,2000)||!Array.isArray(r.sources)||r.sources.length>200)throw Error('Ungültiger Bericht');
 const sources=r.sources.map(s=>{if(!s||!str(s.url,4000))throw Error('Ungültige Quelle');const u=new URL(s.url);if(u.protocol!=='https:'||u.username||u.password)throw Error('Nur HTTPS-Quellen ohne Zugangsdaten');if(s.publication_date!=null&&!date(s.publication_date))throw Error('Ungültiges Quellendatum');if(s.title!=null&&!str(s.title,500))throw Error('Ungültiger Quellentitel');return {url:s.url,title:s.title??null,publication_date:s.publication_date??null}});
 return {id:r.id,revision:r.revision,type:r.type,report_date:r.report_date,title:r.title,body:r.body,origin:r.origin,sources};
 });
}
function mergeReports(existing,incoming){
 const rows=validateReports({schema_version:1,reports:existing}), fresh=validateReports({schema_version:1,reports:incoming});
 const map=new Map();let added=0,duplicates=0;
 for(const [batch,isNew] of [[rows,false],[fresh,true]])for(const r of batch){
 const key=JSON.stringify([r.id,r.revision]),old=map.get(key);
 if(old){if(JSON.stringify(old)!==JSON.stringify(r))throw Error('Versionskonflikt: '+r.id);if(isNew)duplicates++;}
 else{map.set(key,r);if(isNew)added++;}
 }
 if(map.size>2000)throw Error('Archivgrenze erreicht');
 return {reports:[...map.values()],added,duplicates};
}
const LIMIT=2_000_000;
const enc=new TextEncoder();
async function digest(s){return new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)));}
async function equal(a,b){const x=await digest(a),y=await digest(b);let d=0;for(let i=0;i<x.length;i++)d|=x[i]^y[i];return d===0;}
async function authorized(req,env,role){
 const r=env.READER_TOKEN,w=env.WRITER_TOKEN;
 if(typeof r!=='string'||typeof w!=='string'||r.length<32||w.length<32||await equal(r,w))return false;
 const a=req.headers.get('Authorization')||'';
 return a.startsWith('Bearer ')&&await equal(a.slice(7),role==='read'?r:w);
}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin');
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
 if(origin&&origin===env.TEST_ORIGIN)headers['Access-Control-Allow-Origin']=origin;
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 if(new URL(req.url).pathname!=='/v1/reports')return reply(404,{error:'not_found'});
 if(origin&&origin!==env.TEST_ORIGIN)return reply(403,{error:'origin'});
 if(req.method==='OPTIONS'){
  if(!origin)return reply(403,{error:'origin'});
  return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'}});
 }
 if(!['GET','POST'].includes(req.method))return reply(405,{error:'method'});
 if(!await authorized(req,env,req.method==='GET'?'read':'write'))return reply(401,{error:'unauthorized'});
 try{
 if(req.method==='GET'){
  const result=await env.DB.prepare('SELECT payload FROM research_reports ORDER BY report_id, revision LIMIT 2001').all();
  const reports=validateReports({schema_version:1,reports:result.results.map(x=>JSON.parse(x.payload))});
  const envelope={schema_version:1,reports};
  if(enc.encode(JSON.stringify(envelope)).length>LIMIT)return reply(413,{error:'archive_limit'});
  return reply(200,envelope);
 }
 if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return reply(415,{error:'content_type'});
 const reader=req.body?.getReader();if(!reader)return reply(400,{error:'body'});
 const chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();return reply(413,{error:'body_limit'});}chunks.push(value);}
 let reports;
 try{const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}const input=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(bytes));if(input.hypotheses!==undefined)throw Error();reports=mergeReports([],validateReports(input)).reports;if(reports.length>20)throw Error();}catch{return reply(400,{error:'invalid_report'});}
 if(!reports.length)return reply(400,{error:'empty_batch'});
 const statements=[];
 for(const r of reports){
  const payload=JSON.stringify(r),hash=Array.from(await digest(payload),b=>b.toString(16).padStart(2,'0')).join('');
  statements.push(env.DB.prepare('INSERT INTO research_reports (report_id,revision,payload,payload_sha256) VALUES (?,?,?,?) ON CONFLICT(report_id,revision) DO UPDATE SET payload=excluded.payload WHERE research_reports.payload<>excluded.payload').bind(r.id,r.revision,payload,hash));
 }
 try{await env.DB.batch(statements);}catch(e){if(String(e).includes('immutable report revision'))return reply(409,{error:'revision_conflict'});return reply(503,{error:'storage_failure'});}
 return reply(200,{accepted:reports.length});
 }catch{return reply(503,{error:'storage_failure'});}
}};
