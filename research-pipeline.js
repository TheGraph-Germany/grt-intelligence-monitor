'use strict';
const {extractArchive}=require('./research-transfer.js');
const {transferAndNotify}=require('./research-notify.js');
async function runPipeline(input,{live=false,writerToken,readerToken,bridgeToken,fetcher,sleep}={}){
 const envelope=extractArchive(input);
 if(!live)return {status:'validated',count:envelope.reports.length};
 const result=await transferAndNotify(envelope,{writerToken,readerToken,bridgeToken,fetcher,sleep});
 return {status:result.notification==='sent'?'completed':'stored_notification_unconfirmed',...result};
}
module.exports={runPipeline};
if(require.main===module){
 (async()=>{try{
 const args=process.argv.slice(2);
 if(args.length>1||(args.length===1&&args[0]!=='--live-test'))throw Error();
 const input=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
 const result=await runPipeline(input,{live:args[0]==='--live-test',writerToken:process.env.GRT_WRITER_TOKEN,readerToken:process.env.GRT_READER_TOKEN,bridgeToken:process.env.GRT_BRIDGE_TOKEN});
 console.log(JSON.stringify(result));
 if(result.status==='stored_notification_unconfirmed')process.exitCode=2;
 }catch{console.error('Pipeline nicht bestätigt. Geschützte Prüfung erforderlich.');process.exitCode=1}})();
}
