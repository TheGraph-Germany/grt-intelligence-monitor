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

function hypothesisTransaction(mode,operation){
 return new Promise((resolve,reject)=>{
 const req=indexedDB.open('grt-research-v13',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('archive');
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{
 const db=req.result,tx=db.transaction('archive',mode),store=tx.objectStore('archive');let result,failure;
 tx.oncomplete=()=>{db.close();resolve(result)};
 tx.onabort=()=>{db.close();reject(failure||tx.error||Error('Transaktion abgebrochen'))};
 const h=store.get('hypotheses'),r=store.get('reports');
 r.onsuccess=()=>{try{result=operation((h.result||[]).map(validateHypothesis),r.result||[],store)}catch(e){failure=e;tx.abort()}};
 };
 });
}
function readHypotheses(){return hypothesisTransaction('readonly',rows=>rows)}
function createHypothesis(statement){
 return hypothesisTransaction('readwrite',(rows,reports,store)=>{
 if(rows.length>=500)throw Error('Hypothesengrenze erreicht');
 const h=validateHypothesis({id:crypto.randomUUID(),statement,assessments:[]});
 store.put([...rows,h],'hypotheses');return h;
 });
}
function saveAssessment(id,assessment){
 return hypothesisTransaction('readwrite',(rows,reports,store)=>{
 const i=rows.findIndex(h=>h.id===id);if(i<0)throw Error('Hypothese nicht vorhanden');
 rows[i]=appendAssessment(rows[i],assessment,reports);
 if(new Blob([JSON.stringify(rows)]).size>20000000)throw Error('Hypothesenarchiv überschreitet 20 MB');
 store.put(rows,'hypotheses');return rows[i];
 });
}

function exportResearchBackup(){return hypothesisTransaction('readonly',(hypotheses,reports)=>({schema_version:1,reports:validateReports({schema_version:1,reports}),hypotheses}));}
