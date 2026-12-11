'use strict';
const el=id=>document.getElementById(id);
let reports=[],busy=true;
const status=s=>el('research-status').textContent=s;
const lock=v=>{busy=v;el('research-file').disabled=v;el('research-export').disabled=v};
function add(parent,tag,text){const n=document.createElement(tag);n.textContent=text;parent.append(n);return n}
function sourceName(url,title){if(title)return title;const u=new URL(url),host=u.hostname;if(host==='github.com'&&u.pathname.startsWith('/graphprotocol'))return 'GitHub – The Graph Protokollentwicklung';if(host==='github.com'&&u.pathname.startsWith('/TheGraph-Germany/grt-intelligence-monitor'))return 'GitHub – Intelligence Monitor';return ({'docs.cdp.coinbase.com':'Coinbase – API-Dokumentation','docs.kraken.com':'Kraken – API-Dokumentation','www.okx.com':'OKX','data.binance.vision':'Binance – Datenarchiv','github.com':'GitHub','thegraph.com':'The Graph','forum.thegraph.com':'The Graph Forum'})[host]||host}
function render(){
 const rows=searchReports(reports,{query:el('research-query').value,type:el('research-type').value,from:el('research-from').value,to:el('research-to').value});
 el('research-count').textContent=rows.length+(rows.length===1?' Berichtsversion gefunden':' Berichtsversionen gefunden')+' · '+reports.length+' gespeichert';
 const target=el('research-results');target.replaceChildren();
 for(const r of rows.slice(0,100)){
 const card=document.createElement('details');card.className='card';target.append(card);
 add(card,'summary',r.report_date+' · '+r.title+' · V'+r.revision);
 add(card,'p',r.type+' · Herkunft: '+r.origin);
 const body=add(card,'p',r.body);body.style.whiteSpace='pre-wrap';body.style.overflowWrap='anywhere';
 add(card,'h3','Quellen');if(!r.sources.length)add(card,'p','Keine Quellen angegeben');
 for(const s of r.sources){const a=add(card,'a',sourceName(s.url,s.title));a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';a.style.display='block';a.style.overflowWrap='anywhere';if(s.publication_date)add(card,'small',s.publication_date)}
 }
 if(rows.length>100)add(target,'p','Erste 100 Treffer angezeigt. Bitte Suche eingrenzen.');
 const sources=el('research-sources');sources.replaceChildren();const entries=indexSources(rows);add(sources,'p',entries.length+' Quellen in gefilterten Berichten');for(const s of entries.slice(0,100)){const d=document.createElement('details');sources.append(d);add(d,'summary',sourceName(s.url,s.titles[0])+' · '+s.references.length+(s.references.length===1?' Berichtsversion':' Berichtsversionen'));d.style.overflowWrap='anywhere';const a=add(d,'a',s.url);a.style.overflowWrap='anywhere';a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';for(const r of s.references)add(d,'p',r.date+' · '+r.title+' · V'+r.revision)}if(entries.length>100)add(sources,'p','Erste 100 Quellen angezeigt. Bitte Filter eingrenzen.');
}
async function refresh(){reports=await readResearch();render()}
lock(true);refresh().then(()=>status('Lokales Archiv geladen.')).catch(e=>status('Speicherfehler: '+e.message)).finally(()=>lock(false));
for(const id of ['research-query','research-type','research-from','research-to'])el(id).addEventListener('input',render);
el('research-file').addEventListener('change',async e=>{if(busy)return;lock(true);try{const f=e.target.files[0];if(!f)return;if(f.size>85000000)throw Error('Datei zu groß');const r=await importResearchBackup(JSON.parse(await f.text()));await refresh();await renderHypotheses();status(r.added+' hinzugefügt · '+r.duplicates+' Duplikate · '+r.total+' gespeichert')}catch(err){status('Import fehlgeschlagen: '+err.message)}finally{e.target.value='';lock(false)}});
el('research-export').addEventListener('click',async()=>{if(busy)return;lock(true);try{const a=await exportResearchBackup();const url=URL.createObjectURL(new Blob([JSON.stringify(a,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='grt-research-backup-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Export vorbereitet.')}catch(e){status('Export fehlgeschlagen: '+e.message)}finally{lock(false)}});
