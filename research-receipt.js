'use strict';
const {validateReports,mergeReports}=require('./research-core.js');
const {sendReports}=require('./research-send.js');
const {createHash}=require('node:crypto');
async function transferVerified(envelope,{writerToken,readerToken,fetcher=fetch,sleep}={}){
 const reports=validateReports(envelope);
 if(typeof readerToken!=='string'||readerToken.length<32||/\s/.test(readerToken)||readerToken===writerToken)throw Error('Separater Leseschlüssel erforderlich');
 const ack=await sendReports(envelope,{token:writerToken,fetcher,sleep});
 let stored;
 try{
 const r=await fetcher('https://grt-research-sync-test.thegraphgermany-eth.workers.dev/v1/reports',{method:'GET',headers:{Authorization:'Bearer '+readerToken},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error();
 stored=validateReports(await r.json());
 if(mergeReports(stored,reports).duplicates!==reports.length)throw Error();
 }catch{throw Error('Schreibbestätigung erhalten, Rückleseprüfung fehlgeschlagen');}
 return {status:'verified',verified_at:new Date().toISOString(),accepted:ack.accepted,attempts:ack.attempts,receipt_id:createHash('sha256').update(JSON.stringify(reports.map(r=>[r.id,r.revision]).sort())).digest('hex')};
}
module.exports={transferVerified};
