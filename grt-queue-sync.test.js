'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {grtPlan,grtVerify,grtRun}=require('./grt-queue-sync');
const allowed={fundamental:'synthetic-fundamental-task',technical:'synthetic-technical-task'};
const id='11111111-2222-4333-8444-555555555555';
const report={id,revision:1,type:'fundamental',report_date:'2026-01-01',title:'SYSTEMTEST Archivfassung',body:'Synthetic fixture only',origin:'Automation '+allowed.fundamental+' / Run '+id+' / Kompakte Archivfassung (keine Originalkopie)',sources:[{url:'https://example.com/fixture',title:null,publication_date:null}]};
const envelope=(...reports)=>({schema_version:1,reports});
const row=(r=report)=>['',r.id,'report',JSON.stringify(envelope(r))];
const rows=(...data)=>[[],[],[],[],['','entry_id','kind','payload_json'],...data];
test('synthetic probes never transferred',()=>assert.deepEqual(grtPlan(rows(['','probe','synthetic','{}']),envelope(),allowed).pending,[]));
test('valid report pending',()=>assert.deepEqual(grtPlan(rows(row()),envelope(),allowed).pending,[report]));
test('identical stored record skipped',()=>assert.equal(grtPlan(rows(row()),envelope(report),allowed).duplicates,1));
test('identical queued revisions deduplicated',()=>assert.equal(grtPlan(rows(row(),row()),envelope(),allowed).pending.length,1));
test('stored version conflict rejected',()=>assert.throws(()=>grtPlan(rows(row({...report,body:'different'})),envelope(report),allowed),/revision conflict/));
test('queue version conflict rejected',()=>assert.throws(()=>grtPlan(rows(row(),row({...report,body:'different'})),envelope(),allowed),/revision conflict/));
test('missing provenance rejected',()=>assert.throws(()=>grtPlan(rows(row({...report,origin:'unverified'})),envelope(),allowed),/provenance/));
test('bad run ID rejected',()=>assert.throws(()=>grtPlan(rows(row({...report,id:'x'+id,origin:'Automation '+allowed.fundamental+' / Run x'+id+' / Kompakte Archivfassung (keine Originalkopie)'})),envelope(),allowed),/provenance/));
test('insecure source rejected',()=>assert.throws(()=>grtPlan(rows(row({...report,sources:[{url:'http://example.com'}]})),envelope(),allowed),/invalid source/));
test('embedded credentials rejected',()=>assert.throws(()=>grtPlan(rows(row({...report,sources:[{url:'https://user:pass@example.com'}]})),envelope(),allowed),/invalid source/));
test('invalid date rejected',()=>assert.throws(()=>grtPlan(rows(row({...report,report_date:'2026-02-31'})),envelope(),allowed),/invalid report/));
test('entry id mismatch rejected',()=>assert.throws(()=>grtPlan(rows(['','bad','report',JSON.stringify(envelope(report))]),envelope(),allowed),/provenance/));
test('readback exact record verified',()=>assert.doesNotThrow(()=>grtVerify(envelope(report),[report])));
test('missing or altered readback rejected',()=>{assert.throws(()=>grtVerify(envelope(),[report]),/readback/);assert.throws(()=>grtVerify(envelope({...report,body:'changed'}),[report]),/readback/);});
test('write disabled by default before any network access',()=>{global.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})};global.PropertiesService={getScriptProperties:()=>({getProperty:()=>null})};global.UrlFetchApp={fetch:()=>{throw Error('unexpected network');}};assert.doesNotThrow(()=>grtRun(true));});
function environment({shared=false,enable=true,existing=envelope(),readback=true}={}){
  const calls=[];let stored=existing;
  const props={GRT_SYNC_ENABLED:enable?'true':'false',GRT_V16_TEST_VERIFIED:'2026-01-01T00:00:00Z',GRT_QUEUE_ID:'synthetic-sheet',GRT_QUEUE_FOLDER_ID:'synthetic-folder',GRT_FUNDAMENTAL_AUTOMATION_ID:allowed.fundamental,GRT_TECHNICAL_AUTOMATION_ID:allowed.technical,GRT_READER_TOKEN:'r'.repeat(48),GRT_WRITER_TOKEN:'w'.repeat(48)};
  global.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})};
  global.PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]})};
  global.ScriptApp={getOAuthToken:()=>'synthetic-oauth'};
  global.Utilities={parseCsv:()=>rows(row())};
  global.UrlFetchApp={fetch:(url,o)=>{
    calls.push({url,method:o.method});assert.equal(o.followRedirects,false);
    let result;
    if(url.includes('googleapis.com')){
      assert.equal(o.headers.Authorization,'Bearer synthetic-oauth');
      if(url.includes('/export?'))result='synthetic csv';
      else {const folder=url.includes('synthetic-folder');result=JSON.stringify({id:folder?'synthetic-folder':'synthetic-sheet',shared,trashed:false,mimeType:folder?'application/vnd.google-apps.folder':'application/vnd.google-apps.spreadsheet',parents:folder?[]:['synthetic-folder'],permissions:[{type:'user',role:'owner'}]});}
    }else{
      assert.match(url,/^https:\/\/grt-research-sync-test\./);
      assert.equal(o.headers.Authorization,'Bearer '+(o.method==='post'?props.GRT_WRITER_TOKEN:props.GRT_READER_TOKEN));
      if(o.method==='post'){const data=JSON.parse(o.payload);assert.deepEqual(data,envelope(report));if(readback)stored=data;result=JSON.stringify({accepted:1});}
      else result=JSON.stringify(stored);
    }
    return {getResponseCode:()=>200,getContentText:()=>result};
  }};return calls;
}
test('dry run never posts even with write flag enabled',()=>{const calls=environment();grtRun(false);assert.equal(calls.filter(c=>c.method==='post').length,0);});
test('private ownership failure aborts before worker connection',()=>{const calls=environment({shared:true});assert.throws(()=>grtRun(true),/private ownership/);assert.equal(calls.length,1);});
test('verified write and following replay posts once total',()=>{const calls=environment();grtRun(true);grtRun(true);assert.equal(calls.filter(c=>c.method==='post').length,1);});
test('failed readback never claims success',()=>{environment({readback:false});assert.throws(()=>grtRun(true),/readback mismatch/);});
