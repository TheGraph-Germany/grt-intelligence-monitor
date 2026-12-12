'use strict';
const byId=id=>document.getElementById(id);
let archive=null, visible=[];
function parseArchive(a){
 if(!a||a.schema_version!==1||!Array.isArray(a.records)||!Array.isArray(a.derivatives)||a.records.length+a.derivatives.length>20000)throw Error('Unbekanntes oder zu großes Archiv');
 const groups=new Map(), seen=new Set();
 for(const r of [...a.records,...a.derivatives]){
  const spot=r.market==='spot', funding=r.metric==='funding';
  if(!spot&&!funding)continue;
  if(!['coinbase','kraken','okx'].includes(r.venue)||!(spot?['GRT/USD','GRT/USDT'].includes(r.pair):r.pair==='GRT-USDT-SWAP'&&r.unit==='fraction'))throw Error('Unbekannte Datenreihe');
  const raw=spot?r.close:r.value,t=Date.parse(r.timestamp),v=Number(raw)*(funding?100:1);
  if(typeof raw!=='string'||!raw.trim()||!Number.isFinite(t)||!Number.isFinite(v)||(spot&&v<=0)||!r.timestamp.endsWith('+00:00'))throw Error('Ungültiger Messwert oder UTC-Zeitstempel');
  const key=r.venue+' · '+r.pair+' · '+(spot?'Schlusskurs':'Funding %'),id=key+'|'+t;
  if(seen.has(id))throw Error('Doppelter Messpunkt');seen.add(id);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({t,v,source:r.source,step:spot?3600000:28800000});
 }
 for(const rows of groups.values())rows.sort((a,b)=>a.t-b.t);
 return groups;
}
function draw(){
 const rows=archive?.groups.get(byId('series').value)||[], days=Number(byId('range').value),end=rows.at(-1)?.t;
 visible=rows.filter(r=>!days||r.t>=end-days*86400000);
 const svg=byId('chart');svg.replaceChildren();
 byId('point').max=Math.max(0,visible.length-1);byId('point').value=Math.max(0,visible.length-1);
 if(!visible.length){byId('coverage').textContent='Keine Daten im Zeitraum';byId('detail').textContent='';return}
 const lo=Math.min(...visible.map(r=>r.v)),hi=Math.max(...visible.map(r=>r.v)),start=visible[0].t,span=end-start||1;
 const x=r=>100+510*(r.t-start)/span,y=r=>hi===lo?120:210-180*(r.v-lo)/(hi-lo);
 const element=(tag,attrs,content)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(content!==undefined)e.textContent=content;svg.append(e);return e};
 const funding=byId('series').value.endsWith('Funding %');
 const fmt=v=>new Intl.NumberFormat('de-DE',{maximumSignificantDigits:6}).format(v)+(funding?' %':byId('series').value.includes('GRT/USDT')?' USDT':' USD');
 for(let i=0;i<=(hi===lo?0:4);i++){const v=lo+(hi-lo)*i/4,yy=y({v});element('line',{x1:100,x2:610,y1:yy,y2:yy,stroke:'#777','stroke-opacity':'.35'});element('text',{x:94,y:yy+5,'text-anchor':'end',fill:'currentColor','font-size':15},fmt(v))}
 const stamp=t=>new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'UTC'}).format(t);
 element('text',{x:100,y:233,fill:'currentColor','font-size':14},stamp(start)+' UTC');
 if(end!==start)element('text',{x:610,y:233,'text-anchor':'end',fill:'currentColor','font-size':14},stamp(end)+' UTC');
 let d='';visible.forEach((r,i)=>{d+=(i&&r.t-visible[i-1].t===r.step?' L':' M')+x(r)+' '+y(r)});
 const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);path.setAttribute('stroke','#a78bfa');path.setAttribute('stroke-width','2');path.setAttribute('fill','none');svg.append(path);
 visible.forEach((r,i)=>{if((!i||r.t-visible[i-1].t!==r.step)&&(i===visible.length-1||visible[i+1].t-r.t!==r.step))element('circle',{cx:x(r),cy:y(r),r:3,fill:'#a78bfa'})});
 const change=funding?'': ' · Kursentwicklung '+new Intl.NumberFormat('de-DE',{style:'percent',maximumFractionDigits:2,signDisplay:'always'}).format(visible.at(-1).v/visible[0].v-1);
 byId('coverage').textContent=visible.length+' Werte · '+stamp(start)+' bis '+stamp(end)+' UTC · Min '+fmt(lo)+' / Max '+fmt(hi)+change+' · Filter relativ zum letzten Archivwert';
 detail();
}
function detail(){const r=visible[Number(byId('point').value)];byId('detail').textContent=r?new Date(r.t).toISOString()+' · '+r.v+' · '+r.source:''}
// Separate database; never open or migrate the V1.0 research database.
function storage(mode, operation){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('grt-market-intelligence',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('archives');
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result;
   try{
    const tx=db.transaction('archives',mode), q=operation(tx.objectStore('archives'));
    tx.oncomplete=()=>{db.close();resolve(q.result)};
    tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||q.error)};
   }catch(e){db.close();reject(e)}
  };
 });
}
function displayArchive(a){
 const groups=parseArchive(a);
 if(!groups.size)throw Error('Keine darstellbaren Daten');
 archive={groups};
 byId('series').replaceChildren(...Array.from(groups.keys(),k=>new Option(k,k)));
 const quality=byId('quality');quality.replaceChildren();
 const add=(parent,tag,value)=>{const el=document.createElement(tag);el.textContent=value;parent.append(el);return el};
 add(quality,'p','Qualitätsangaben laut importiertem Archiv; keine unabhängige Prüfung der Quellen.');
 for(const s of Array.isArray(a.sources)?a.sources:[]){
  if(!s||typeof s!=='object')continue;
  const section=document.createElement('section');section.className='card';quality.append(section);
  add(section,'h3',String(s.venue??'Unbekannt').toUpperCase()+' · '+String(s.pair??'')+' · '+({spot_ohlcv:'Kursdaten',funding:'Funding Rate',aggregate_oi:'Open Interest'}[s.metric]??String(s.metric??'')));
  const count=v=>Number.isSafeInteger(v)&&v>=0?String(v):'Nicht angegeben';
  add(section,'p','Akzeptiert: '+count(s.accepted)+' · Abgewiesen: '+count(s.rejected)+' · Unvollständig: '+count(s.incomplete));
  add(section,'p',s.status==='unit_unverified'?'Einheiten nicht bestätigt – keine quantitative Anzeige.':s.status==='validated_sample'?'Stichprobe validiert (Archivangabe).':'Quellenstatus: '+String(s.status??'Unbekannt'));
  try{const u=new URL(s.source);if(u.protocol==='https:'){const link=add(section,'a','Quelle: '+u.hostname);link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';}}catch{}
 }
 for(const [label,rows] of [['Spot-Datenlücken',a.gaps],['Derivate-Abweichungen',a.derivative_gaps]]){
  add(quality,'p',label+': '+(Array.isArray(rows)?rows.length:'Nicht angegeben'));
 }
 add(quality,'p','Open Interest: keine quantitative Anzeige bei unbestätigten Einheiten.');
 const raw=document.createElement('details');quality.append(raw);add(raw,'summary','Technische Archivdetails');const pre=add(raw,'pre',JSON.stringify({sources:a.sources,spot_gaps:a.gaps,derivative_gaps:a.derivative_gaps},null,2));pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';
 draw();
}
if(typeof document!=='undefined'){
 let busy=true;
 const file=byId('file'), load=byId('load-archive');
 const lock=v=>{busy=v;file.disabled=v;if(load)load.disabled=v};lock(true);
 storage('readonly',s=>s.get('current')).then(a=>{if(a){displayArchive(a);byId('status').textContent='Gespeichertes Archiv geladen (lokal).'}}).catch(e=>{byId('status').textContent='Lokaler Speicher nicht verfügbar: '+e.message}).finally(()=>{lock(false)});
 file.addEventListener('change',async e=>{
  if(busy)return;lock(true);
  try{
   const f=e.target.files[0];if(!f)return;
   if(f.size>10000000)throw Error('Datei zu groß');
   const a=JSON.parse(await f.text());if(!parseArchive(a).size)throw Error('Keine darstellbaren Daten');
   const old=await storage('readonly',s=>s.get('current'));
   if(old&&!window.confirm('Das bisherige Marktarchiv durch diese Datei ersetzen? Die Forschungsdaten bleiben unverändert.'))return;
   await storage('readwrite',s=>s.put(a,'current'));
   displayArchive(a);byId('status').textContent='Archiv lokal gespeichert. Keine Netzwerkübertragung.';
  }catch(err){byId('status').textContent='Import nicht abgeschlossen: '+err.message}
  finally{lock(false);file.value=''}
 });
 if(load)load.addEventListener('click',async()=>{
  if(busy)return;lock(true);
  try{
   byId('status').textContent='Historisches Serverarchiv wird geladen …';
   const response=await fetch('./historical-archive.json',{cache:'no-store',signal:AbortSignal.timeout(20000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   const blob=await response.blob();if(blob.size>10000000)throw Error('Datei zu groß');
   const a=JSON.parse(await blob.text());if(!parseArchive(a).size)throw Error('Keine darstellbaren Daten');
   const old=await storage('readonly',s=>s.get('current'));
   if(old&&!window.confirm('Das bisherige Marktarchiv durch das Serverarchiv ersetzen?')){byId('status').textContent='Vorhandenes Archiv unverändert.';return}
   await storage('readwrite',s=>s.put(a,'current'));displayArchive(a);
   byId('status').textContent='Serverarchiv lokal gespeichert. Stand siehe Datenreihe.';
  }catch(e){byId('status').textContent='Serverarchiv nicht geladen: '+e.message}
  finally{lock(false)}
 });
 byId('series').addEventListener('change',draw);byId('range').addEventListener('change',draw);byId('point').addEventListener('input',detail);
}
if(typeof module!=='undefined')module.exports={parseArchive};
