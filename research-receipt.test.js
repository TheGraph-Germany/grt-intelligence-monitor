'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {transferVerified}=require('./research-receipt.js');
const writerToken='synthetic-writer-000000000000000000',readerToken='synthetic-reader-000000000000000000';
const envelope={schema_version:1,reports:[{id:'synthetic',revision:1,type:'technical',report_date:'2026-12-14',title:'Synthetic',body:'Private fixture',origin:'Test',sources:[]}]};
const mock=stored=>async(url,o)=>({ok:true,status:200,json:async()=>o.method==='POST'?{accepted:1}:stored});
test('receipt only after matching readback, stable ID and no body',async()=>{const opts={writerToken,readerToken,fetcher:mock(envelope)};const a=await transferVerified(envelope,opts),b=await transferVerified(envelope,opts);assert.equal(a.status,'verified');assert.equal(a.receipt_id,b.receipt_id);assert.ok(!JSON.stringify(a).includes('Private fixture'))});
test('missing or changed stored report blocks receipt',async()=>{for(const stored of [{schema_version:1,reports:[]},{schema_version:1,reports:[{...envelope.reports[0],body:'changed'}]}])await assert.rejects(transferVerified(envelope,{writerToken,readerToken,fetcher:mock(stored)}))});
test('reject shared credential before sending',async()=>{await assert.rejects(transferVerified(envelope,{writerToken,readerToken:writerToken,fetcher:async()=>assert.fail()}))});
