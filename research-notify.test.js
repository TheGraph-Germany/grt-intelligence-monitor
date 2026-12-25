'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {transferAndNotify}=require('./research-notify.js');
const keys={writerToken:'synthetic-writer-000000000000000000',readerToken:'synthetic-reader-000000000000000000',bridgeToken:'synthetic-bridge-000000000000000000'};
const envelope={schema_version:1,reports:[{id:'synthetic',revision:1,type:'technical',report_date:'2026-12-14',title:'Private title',body:'Private fixture',origin:'Test',sources:[]}]};
const response=data=>({ok:true,status:200,json:async()=>data});
test('notify only after verified readback, stable private-safe payload',async()=>{const calls=[];const fetcher=async(u,o)=>{calls.push([u,o]);return response(u.endsWith('/notify')?{status:'sent'}:o.method==='GET'?envelope:{accepted:1})};const a=await transferAndNotify(envelope,{...keys,fetcher});assert.equal(a.notification,'sent');assert.deepEqual(calls.map(x=>x[1].method),['POST','GET','POST']);const body=calls[2][1].body;assert.ok(!body.includes('Private'));await transferAndNotify(envelope,{...keys,fetcher});assert.equal(body,calls[5][1].body)});
test('failed readback never notifies',async()=>{let n=0;await assert.rejects(transferAndNotify(envelope,{...keys,fetcher:async(u,o)=>{n++;return response(o.method==='GET'?{schema_version:1,reports:[]}:{accepted:1})}}));assert.equal(n,2)});
test('uncertain notification preserves verified receipt without retry',async()=>{let n=0;const r=await transferAndNotify(envelope,{...keys,fetcher:async(u,o)=>{n++;return response(u.endsWith('/notify')?{status:'uncertain'}:o.method==='GET'?envelope:{accepted:1})}});assert.equal(r.receipt.status,'verified');assert.equal(r.notification,'unconfirmed');assert.equal(n,3)});
