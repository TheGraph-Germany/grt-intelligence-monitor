'use strict';
const {transferVerified}=require('./research-receipt.js');
async function transferAndNotify(envelope,{writerToken,readerToken,bridgeToken,fetcher=fetch,sleep}={}){
 if(typeof bridgeToken!=='string'||bridgeToken.length<32||/\s/.test(bridgeToken)||bridgeToken===writerToken||bridgeToken===readerToken)throw Error('Separater Bridge-Schlüssel erforderlich');
 const receipt=await transferVerified(envelope,{writerToken,readerToken,fetcher,sleep});
 const payload={id:'research-'+receipt.receipt_id,category:'system',text:'GRT Intelligence Monitor: Archivübertragung bestätigt. Berichte: '+receipt.accepted+'. Geschützter Abruf: https://grt-intelligence-v13-test.thegraphgermany-eth.workers.dev/research-intelligence.html'};
 try{
 const r=await fetcher('https://grt-notification-bridge-test.thegraphgermany-eth.workers.dev/v1/notify',{method:'POST',headers:{Authorization:'Bearer '+bridgeToken,'Content-Type':'application/json','User-Agent':'GRT-Research-Transfer/1.0'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(30000)});
 const ack=await r.json();
 return {receipt,notification:r.ok&&ack.status==='sent'?'sent':'unconfirmed'};
 }catch{return {receipt,notification:'unconfirmed'}}
}
module.exports={transferAndNotify};
