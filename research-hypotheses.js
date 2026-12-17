'use strict';
function validateHypothesis(h){
 const str=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
 if(!h||!str(h.id,200)||!str(h.statement,5000)||!Array.isArray(h.assessments)||h.assessments.length>500)throw Error('Ungültige Hypothese');
 return {id:h.id,statement:h.statement,assessments:h.assessments.map(a=>{
 if(!a||!str(a.reason,10000)||!['offen','gestützt','widerlegt'].includes(a.status)||!Array.isArray(a.evidence)||a.evidence.length>200||typeof a.at!=='string'||!Number.isFinite(Date.parse(a.at)))throw Error('Ungültige Bewertung');
 const evidence=a.evidence.map(e=>{if(!e||!str(e.report_id,200)||!Number.isSafeInteger(e.revision)||e.revision<1||!['support','contradict'].includes(e.direction)||!str(e.note,5000))throw Error('Ungültiger Beleg');return {report_id:e.report_id,revision:e.revision,direction:e.direction,note:e.note}});
 if(a.status==='gestützt'&&!evidence.some(e=>e.direction==='support')||a.status==='widerlegt'&&!evidence.some(e=>e.direction==='contradict'))throw Error('Bewertung benötigt passende Belege');
 return {at:new Date(a.at).toISOString(),status:a.status,reason:a.reason,evidence};
 })};
}
function appendAssessment(h,a,reports){
 const next=validateHypothesis({...h,assessments:[...h.assessments,a]});
 const last=next.assessments.at(-1),prev=next.assessments.at(-2);
 if(prev&&last.at<=prev.at)throw Error('Bewertungszeit muss aufsteigend sein');
 for(const e of last.evidence)if(!reports.some(r=>r.id===e.report_id&&r.revision===e.revision))throw Error('Berichtsversion nicht vorhanden');
 return next;
}
if(typeof module!=='undefined')module.exports={validateHypothesis,appendAssessment};
