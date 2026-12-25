'use strict';
const {validateReports,mergeReports}=require('./research-core.js');
const ENDPOINT='https://grt-research-sync-test.thegraphgermany-eth.workers.dev/v1/reports';
async function sendReports(envelope,{token,fetcher=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const reports=validateReports(envelope);
 if(!reports.length||mergeReports([],reports).duplicates)throw Error('Leerer oder doppelter Versandauftrag');
 if(typeof token!=='string'||token.length<32||/\s/.test(token))throw Error('Schreibschlüssel fehlt oder ungültig');
 const body=JSON.stringify({schema_version:1,reports});
 if(Buffer.byteLength(body)>20000000)throw Error('Versandauftrag zu groß');
 for(let attempt=1;attempt<=3;attempt++){
 let response;
 try{response=await fetcher(ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)})}
 catch{if(attempt===3)throw Error('Versandstatus unklar: Netzwerkfehler');await sleep(1000*attempt);continue}
 if([502,503,504].includes(response.status)&&attempt<3){await sleep(1000*attempt);continue}
 if(!response.ok)throw Error('Versand nicht bestätigt: HTTP '+response.status);
 let ack;try{ack=await response.json()}catch{throw Error('Versandstatus unklar: ungültige Bestätigung')}
 if(!ack||ack.accepted!==reports.length)throw Error('Versandstatus unklar: Anzahl nicht bestätigt');
 return {accepted:ack.accepted,attempts:attempt};
 }
}
module.exports={sendReports};
if(require.main===module){
 (async()=>{try{const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'));const result=await sendReports(input,{token:process.env.GRT_WRITER_TOKEN});console.log(JSON.stringify(result))}
 catch{console.error('Versand nicht bestätigt. Geschützte Prüfung erforderlich.');process.exitCode=1}})();
}
