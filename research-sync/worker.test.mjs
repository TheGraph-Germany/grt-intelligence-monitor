import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.js';
const origin='https://test.example';
function setup(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const env={TEST_ORIGIN:origin,READER_TOKEN:'r'.repeat(40),WRITER_TOKEN:'w'.repeat(40),DB:{
 prepare(sql){return {bind(...args){return {run:()=>db.prepare(sql).run(...args)}},all:async()=>({results:db.prepare(sql).all()})}},
 async batch(stmts){db.exec('BEGIN');try{for(const s of stmts)s.run();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}
 }};
 const call=(method,token,body,o=origin)=>worker.fetch(new Request('https://api.example/v1/reports',{method,headers:{Origin:o,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),env);
 return {env,call,db};
}
const report={id:'synthetic-1',revision:1,type:'technical',report_date:'2026-01-01',title:'Synthetic fixture',body:'Test only',origin:'Synthetic test',sources:[]};
const envelope=(...reports)=>({schema_version:1,reports});
test('authentication, role separation, origin and fail closed',async()=>{
 const {env,call}=setup();
 assert.equal((await call('GET')).status,401);
 assert.equal((await call('GET',env.WRITER_TOKEN)).status,401);
 assert.equal((await call('POST',env.READER_TOKEN,envelope(report))).status,401);
 assert.equal((await call('GET',env.READER_TOKEN,undefined,'https://evil.example')).status,403);
 assert.equal((await call('OPTIONS')).status,204);
 env.WRITER_TOKEN=env.READER_TOKEN;
 assert.equal((await call('GET',env.READER_TOKEN)).status,401);
});
test('validation, idempotency, immutable revisions and atomic rollback',async()=>{
 const {env,call,db}=setup(),write=env.WRITER_TOKEN,read=env.READER_TOKEN;
 assert.equal((await call('POST',write,envelope({...report,report_date:'2026-02-30'}))).status,400);
 assert.equal((await call('POST',write,{...envelope(report),hypotheses:[]})).status,400);
 assert.equal((await call('POST',write,envelope(report))).status,200);
 assert.equal((await call('POST',write,envelope(report))).status,200);
 assert.equal((await call('POST',write,envelope({...report,id:'synthetic-2'},{...report,body:'conflict'}))).status,409);
 assert.equal(db.prepare('SELECT count(*) AS n FROM research_reports').get().n,1);
 const response=await call('GET',read);
 assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(await response.json(),envelope(report));
 assert.equal((await call('POST',write,envelope({...report,revision:2}))).status,200);
 assert.equal(db.prepare('SELECT count(*) AS n FROM research_reports').get().n,2);
});
