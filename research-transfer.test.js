'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {convertReport}=require('./research-transfer.js');
const {mergeReports}=require('./research-core.js');
const fixture={run_id:'synthetic-run',automation_id:'synthetic-task',revision:1,type:'technical',report_date:'2026-12-14',title:'Synthetic only',content_text:'  Original\n**Text**\n',content_truncated:false,sources:[{url:'https://example.com/'}]};
test('preserves original text and provenance',()=>{const r=convertReport(fixture).reports[0];assert.equal(r.body,fixture.content_text);assert.equal(r.id,fixture.run_id);assert.equal(r.origin,'Automation synthetic-task / Run synthetic-run');assert.equal(r.sources[0].publication_date,null)});
test('identical retry is duplicate',()=>{const a=convertReport(fixture).reports;assert.equal(mergeReports(a,convertReport(fixture).reports).duplicates,1)});
test('rejects truncated or unconfirmed reports',()=>{for(const v of [true,undefined])assert.throws(()=>convertReport({...fixture,content_truncated:v}))});
test('rejects invalid provenance, date, sources and revision',()=>{for(const patch of [{run_id:''},{automation_id:''},{report_date:'2026-02-30'},{sources:undefined},{sources:[{url:'http://example.com'}]},{revision:0}])assert.throws(()=>convertReport({...fixture,...patch}))});
test('empty source list is preserved without invention',()=>assert.deepEqual(convertReport({...fixture,sources:[]}).reports[0].sources,[]));

const {extractArchive}=require('./research-transfer.js');
const archive={archive_format:1,type:'technical',report_date:'2026-12-14',revision:1,title:'Synthetic Archivfassung',body:'Synthetic only',sources:[]};
const marked=a=>'GRT_ARCHIVE_BEGIN\n'+JSON.stringify(a)+'\nGRT_ARCHIVE_END\n';
const meta={run_id:'synthetic-run',automation_id:'synthetic-task',expected_type:'technical',expected_date:'2026-12-14',is_failure_message:false,content_truncated:true};
test('complete archive survives truncated subsequent analysis',()=>{const r=extractArchive({...meta,content_text:marked(archive)+'Partial analysis'}).reports[0];assert.equal(r.body,archive.body);assert.match(r.origin,/keine Originalkopie/)});
test('rejects missing or ambiguous markers',()=>{for(const content_text of [marked(archive).replace('GRT_ARCHIVE_END',''),marked(archive)+marked(archive),'prefix\n'+marked(archive)])assert.throws(()=>extractArchive({...meta,content_text}))});
test('rejects wrong type, date, format and oversized archive',()=>{for(const patch of [{type:'fundamental'},{report_date:'2026-12-13'},{archive_format:2},{body:'x'.repeat(10001)}])assert.throws(()=>extractArchive({...meta,content_text:marked({...archive,...patch})}))});
test('rejects failed run',()=>assert.throws(()=>extractArchive({...meta,is_failure_message:true,content_text:marked(archive)})));

const wrapped=marked(archive).replace('GRT_ARCHIVE_BEGIN','<escape>GRT_ARCHIVE_BEGIN').replace('GRT_ARCHIVE_END','GRT_ARCHIVE_END</escape>');
test('accepts paired presentation wrapper and preserves archive exactly',()=>assert.deepEqual(extractArchive({...meta,content_text:wrapped+'Partial analysis'}),extractArchive({...meta,content_text:marked(archive)})));
test('rejects incomplete or repeated presentation wrappers',()=>{for(const content_text of [wrapped.replace('</escape>',''),wrapped.replace('<escape>',''),wrapped+wrapped,wrapped+marked(archive),'<other>'+marked(archive)])assert.throws(()=>extractArchive({...meta,content_text}))});
