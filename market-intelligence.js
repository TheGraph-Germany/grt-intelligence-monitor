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
 const x=r=>30+580*(r.t-start)/span,y=r=>hi===lo?120:210-180*(r.v-lo)/(hi-lo);
 let d='';visible.forEach((r,i)=>{d+=(i&&r.t-visible[i-1].t===r.step?' L':' M')+x(r)+' '+y(r)});
 const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);path.setAttribute('stroke','#a78bfa');path.setAttribute('stroke-width','2');path.setAttribute('fill','none');svg.append(path);
 byId('coverage').textContent=visible.length+' Werte · '+new Date(start).toISOString()+' bis '+new Date(end).toISOString()+' · Min '+lo+' / Max '+hi+' · Filter relativ zum letzten Archivwert';
 detail();
}
function detail(){const r=visible[Number(byId('point').value)];byId('detail').textContent=r?new Date(r.t).toISOString()+' · '+r.v+' · '+r.source:''}
if(typeof document!=='undefined'){
 byId('file').addEventListener('change',async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>10000000)throw Error('Datei zu groß');const a=JSON.parse(await f.text()),groups=parseArchive(a);archive={groups};byId('series').replaceChildren(...Array.from(groups.keys(),k=>new Option(k,k)));byId('quality').textContent=JSON.stringify({sources:a.sources,spot_gaps:a.gaps,derivative_gaps:a.derivative_gaps},null,2)+'\nOpen Interest: keine quantitative Anzeige bei unbestätigten Einheiten.';byId('status').textContent='Archiv lokal geladen; keine Speicherung oder Netzwerkübertragung.';draw()}catch(err){byId('status').textContent='Import abgelehnt: '+err.message}});
 byId('series').addEventListener('change',draw);byId('range').addEventListener('change',draw);byId('point').addEventListener('input',detail);
}
if(typeof module!=='undefined')module.exports={parseArchive};
