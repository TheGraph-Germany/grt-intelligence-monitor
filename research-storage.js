'use strict';
function researchTransaction(mode,operation){
 return new Promise((resolve,reject)=>{
 const req=indexedDB.open('grt-research-v13',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('archive');
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{
 const db=req.result;let result,failure;
 const tx=db.transaction('archive',mode),store=tx.objectStore('archive');
 tx.oncomplete=()=>{db.close();resolve(result)};
 tx.onabort=()=>{db.close();reject(failure||tx.error||Error('Transaktion abgebrochen'))};
 const read=store.get('reports');
 read.onsuccess=()=>{try{result=operation(read.result||[],store)}catch(e){failure=e;tx.abort()}};
 };
 });
}
function readResearch(){return researchTransaction('readonly',rows=>validateReports({schema_version:1,reports:rows}))}
function importResearch(envelope){
 const incoming=validateReports(envelope);
 return researchTransaction('readwrite',(rows,store)=>{
 const merged=mergeReports(rows,incoming);
 if(new Blob([JSON.stringify(merged.reports)]).size>20000000)throw Error('Lokales Archiv überschreitet 20 MB');
 store.put(merged.reports,'reports');return {added:merged.added,duplicates:merged.duplicates,total:merged.reports.length};
 });
}
async function exportResearch(){return {schema_version:1,reports:await readResearch()}}
