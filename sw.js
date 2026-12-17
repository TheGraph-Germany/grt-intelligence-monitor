const CACHE='grt-v1.3-dev-research2';
const BASE=new URL(self.registration.scope);
const url=p=>new URL(p,BASE).href;
const ASSETS=['./','index.html','style.css','app.js','market-intelligence.html','market-intelligence.js','research-intelligence.html','research-core.js','research-storage.js','research-ui.js','research-hypotheses.js','research-hypotheses-ui.js','logo.webp','manifest.json','icon-gold-192.png','icon-gold-512.png'];
const clean=async r=>r.redirected?new Response(await r.blob(),{status:r.status,statusText:r.statusText,headers:r.headers}):r;
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);for(const p of ASSETS){const r=await fetch(url(p),{cache:'reload'});if(!r.ok)throw Error(p);await c.put(url(p),await clean(r));}await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('grt-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==BASE.origin)return;
 const route=['research-intelligence','research-intelligence.html'].some(p=>u.pathname===new URL(p,BASE).pathname)?'research-intelligence.html':['market-intelligence','market-intelligence.html'].some(p=>u.pathname===new URL(p,BASE).pathname)?'market-intelligence.html':['','index','index.html'].some(p=>u.pathname===new URL(p,BASE).pathname)?'index.html':null;
 e.respondWith((async()=>{
 const c=await caches.open(CACHE);
 if(e.request.mode==='navigate'&&route){const cached=await c.match(url(route));if(cached)return cached;}
 try{return await fetch(e.request)}catch{const cached=await c.match(e.request);return cached?clean(cached):Response.error()}
 })());
});
