'use strict';
const hp=document.getElementById('hypotheses');
function hn(parent,tag,text){const n=document.createElement(tag);n.textContent=text;parent.append(n);return n}
async function renderHypotheses(){
 const rows=await readHypotheses(),reports=await readResearch();hp.replaceChildren();
 const statement=hn(hp,'textarea','');statement.placeholder='Überprüfbare Hypothese';
 const create=hn(hp,'button','Hypothese anlegen');const status=hn(hp,'p','');
 create.onclick=async()=>{create.disabled=true;try{await createHypothesis(statement.value);await renderHypotheses()}catch(e){status.textContent=e.message;create.disabled=false}};
 for(const h of rows){
 const d=hn(hp,'details','');hn(d,'summary',h.statement);hn(d,'p','Status: '+(h.assessments.at(-1)?.status||'offen'));
 for(const a of h.assessments){hn(d,'h4',a.at+' · '+a.status);hn(d,'p',a.reason);for(const e of a.evidence){const r=reports.find(r=>r.id===e.report_id&&r.revision===e.revision);hn(d,'p',e.direction+' · '+(r?.title||e.report_id)+' V'+e.revision+' · '+e.note)}}
 const state=hn(d,'select','');for(const s of ['offen','gestützt','widerlegt'])hn(state,'option',s).value=s;
 const reason=hn(d,'textarea','');reason.placeholder='Begründung der Neubewertung';
 const evidence=hn(d,'div','');const selections=[];
 const addEvidence=hn(d,'button','Beleg hinzufügen');addEvidence.onclick=()=>{
 const line=hn(evidence,'div',''),sel=hn(line,'select','');hn(sel,'option','Bericht auswählen').value='';
 reports.forEach((r,i)=>hn(sel,'option',r.report_date+' · '+r.title+' V'+r.revision).value=String(i));
 const direction=hn(line,'select','');hn(direction,'option','Bestätigend').value='support';hn(direction,'option','Widersprechend').value='contradict';
 const note=hn(line,'textarea','');note.placeholder='Relevanz des Belegs';const item={sel,direction,note};selections.push(item);const remove=hn(line,'button','Entfernen');remove.onclick=()=>{selections.splice(selections.indexOf(item),1);line.remove()};
 };
 const save=hn(d,'button','Bewertung speichern'),msg=hn(d,'p','');save.onclick=async()=>{save.disabled=true;try{const ev=selections.map(x=>{if(x.sel.value==='')throw Error('Bericht auswählen');const r=reports[Number(x.sel.value)];return {report_id:r.id,revision:r.revision,direction:x.direction.value,note:x.note.value}});await saveAssessment(h.id,{at:new Date().toISOString(),status:state.value,reason:reason.value,evidence:ev});await renderHypotheses()}catch(e){msg.textContent=e.message;save.disabled=false}};
 }
}
renderHypotheses().catch(e=>{hp.textContent='Hypothesen konnten nicht geladen werden: '+e.message});
document.getElementById('research-file').addEventListener('change',()=>{document.getElementById('hypothesis-refresh').hidden=false});
document.getElementById('hypothesis-refresh').onclick=()=>renderHypotheses().catch(e=>{hp.textContent=e.message});
