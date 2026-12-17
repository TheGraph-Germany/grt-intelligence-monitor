'use strict';
// V1.4 isolated client prototype. No default endpoint, persistent credentials,
// automatic scheduling or production integration. Uses V1.3 atomic import.
async function syncResearch({endpoint,readToken,fetcher=globalThis.fetch,importer=globalThis.importResearch}){
 const url=new URL(endpoint);
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('Ungültiger Synchronisierungsendpunkt');
 if(typeof readToken!=='string'||!readToken.trim()||/[\r\n]/.test(readToken))throw Error('Leseberechtigung fehlt');
 if(typeof importer!=='function')throw Error('Archivimport nicht verfügbar');
 const response=await fetcher(url.href,{method:'GET',headers:{Authorization:'Bearer '+readToken,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('Synchronisierung fehlgeschlagen: HTTP '+response.status);
 if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw Error('Ungültiger Antworttyp');
 const reader=response.body?.getReader();
 if(!reader)throw Error('Antwortstream fehlt');
 const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,body='';
 try{
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>20000000)throw Error('Synchronisierungsgrenze überschritten');body+=decoder.decode(value,{stream:true});}
 body+=decoder.decode();
 }catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 const envelope=JSON.parse(body);
 // Only reports are accepted; hypotheses remain local.
 if(!envelope||envelope.schema_version!==1||!Array.isArray(envelope.reports)||envelope.hypotheses!==undefined)throw Error('Ungültiges Synchronisierungsarchiv');
 return importer({schema_version:1,reports:envelope.reports});
}
if(typeof module!=='undefined')module.exports={syncResearch};
