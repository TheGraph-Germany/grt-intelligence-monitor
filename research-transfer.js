'use strict';
const {validateReports}=require('./research-core.js');
function convertReport(input){
 if(!input||typeof input.run_id!=='string'||!input.run_id.trim()||typeof input.automation_id!=='string'||!input.automation_id.trim())throw Error('Originale Lauf- und Aufgaben-ID erforderlich');
 if(input.content_truncated!==false)throw Error('Vollständigkeit des Originalberichts nicht bestätigt');
 return {schema_version:1,reports:validateReports({schema_version:1,reports:[{
 id:input.run_id,revision:input.revision,type:input.type,report_date:input.report_date,title:input.title,body:input.content_text,origin:'Automation '+input.automation_id+' / Run '+input.run_id,sources:input.sources
 }]})};
}

function extractArchive(input){
 if(!input||typeof input.content_text!=='string'||input.is_failure_message!==false)throw Error('Kein bestätigter Bericht');
 const lines=input.content_text.split(/\r?\n/);
 // Accept only the observed paired presentation wrapper, not arbitrary markup.
 if(lines[0]==='<escape>GRT_ARCHIVE_BEGIN'){
 const wrappedEnd=lines.indexOf('GRT_ARCHIVE_END</escape>');
 if(wrappedEnd<1||lines.lastIndexOf('GRT_ARCHIVE_END</escape>')!==wrappedEnd||lines.lastIndexOf('<escape>GRT_ARCHIVE_BEGIN')!==0)throw Error('Archivhülle ungültig');
 lines[0]='GRT_ARCHIVE_BEGIN';lines[wrappedEnd]='GRT_ARCHIVE_END';
 }
 const start=lines.indexOf('GRT_ARCHIVE_BEGIN'),end=lines.indexOf('GRT_ARCHIVE_END');
 if(start!==0||end<=start||lines.lastIndexOf('GRT_ARCHIVE_BEGIN')!==start||lines.lastIndexOf('GRT_ARCHIVE_END')!==end)throw Error('Archivmarkierung ungültig');
 if(lines.slice(start,end+1).join('\n').length>10000)throw Error('Archivblock zu groß');
 const a=JSON.parse(lines.slice(start+1,end).join('\n'));
 if(!a||a.archive_format!==1||a.type!==input.expected_type||a.report_date!==input.expected_date||typeof a.title!=='string'||!a.title.includes('Archivfassung'))throw Error('Archivmetadaten ungültig');
 const envelope=convertReport({run_id:input.run_id,automation_id:input.automation_id,revision:a.revision,type:a.type,report_date:a.report_date,title:a.title,content_text:a.body,content_truncated:false,sources:a.sources});
 envelope.reports[0].origin+=' / Kompakte Archivfassung (keine Originalkopie)';
 return envelope;
}
module.exports={convertReport,extractArchive};
if(require.main===module){
 try{const fs=require('node:fs');const input=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(input.expected_type?extractArchive(input):convertReport(input))+'\n')}
 catch{process.stderr.write('Konvertierung fehlgeschlagen: Eingabe oder Vollständigkeit ungültig.\n');process.exitCode=1}
}
