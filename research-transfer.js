'use strict';
const {validateReports}=require('./research-core.js');
function convertReport(input){
 if(!input||typeof input.run_id!=='string'||!input.run_id.trim()||typeof input.automation_id!=='string'||!input.automation_id.trim())throw Error('Originale Lauf- und Aufgaben-ID erforderlich');
 if(input.content_truncated!==false)throw Error('Vollständigkeit des Originalberichts nicht bestätigt');
 return {schema_version:1,reports:validateReports({schema_version:1,reports:[{
 id:input.run_id,revision:input.revision,type:input.type,report_date:input.report_date,title:input.title,body:input.content_text,origin:'Automation '+input.automation_id+' / Run '+input.run_id,sources:input.sources
 }]})};
}
module.exports={convertReport};
if(require.main===module){
 try{const fs=require('node:fs');const input=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(convertReport(input))+'\n')}
 catch{process.stderr.write('Konvertierung fehlgeschlagen: Eingabe oder Vollständigkeit ungültig.\n');process.exitCode=1}
}
