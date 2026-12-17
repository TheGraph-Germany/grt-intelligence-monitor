'use strict';
function validateReports(a){
 if(!a||a.schema_version!==1||!Array.isArray(a.reports)||a.reports.length>2000)throw Error('Ungültiges Berichtsarchiv');
 const str=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 return a.reports.map(r=>{
 if(!r||!str(r.id,200)||!Number.isSafeInteger(r.revision)||r.revision<1||!['fundamental','technical'].includes(r.type)||!date(r.report_date)||!str(r.title,500)||!str(r.body,200000)||!str(r.origin,2000)||!Array.isArray(r.sources)||r.sources.length>200)throw Error('Ungültiger Bericht');
 const sources=r.sources.map(s=>{if(!s||!str(s.url,4000))throw Error('Ungültige Quelle');const u=new URL(s.url);if(u.protocol!=='https:'||u.username||u.password)throw Error('Nur HTTPS-Quellen ohne Zugangsdaten');if(s.publication_date!=null&&!date(s.publication_date))throw Error('Ungültiges Quellendatum');if(s.title!=null&&!str(s.title,500))throw Error('Ungültiger Quellentitel');return {url:s.url,title:s.title??null,publication_date:s.publication_date??null}});
 return {id:r.id,revision:r.revision,type:r.type,report_date:r.report_date,title:r.title,body:r.body,origin:r.origin,sources};
 });
}
function mergeReports(existing,incoming){
 const rows=validateReports({schema_version:1,reports:existing}), fresh=validateReports({schema_version:1,reports:incoming});
 const map=new Map();let added=0,duplicates=0;
 for(const [batch,isNew] of [[rows,false],[fresh,true]])for(const r of batch){
 const key=JSON.stringify([r.id,r.revision]),old=map.get(key);
 if(old){if(JSON.stringify(old)!==JSON.stringify(r))throw Error('Versionskonflikt: '+r.id);if(isNew)duplicates++;}
 else{map.set(key,r);if(isNew)added++;}
 }
 if(map.size>2000)throw Error('Archivgrenze erreicht');
 return {reports:[...map.values()],added,duplicates};
}
function searchReports(rows,{query='',type='',from='',to=''}={}){
 const q=query.trim().toLocaleLowerCase('de');
 return rows.filter(r=>(!type||r.type===type)&&(!from||r.report_date>=from)&&(!to||r.report_date<=to)&&(!q||[r.title,r.body,r.origin,...r.sources.flatMap(s=>[s.url,s.title||''])].some(s=>s.toLocaleLowerCase('de').includes(q)))).sort((a,b)=>b.report_date.localeCompare(a.report_date)||b.revision-a.revision);
}
function indexSources(rows){
 const map=new Map();
 for(const r of rows)for(const s of r.sources){
 const key=new URL(s.url).href;
 if(!map.has(key))map.set(key,{url:key,titles:[],references:[]});
 const entry=map.get(key);
 if(s.title&&!entry.titles.includes(s.title))entry.titles.push(s.title);
 if(!entry.references.some(x=>x.id===r.id&&x.revision===r.revision))entry.references.push({id:r.id,revision:r.revision,date:r.report_date,title:r.title,type:r.type});
 }
 return [...map.values()].sort((a,b)=>b.references.length-a.references.length||a.url.localeCompare(b.url));
}
if(typeof module!=='undefined')module.exports={validateReports,mergeReports,searchReports,indexSources};
