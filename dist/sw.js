const version='airbeep-17-nearby1'
const assets=['./','./nearby','./nearby.css','./nearby.mjs','./discovery.mjs','./about','./about.css','./about.mjs','./app.mjs?v=17','./studio.css','./polish.css','./native.css','./hub.css','./hub.mjs','./bankai.mjs','./bankai-voice.mjs','./playback.mjs','./studio.mjs','./screen.css','./style.css','./audio.mjs','./signal.mjs','./long-code.mjs','./chime.mjs','./tones.mjs','./fast.mjs','./diagnose.mjs',
  './pair','./pair.mjs','./pair-code.mjs','./compact.mjs','./composer.mjs','./content.mjs','./receiver.mjs',
  './sound-studio.mjs','./sound-studio.css',
  './demo','./demo.css','./demo.mjs','./demo-engine.mjs','./demo-worker.mjs','./demo-wave.mjs',
  './lab','./lab.css','./lab.mjs','./lab-engine.mjs','./lab-worker.mjs','./lab-plot.mjs',
  './recovery.mjs','./packet.mjs','./transfer.mjs','./preferences.mjs','./offline.mjs',
  './troubleshoot.mjs','./rescue.mjs','./rescue.css',
  './continuation.mjs','./dialogue.mjs',
  './desk','./desk.mjs','./session.mjs','./app.webmanifest','./icon-192.png','./icon-512.png','./icon-mask.png']
const urls=assets.map(path=>new URL(path,self.registration.scope).href)
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version)
  const files=await Promise.all(urls.map(async url=>{
    const source=new URL(url)
    source.searchParams.set('build',version)
    const response=await fetch(source.href,{cache:'no-store',redirect:'error'})
    if(url===urls[0]&&!(await response.clone().text()).includes('<small>v17</small>'))throw Error('Stale home page')
    const type=response.headers.get('content-type')||''
    if(!response.ok || (url.includes('.mjs')&&!/javascript/i.test(type)))throw Error('Incomplete offline copy')
    return response
  }))
  await Promise.all(files.map((response,i)=>cache.put(urls[i],response)))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()){
    if(key.startsWith('airbeep-') && key!==version)await caches.delete(key)
  }
  await self.clients.claim()
})()))
self.addEventListener('message',event=>{
  if(event.data!=='check-files')return
  event.waitUntil((async()=>{
    const cache=await caches.open(version)
    const files=await Promise.all(urls.map(url=>cache.match(url)))
    event.ports[0].postMessage(files.every(Boolean)?version:false)
  })())
})
self.addEventListener('fetch',event=>{
  if(event.request.method==='POST' && event.request.url===new URL('share-in',self.registration.scope).href){
    event.respondWith((async()=>{
      const target=new URL(self.registration.scope)
      try{
        const form=await event.request.formData()
        const value=form.get('url')||form.get('text')||form.get('title')
        target.hash=typeof value==='string'&&value.length&&value.length<=8192?'draft='+encodeURIComponent(value):'paste'
      }catch{target.hash='paste'}
      return Response.redirect(target.href,303)
    })())
    return
  }
  if(event.request.method!=='GET')return
  const url=new URL(event.request.url)
  const root=new URL(self.registration.scope)
  if(url.origin!==root.origin)return
  const key=event.request.mode==='navigate' && (url.pathname===root.pathname || url.pathname===root.pathname+'index.html')?root.href:url.href
  if(!urls.includes(key))return
  event.respondWith((async()=>{
    const cache=await caches.open(version)
    return (await cache.match(key))||fetch(event.request)
  })())
})

