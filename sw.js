const prefix='pianonote-'+self.registration.scope+'-'
const version=prefix+'rhythm-coach-01'
const base=self.registration.scope
const files=['index.html', 'rhythm.js', 'piano.js', 'fingering.js', 'library.css', 'covers.css', 'vexflow.js', 'practice.js', 'midi.js', 'library.js', 'jsQR.js', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(version)
 await Promise.all(files.map(async f=>{
  const u=new URL(f,base).href, r=await fetch(u,{cache:'reload',credentials:'same-origin',redirect:'error'})
  if(!r.ok||(!f.endsWith('html')&&r.headers.get('content-type')?.includes('text/html')))throw new Error('Resource unavailable')
  await cache.put(u,r)
 }))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const old=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==version)
 await Promise.all(old.map(k=>caches.delete(k)))
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url)
 if(req.method!=='GET'||!u.href.startsWith(base))return
 const file=u.pathname.slice(new URL(base).pathname.length)||'index.html'
 if(['beyer.json','czerny.json'].includes(file)){
  e.respondWith((async()=>{
   const cache=await caches.open(version)
   const hit=await cache.match(req)
   if(hit)return hit
   const response=await fetch(req,{cache:'reload'})
   if(response.ok&&response.headers.get('content-type')?.includes('json')){
    try{await cache.put(req,response.clone())}catch{}
   }
   return response
  })())
  return
 }
 if(!files.includes(file))return
 e.respondWith((async()=>{
  const cache=await caches.open(version),cached=await cache.match(new URL(file,base).href)
  if(req.mode==='navigate'){
   try{const res=await fetch(req);if(res.status>=500&&cached)return cached;return res}
   catch(err){if(cached)return cached;throw err}
  }
  return cached||fetch(req)
 })())
})
