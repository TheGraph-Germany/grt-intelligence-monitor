'use strict';
// Synthetic fixtures only. Run: node --test research-sync.test.js
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {syncResearch}=require('./research-sync');
const endpoint='https://example.invalid/research';
const readToken='synthetic-read-token';
const reports=[{id:'synthetic-report',revision:1}];
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
const envelope={schema_version:1,reports};
test('passes reports to importer once and uses protected request options',async()=>{
 let calls=0;
 const result=await syncResearch({endpoint,readToken,fetcher:async(url,opts)=>{
 assert.equal(url,endpoint);assert.equal(opts.headers.Authorization,'Bearer '+readToken);
 assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');
 return json(envelope);
 },importer:async(value)=>{calls++;assert.deepEqual(value,envelope);return 'imported';}});
 assert.equal(result,'imported');assert.equal(calls,1);
});
test('rejects unsafe endpoints before fetch',async()=>{
 for(const url of ['http://example.invalid','https://user:pass@example.invalid','https://example.invalid/?token=x','https://example.invalid/#x']){
 await assert.rejects(syncResearch({endpoint:url,readToken,fetcher:()=>assert.fail('fetch'),importer:()=>assert.fail('import')}));
 }
});
test('does not import on HTTP errors, malformed JSON or local hypotheses',async()=>{
 for(const response of [json({},401),json({},403),json({},503),new Response('{',{headers:{'content-type':'application/json'}}),json({...envelope,hypotheses:[]}),json({schema_version:2,reports}),new Response('text')]){
 await assert.rejects(syncResearch({endpoint,readToken,fetcher:async()=>response,importer:()=>assert.fail('import')}));
 }
});
test('network and stream failures do not import',async()=>{
 for(const fetcher of [async()=>{throw Error('offline');},async()=>new Response(new ReadableStream({start(c){c.error(Error('interrupted'));}}),{headers:{'content-type':'application/json'}})]){
 await assert.rejects(syncResearch({endpoint,readToken,fetcher,importer:()=>assert.fail('import')}));
 }
});
test('rejects oversized response before import',async()=>{
 const response=new Response(new Uint8Array(20000001),{headers:{'content-type':'application/json'}});
 await assert.rejects(syncResearch({endpoint,readToken,fetcher:async()=>response,importer:()=>assert.fail('import')}),/grenze/);
});
test('propagates importer conflict without retry',async()=>{
 let calls=0;
 await assert.rejects(syncResearch({endpoint,readToken,fetcher:async()=>json(envelope),importer:async()=>{calls++;throw Error('revision conflict');}}),/revision conflict/);
 assert.equal(calls,1);
});
