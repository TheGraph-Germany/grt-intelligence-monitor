const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');
test.use({viewport:{width:393,height:873},isMobile:true,hasTouch:true});
test('synthetic research archive survives conflicts and offline navigation',async({page,context})=>{
 await page.goto('http://localhost:8765/');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}))});
 await page.getByRole('link',{name:'Research Intelligence – V1.3 Test'}).click();
 await expect(page.locator('#research-status')).toContainText('Lokales Archiv geladen');
 const report={id:'synthetic-1',revision:1,type:'fundamental',report_date:'2026-12-11',title:'SYNTHETIC TEST',body:'# Synthetic heading\n\nSynthetic adoption fixture\n\n| Metric | Value |\n|---|---|\n| Synthetic | 1 |\n\n- Synthetic list\n\n<img src=x onerror=alert(1)>',origin:'synthetic only',sources:[{url:'https://example.com/'}]};
 const upload=async reports=>page.locator('#research-file').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema_version:1,reports}))});
 await upload([report]);await expect(page.locator('#research-status')).toContainText('1 hinzugefügt');
 await upload([report]);await expect(page.locator('#research-status')).toContainText('1 Duplikate');
 await upload([{...report,revision:2},{...report,body:'conflict'}]);await expect(page.locator('#research-status')).toContainText('Versionskonflikt');
 await expect(page.locator('#research-count')).toContainText('1 gespeichert');
 await page.locator('#research-query').fill('missing');await expect(page.locator('#research-count')).toContainText('0 Berichtsversionen');
 await page.locator('#research-query').fill('adoption');await expect(page.locator('#research-count')).toContainText('1 Berichtsversion gefunden');
 await page.locator('#research-results summary').click();
 await expect(page.locator('#research-results h3').first()).toHaveText('Synthetic heading');
 await expect(page.locator('#research-results table td').first()).toHaveText('Synthetic');
 await expect(page.locator('#research-results li')).toHaveText('Synthetic list');
 await expect(page.locator('#research-results img')).toHaveCount(0);
 const pending=page.waitForEvent('download');await page.locator('#research-export').click();const download=await pending;
 expect(download.suggestedFilename()).toMatch(/^grt-research-backup-.*\.json$/);
 const exported=JSON.parse(await fs.readFile(await download.path(),'utf8'));expect(exported.reports[0].body).toBe(report.body);
 await context.setOffline(true);await page.goto('http://localhost:8765/');await page.getByRole('link',{name:'Research Intelligence – V1.3 Test'}).click();
 await expect(page.locator('#research-count')).toContainText('1 gespeichert');
 await page.goto('http://localhost:8765/research-intelligence');await expect(page.locator('#research-count')).toContainText('1 gespeichert');
});

test('direct research entry installs offline shell and hypothesis assessment persists offline',async({page,context})=>{
 // Fresh test context: no previous dashboard navigation or service worker registration.
 await page.goto('http://localhost:8765/research-intelligence.html');
 await expect(page.locator('#research-status')).toContainText('Lokales Archiv geladen');
 await expect(page.locator('#research-offline-status')).toHaveText('Offline-Start vorbereitet.',{timeout:30000});
 expect(await page.evaluate(()=>new URL(navigator.serviceWorker.controller.scriptURL).pathname)).toBe('/sw.js');
 const report={id:'synthetic-h-report',revision:1,type:'fundamental',report_date:'2026-12-11',title:'SYNTHETIC EVIDENCE',body:'Synthetic fixture only',origin:'synthetic test',sources:[]};
 await page.locator('#research-file').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema_version:1,reports:[report]}))});
 await expect(page.locator('#research-status')).toContainText('1 hinzugefügt');
 // Import already refreshes references; avoid racing a second render.
 await page.getByPlaceholder('Überprüfbare Hypothese').fill('Synthetic hypothesis');
 await page.getByRole('button',{name:'Hypothese anlegen'}).click();
 await expect(page.locator('#hypotheses summary'),await page.locator('#hypotheses').innerText()).toContainText('Synthetic hypothesis');
 await page.locator('#hypotheses summary').click();
 await page.locator('#hypotheses details select').first().selectOption('gestützt');
 await page.getByPlaceholder('Begründung der Neubewertung').fill('Synthetic assessment');
 await page.getByRole('button',{name:'Beleg hinzufügen'}).click();
 await page.locator('#hypotheses details select').nth(1).selectOption('0');
 await page.getByPlaceholder('Relevanz des Belegs').fill('Synthetic evidence note');
 await page.getByRole('button',{name:'Bewertung speichern'}).click();
 await expect(page.locator('#hypotheses')).toContainText('Status: gestützt');
 const backup=await page.evaluate(()=>exportResearchBackup());
 expect(backup.hypotheses[0].assessments[0].evidence[0].report_id).toBe(report.id);
 const fresh=await context.browser().newContext();try{
 const p=await fresh.newPage();await p.goto('http://localhost:8765/research-intelligence.html');
 await expect(p.locator('#research-status')).toContainText('Lokales Archiv geladen');
 await p.locator('#research-file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
 await expect(p.locator('#research-status')).toContainText('1 hinzugefügt');
 await expect(p.locator('#hypotheses summary')).toContainText('Synthetic hypothesis');
 expect(await p.evaluate(()=>exportResearchBackup())).toEqual(backup);
 }finally{await fresh.close()}
 await context.setOffline(true);await page.reload();
 await expect(page.locator('#research-offline-status')).toHaveText('Offline-Start vorbereitet.');
 await expect(page.locator('#research-count')).toContainText('1 gespeichert');
 await expect(page.locator('#hypotheses summary')).toContainText('Synthetic hypothesis');
 await page.locator('#hypotheses summary').click();
 await expect(page.locator('#hypotheses')).toContainText('Status: gestützt');
 await expect(page.locator('#hypotheses')).toContainText('Synthetic assessment');
 await expect(page.locator('#hypotheses')).toContainText('Synthetic evidence note');
 expect(await page.evaluate(()=>exportResearchBackup())).toEqual(backup);
 await page.goto('http://localhost:8765/research-intelligence');
 await expect(page.locator('#hypotheses summary')).toContainText('Synthetic hypothesis');
});

test('V1.4 read-only sync preserves local data and clears token',async({page})=>{
 const report={id:'synthetic-sync',revision:1,type:'fundamental',report_date:'2026-12-14',title:'SYNTHETIC SYNC',body:'Synthetic only',origin:'test fixture',sources:[]};
 let mode='ok';
 await page.route('https://grt-research-sync-test.thegraphgermany-eth.workers.dev/v1/reports',async route=>{
 const req=route.request(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization','access-control-allow-methods':'GET, OPTIONS'};
 if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
 expect(req.method()).toBe('GET');expect(req.headers().authorization).toBe('Bearer synthetic-token');
 return route.fulfill({status:mode==='denied'?401:200,headers,json:{schema_version:1,reports:[mode==='conflict'?{...report,body:'conflict'}:report]}});
 });
 await page.goto('http://localhost:8765/research-intelligence.html');
 await expect(page.locator('#research-status')).toContainText('Lokales Archiv geladen');
 const sync=async()=>{await page.locator('#research-sync-token').fill('synthetic-token');await page.locator('#research-sync').click()};
 await sync();await expect(page.locator('#research-status')).toContainText('1 hinzugefügt');
 await expect(page.locator('#research-sync-token')).toHaveValue('');
 await sync();await expect(page.locator('#research-status')).toContainText('1 Duplikate');
 mode='denied';await sync();await expect(page.locator('#research-status')).toContainText('HTTP 401');
 mode='conflict';await sync();await expect(page.locator('#research-status')).toContainText('Versionskonflikt');
 expect((await page.evaluate(()=>exportResearch())).reports).toHaveLength(1);
 await page.reload();await expect(page.locator('#research-count')).toContainText('1 gespeichert');
 await expect(page.locator('#research-sync-token')).toHaveValue('');
});

test('V1.4.3 memory-only session expires and clears on logout or denial',async({page})=>{
 let calls=0,denied=false;
 await page.clock.install();
 await page.route('https://grt-research-sync-test.thegraphgermany-eth.workers.dev/v1/reports',async route=>{
 const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization','access-control-allow-methods':'GET, OPTIONS'};
 if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
 calls++;expect(route.request().headers().authorization).toBe('Bearer synthetic-session-token');
 return route.fulfill({status:denied?401:200,headers,json:{schema_version:1,reports:[]}});
 });
 await page.goto('http://localhost:8765/research-intelligence.html');
 await expect(page.locator('#research-status')).toContainText('Lokales Archiv geladen');
 const start=async(auto=false)=>{await page.locator('#research-session').check();if(auto)await page.locator('#research-auto').check();await page.locator('#research-sync-token').fill('synthetic-session-token');await page.locator('#research-sync').click();await expect(page.locator('#research-sync')).toBeEnabled()};
 await expect(page.locator('#research-session')).not.toBeChecked();
 await start(true);expect(calls).toBe(1);
 await expect(page.locator('#research-session-remaining')).toContainText('Sitzung verbleibend:');
 await expect(page.locator('#research-next-sync')).toContainText('Nächster automatischer Abruf frühestens:');
 await expect(page.locator('header')).toContainText('V1.4.4');
 expect(await page.evaluate(()=>sourceName('https://github.com/graphprotocol/graph-node',null))).toBe('GitHub – graphprotocol/graph-node');
 expect(await page.evaluate(()=>sourceName('https://www.sec.gov/news',null))).toBe('SEC · /news');
 expect(await page.evaluate(()=>sourceName('https://example.com/a','Originaltitel'))).toBe('Originaltitel');
 await expect(page.locator('#research-last-sync')).toContainText('Letzte erfolgreiche');
 await expect(page.locator('#research-sync-token')).toHaveValue('');
 await page.clock.fastForward(300000);await expect.poll(()=>calls).toBe(2);await expect(page.locator('#research-sync')).toBeEnabled();
 await page.clock.fastForward(1800000);await expect(page.locator('#research-session')).not.toBeChecked();
 await expect(page.locator('#research-session-remaining')).toHaveText('Keine aktive Sitzung.');
 await expect(page.locator('#research-next-sync')).toHaveText('Automatischer Abruf deaktiviert.');
 const expiredCalls=calls;await page.locator('#research-sync').click();await expect(page.locator('#research-status')).toContainText('Bitte READER_TOKEN');expect(calls).toBe(expiredCalls);
 await start();await page.locator('#research-session-end').click();await page.locator('#research-sync').click();await expect(page.locator('#research-status')).toContainText('Bitte READER_TOKEN');
 await start();denied=true;await page.locator('#research-sync').click();await expect(page.locator('#research-status')).toContainText('HTTP 401');await expect(page.locator('#research-session')).not.toBeChecked();
 denied=false;await start();await page.reload();await expect(page.locator('#research-status')).toContainText('Lokales Archiv geladen');await expect(page.locator('#research-session')).not.toBeChecked();await page.locator('#research-sync').click();await expect(page.locator('#research-status')).toContainText('Bitte READER_TOKEN');
 expect(await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]))).not.toContain('synthetic-session-token');
});

test('mobile archive wraps long synthetic provenance without truncating data',async({page})=>{
 const origin='Automation synthetic_'+ 'x'.repeat(160)+' / Run synthetic-'+ 'y'.repeat(72);
 const report={id:'synthetic-overflow',revision:1,type:'fundamental',report_date:'2026-12-20',title:'SYNTHETIC WRAP TEST',body:'Synthetic fixture only',origin,sources:[]};
 await page.goto('http://localhost:8765/research-intelligence.html');
 await expect(page.locator('#research-status')).toContainText('Lokales Archiv geladen');
 await page.locator('#research-file').setInputFiles({name:'synthetic-wrap.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema_version:1,reports:[report]}))});
 await expect(page.locator('#research-status')).toContainText('1 hinzugefügt');
 const card=page.locator('#research-results details').first();
 await card.locator('summary').click();
 const provenance=card.locator(':scope > p').first();
 await expect(provenance).toHaveText('Fundamental · Herkunft: '+origin);
 for(const width of [320,393]){
  await page.setViewportSize({width,height:873});
  await expect(provenance).toHaveCSS('overflow-wrap','anywhere');
  expect(await provenance.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  expect(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 }
 expect((await page.evaluate(()=>exportResearchBackup())).reports[0].origin).toBe(origin);
});
