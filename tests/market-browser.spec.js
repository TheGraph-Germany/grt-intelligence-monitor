const {test,expect}=require('@playwright/test');
test.use({viewport:{width:393,height:873},isMobile:true,hasTouch:true});
test('archive persists offline and research database survives',async({page,context})=>{
 await page.goto('http://localhost:8765/index.html');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;await new Promise((resolve,reject)=>{const r=indexedDB.open('grt-intelligence',1);r.onsuccess=()=>{const db=r.result,t=db.transaction('records','readwrite');t.objectStore('records').put({id:'test-sentinel',date:'2026-01-01',title:'Synthetic test'});t.oncomplete=()=>{db.close();resolve()};t.onerror=reject};r.onerror=reject})});
 await page.getByRole('link',{name:'Market Intelligence – V1.2 Test'}).click();
 const a={schema_version:1,records:[{market:'spot',venue:'kraken',pair:'GRT/USD',close:'0.018',timestamp:'2026-12-11T12:00:00+00:00',source:'synthetic test'},{market:'spot',venue:'kraken',pair:'GRT/USD',close:'0.019',timestamp:'2026-12-11T13:00:00+00:00',source:'synthetic test'}],derivatives:[]};
 await page.locator('#file').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(a))});
 await expect(page.locator('#status')).toContainText('Archiv lokal gespeichert');
 await page.reload();await expect(page.locator('#status')).toContainText('Gespeichertes Archiv geladen');
 await page.locator('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 await expect(page.locator('#status')).toContainText('Import nicht abgeschlossen');
 await context.setOffline(true);await page.reload();await expect(page.locator('#status')).toContainText('Gespeichertes Archiv geladen');
 await expect(page.locator('#coverage')).toContainText('2 Werte');
 const saved=await page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('grt-intelligence',1);r.onsuccess=()=>{const db=r.result,q=db.transaction('records').objectStore('records').get('test-sentinel');q.onsuccess=()=>{db.close();resolve(q.result)};q.onerror=reject};r.onerror=reject}));
 expect(saved.title).toBe('Synthetic test');
});

test('server archive load, failed response and cancelled replacement preserve data',async({page})=>{
 const fixture={schema_version:1,records:[{market:'spot',venue:'kraken',pair:'GRT/USD',close:'0.018',timestamp:'2026-12-11T12:00:00+00:00',source:'synthetic test'}],derivatives:[]};
 let mode='ok';
 await page.route('**/historical-archive.json',route=>mode==='error'?route.fulfill({status:503,body:'Unavailable'}):route.fulfill({json:fixture}));
 await page.goto('http://localhost:8765/market-intelligence.html');
 await page.locator('#load-archive').click();
 await expect(page.locator('#status')).toContainText('Serverarchiv lokal gespeichert');
 mode='error';await page.locator('#load-archive').click();
 await expect(page.locator('#status')).toContainText('HTTP 503');
 await expect(page.locator('#coverage')).toContainText('1 Werte');
 mode='ok';fixture.records[0].close='0.025';
 page.once('dialog',d=>d.dismiss());
 await page.locator('#load-archive').click();
 await expect(page.locator('#status')).toContainText('Vorhandenes Archiv unverändert');
 await page.reload();await expect(page.locator('#detail')).toContainText('0.018');
});

test('offline navigation from home supports both HTML and canonical routes',async({page,context})=>{
 await page.goto('http://localhost:8765/');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}))});
 await context.setOffline(true);
 await page.getByRole('link',{name:'Market Intelligence – V1.2 Test'}).click();
 await expect(page.locator('#load-archive')).toBeVisible();
 await page.goto('http://localhost:8765/market-intelligence');
 await expect(page.locator('#load-archive')).toBeVisible();
});
