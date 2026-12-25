'use strict';

// Apps Script V8 adapter, development only. No credentials or private IDs belong here.
// Queue schema: Queue!B5:D5 = entry_id, kind, payload_json; one report envelope per row.
const GRT_TEST_REPORTS='https://grt-research-sync-test.thegraphgermany-eth.workers.dev/v1/reports';

function grtFail(reason){throw new Error('GRT queue: '+reason);}
function grtString(v,max){return typeof v==='string'&&v.trim().length>0&&v.length<=max;}
function grtDate(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
function grtNormalize(r){
  if(!r||!grtString(r.id,200)||!Number.isSafeInteger(r.revision)||r.revision<1||!['fundamental','technical'].includes(r.type)||!grtDate(r.report_date)||!grtString(r.title,500)||!grtString(r.body,200000)||!grtString(r.origin,2000)||!Array.isArray(r.sources)||r.sources.length>200)grtFail('invalid report');
  const sources=r.sources.map(s=>{
    // Conservative Apps Script-compatible HTTPS validation; worker also validates full URL.
    if(!s||!grtString(s.url,4000)||!/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]+)?(?:[/?#][^\s\\]*)?$/i.test(s.url)||s.publication_date!=null&&!grtDate(s.publication_date)||s.title!=null&&!grtString(s.title,500))grtFail('invalid source');
    return {url:s.url,title:s.title??null,publication_date:s.publication_date??null};
  });
  return {id:r.id,revision:r.revision,type:r.type,report_date:r.report_date,title:r.title,body:r.body,origin:r.origin,sources};
}
function grtEnvelope(a){if(!a||a.schema_version!==1||!Array.isArray(a.reports)||a.reports.length>2000)grtFail('invalid envelope');return a.reports.map(grtNormalize);}
function grtKey(r){return JSON.stringify([r.id,r.revision]);}
function grtEqual(a,b){return JSON.stringify(grtNormalize(a))===JSON.stringify(grtNormalize(b));}
function grtIndex(reports){const map=new Map();for(const r of reports){const key=grtKey(r);if(map.has(key)&&!grtEqual(map.get(key),r))grtFail('revision conflict');map.set(key,r);}return map;}
function grtPlan(rows,existing,allowed){
  if(!Array.isArray(rows)||rows.length>1000||JSON.stringify((rows[4]||[]).slice(1,4))!==JSON.stringify(['entry_id','kind','payload_json']))grtFail('invalid queue header or limit');
  if(!allowed||!grtString(allowed.fundamental,200)||!grtString(allowed.technical,200)||allowed.fundamental===allowed.technical)grtFail('missing allowed task IDs');
  const queued=[];
  for(const row of rows.slice(5)){
    const [id,kind,raw]=[row[1]||'',row[2]||'',row[3]||''];
    if(!id&&!kind&&!raw)continue;
    if(kind==='synthetic')continue; // never send probe rows
    if(kind!=='report'||!grtString(raw,20000)||!grtString(id,200))grtFail('invalid queue row');
    let envelope;try{envelope=JSON.parse(raw);}catch{grtFail('invalid queue JSON');}
    const rs=grtEnvelope(envelope);if(rs.length!==1)grtFail('one report per entry required');
    const r=rs[0];
    if(id!==r.id||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.id)||!r.title.includes('Archivfassung')||r.origin!=='Automation '+allowed[r.type]+' / Run '+r.id+' / Kompakte Archivfassung (keine Originalkopie)'||!r.sources.length)grtFail('invalid report provenance');
    queued.push(r);
  }
  const old=grtIndex(grtEnvelope(existing));const queue=grtIndex(queued);const pending=[];
  for(const [key,r] of queue){if(old.has(key)){if(!grtEqual(old.get(key),r))grtFail('revision conflict');}else pending.push(r);}
  if(pending.length>20)grtFail('pending batch exceeds 20 reports');
  return {queued:queue.size,duplicates:queue.size-pending.length,pending};
}
function grtVerify(stored,pending){const index=grtIndex(grtEnvelope(stored));for(const r of pending){const got=index.get(grtKey(r));if(!got||!grtEqual(got,r))grtFail('readback mismatch');}}

function grtFetch(url,token,method,payload){
  const options={method,headers:{Authorization:'Bearer '+token},followRedirects:false,muteHttpExceptions:true};
  if(payload!==undefined){options.contentType='application/json';options.payload=JSON.stringify(payload);}
  let response;try{response=UrlFetchApp.fetch(url,options);}catch{grtFail('network status unknown');}
  if(response.getResponseCode()!==200)grtFail('HTTP '+response.getResponseCode());
  return response.getContentText();
}
function grtJson(raw){try{return JSON.parse(raw);}catch{grtFail('invalid JSON response');}}
function grtPrivateMetadata(id,token){
  if(!/^[a-zA-Z0-9_-]+$/.test(id||''))grtFail('invalid private object ID');
  const fields='id,mimeType,shared,permissions(type,role),parents,driveId,trashed';
  const m=grtJson(grtFetch('https://www.googleapis.com/drive/v3/files/'+id+'?fields='+encodeURIComponent(fields),token,'get'));
  if(m.id!==id||m.shared!==false||m.trashed!==false||m.driveId||!Array.isArray(m.permissions)||m.permissions.length!==1||m.permissions[0].type!=='user'||m.permissions[0].role!=='owner')grtFail('private ownership not verified');
  return m;
}
function grtReadQueue(props){
  const id=props.getProperty('GRT_QUEUE_ID'),folder=props.getProperty('GRT_QUEUE_FOLDER_ID');
  const oauth=ScriptApp.getOAuthToken();
  const parent=grtPrivateMetadata(folder,oauth),sheet=grtPrivateMetadata(id,oauth);
  if(parent.mimeType!=='application/vnd.google-apps.folder'||sheet.mimeType!=='application/vnd.google-apps.spreadsheet'||!sheet.parents||sheet.parents.length!==1||sheet.parents[0]!==folder)grtFail('queue location mismatch');
  const raw=grtFetch('https://www.googleapis.com/drive/v3/files/'+id+'/export?mimeType=text%2Fcsv',oauth,'get');
  if(raw.length>2000000)grtFail('queue too large');
  try{return Utilities.parseCsv(raw);}catch{grtFail('invalid queue CSV');}
}
function grtToken(props,name){const t=props.getProperty(name);if(!t||t.length<32||/\s/.test(t))grtFail('invalid '+name);return t;}
function grtRun(write){
  const lock=LockService.getScriptLock();if(!lock.tryLock(1000))return;
  try{
    const props=PropertiesService.getScriptProperties();
    if(write&&(props.getProperty('GRT_SYNC_ENABLED')!=='true'||!props.getProperty('GRT_V16_TEST_VERIFIED'))){console.log('GRT sync disabled');return;}
    const reader=grtToken(props,'GRT_READER_TOKEN');
    const allowed={fundamental:props.getProperty('GRT_FUNDAMENTAL_AUTOMATION_ID'),technical:props.getProperty('GRT_TECHNICAL_AUTOMATION_ID')};
    const rows=grtReadQueue(props);
    const existing=grtJson(grtFetch(GRT_TEST_REPORTS,reader,'get'));
    const plan=grtPlan(rows,existing,allowed);
    console.log('GRT queue entries: '+plan.queued+'; existing: '+plan.duplicates+'; pending: '+plan.pending.length);
    if(!write||!plan.pending.length)return;
    const writer=grtToken(props,'GRT_WRITER_TOKEN');if(writer===reader)grtFail('distinct tokens required');
    const ack=grtJson(grtFetch(GRT_TEST_REPORTS,writer,'post',{schema_version:1,reports:plan.pending}));
    if(ack.accepted!==plan.pending.length)grtFail('write acknowledgement mismatch');
    grtVerify(grtJson(grtFetch(GRT_TEST_REPORTS,reader,'get')),plan.pending);
    console.log('GRT verified reports: '+plan.pending.length);
  }finally{lock.releaseLock();}
}
function dryRunGrtQueue(){return grtRun(false);}
function runGrtQueueSync(){return grtRun(true);}

if(typeof module!=='undefined')module.exports={grtNormalize,grtPlan,grtVerify,grtRun};
