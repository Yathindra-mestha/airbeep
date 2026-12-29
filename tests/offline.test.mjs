import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const base='https://airbeep.invalid/'
const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url))
test('offline cache installs complete app and serves both pages with network off',async()=>{
  const files=new Map(),handlers={}
  let online=true
  const cache={put:(key,value)=>files.set(key,value),match:key=>files.get(key)}
  const context={URL,Response, self:{skipWaiting:async()=>{},registration:{scope:base},clients:{claim(){}},addEventListener:(name,f)=>handlers[name]=f},
    caches:{open:async()=>cache,keys:async()=>[]},
    fetch:async url=>{
      assert.ok(online)
      assert.equal(new URL(url).searchParams.get('build'),'airbeep-17-nearby1')
      const path=new URL(url).pathname.slice(1)
      assert.notEqual(path,'desk.html','hosting redirects desk.html, so cache the final URL')
      const name=['nearby','desk','pair','demo','lab','about'].includes(path)?path+'.html':path||'index.html'
      return new Response(read(name),{headers:{'content-type':name.endsWith('mjs')?'text/javascript':'application/octet-stream'}})
    }}
  vm.runInNewContext(read('sw.js').toString(),context)
  const invoke=(name,extra={})=>new Promise(resolve=>handlers[name]({waitUntil:resolve,respondWith:resolve,...extra}))
  await invoke('install')
  await invoke('activate')
  online=false
  for(const [fields,expected] of [[{text:'A & B + 🌊 #1'},'A & B + 🌊 #1'],[{url:'https://example.org/?a=1&b=2',title:'test'},'https://example.org/?a=1&b=2'],[{},null]]){
    const redirect=await invoke('fetch',{request:new Request(base+'share-in',{method:'POST',body:new URLSearchParams(fields)})})
    assert.equal(redirect.status,303)
    const dest=new URL(redirect.headers.get('location'))
    assert.equal(dest.search,'')
    assert.equal(dest.hash,expected?'#draft='+encodeURIComponent(expected):'#paste')
  }
  const cached=await invoke('fetch',{request:{url:base,method:'GET',mode:'navigate'}})
  assert.match(await cached.clone().text(),/Sound Studio/)
  assert.ok(files.has(base+'sound-studio.mjs'))
  assert.ok(files.has(base+'sound-studio.css'))
  for(const path of ['rescue.css','rescue.mjs','troubleshoot.mjs'])assert.ok(files.has(base+path))
  assert.match(await files.get(base+"about").clone().text(),/Inside a transmission/)
  const demo=await invoke('fetch',{request:{url:base+'demo',method:'GET',mode:'navigate'}})
  assert.match(await demo.clone().text(),/Single-device demo/)
  assert.ok(files.has(base+'demo-worker.mjs'))
  const lab=await invoke('fetch',{request:{url:base+'lab',method:'GET',mode:'navigate'}})
  assert.match(await lab.clone().text(),/Airbeep Lab/)
  assert.ok(files.has(base+'lab-worker.mjs'))
  for(const [url,file] of files){
    if(!/\.mjs|html|css|\/(desk|demo|lab|about)$/.test(url)&&url!==base)continue
    const source=await file.clone().text()
    for(const [,path] of source.matchAll(/(?:from |href=|src=|url\()['"]([.][^"']+)['"]/g)){
      assert.ok(files.has(new URL(path,url).href),'missing '+path)
    }
  }
  let status
  await invoke('message',{data:'check-files',ports:[{postMessage:v=>status=v}]})
  assert.equal(status,'airbeep-17-nearby1')
  files.delete(base+'transfer.mjs')
  await invoke('message',{data:'check-files',ports:[{postMessage:v=>status=v}]})
  assert.equal(status,false)
})
test('installed app icons have the declared PNG dimensions',()=>{
  for(const icon of JSON.parse(read('app.webmanifest')).icons){
    const bytes=read(icon.src)
    assert.equal(bytes.toString('ascii',1,4),'PNG')
    assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes)
  }
})


