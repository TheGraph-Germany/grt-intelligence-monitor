import core from '../research-core.js';
const {validateReports,mergeReports}=core;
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
