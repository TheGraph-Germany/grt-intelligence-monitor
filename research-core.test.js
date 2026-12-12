const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validateReports,mergeReports,searchReports}=require('./research-core');
const fixture={id:'synthetic-test',revision:1,type:'fundamental',report_date:'2026-12-11',title:'SYNTHETIC TEST',body:'Synthetic fixture: adoption',origin:'synthetic test only',sources:[{url:'https://example.com/',title:'Synthetic source'}]};
test('duplicate import and revision preservation',()=>{const r=mergeReports([fixture],[fixture,{...fixture,revision:2}]);assert.equal(r.added,1);assert.equal(r.duplicates,1);assert.equal(r.reports.length,2)});
test('conflicting revision rejected',()=>assert.throws(()=>mergeReports([fixture],[{...fixture,body:'different synthetic text'}]),/Versionskonflikt/));
test('invalid date and unsafe URL rejected',()=>{for(const r of [{...fixture,report_date:'2026-02-30'},{...fixture,sources:[{url:'javascript:alert(1)'}]}])assert.throws(()=>validateReports({schema_version:1,reports:[r]}))});
test('search and filters',()=>{const rows=validateReports({schema_version:1,reports:[fixture]});assert.equal(searchReports(rows,{query:'ADOPTION',type:'fundamental'}).length,1);assert.equal(searchReports(rows,{type:'technical'}).length,0);assert.equal(searchReports(rows,{from:'2026-12-12'}).length,0)});

test('source index preserves revision provenance',()=>{const {indexSources}=require('./research-core');const rows=validateReports({schema_version:1,reports:[fixture,{...fixture,revision:2,sources:[...fixture.sources,...fixture.sources]}]});const sources=indexSources(rows);assert.equal(sources.length,1);assert.equal(sources[0].references.length,2);assert.deepEqual(sources[0].references.map(r=>r.revision),[1,2]);});
