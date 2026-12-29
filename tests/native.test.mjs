import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openDraft,offline} from '../dist/offline.mjs'
import {readFileSync} from 'node:fs'
test('installed app registers offline POST share target and shortcuts',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../dist/app.webmanifest',import.meta.url)))
  assert.equal(manifest.share_target.method,'POST')
  assert.equal(manifest.share_target.action,'./share-in')
  assert.equal(manifest.shortcuts[0].url,'./#write')
})
function fixture(hash=''){
  const nodes={},store=new Map(),listeners={}
  const $=id=>nodes[id]??={classList:{toggle(){}},dataset:{},children:[],replaceChildren(){},value:''}
  const location={hash,pathname:'/',reload(){location.reloaded=true}}
  globalThis.window={location,history:{replaceState(){location.hash=''}},
    sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    addEventListener:(name,fn)=>listeners[name]=fn}
  globalThis.document={createElement:()=>({})}
  globalThis.matchMedia=()=>({matches:false})
  return {$,store,listeners,location}
}
test('shared text is editable and fragment is cleared',()=>{
  const text='a + # & 🐚\n新'
  const {$,location}=fixture('#draft='+encodeURIComponent(text))
  let opens=0
  openDraft($,()=>opens++)
  assert.equal($('text').value,text)
  assert.equal(location.hash,'')
  openDraft($,()=>opens++)
  assert.equal(opens,1)
})
test('bad share shows a paste fallback',()=>{
  const {$}=fixture('#draft=%ZZ')
  openDraft($,()=>{})
  assert.equal($('text').value,'')
  assert.match($('draftFeedback').textContent,/Paste/)
})
test('updates defer reload, guard blocked storage and restore the draft once',async()=>{
  const {$,store,location,listeners}=fixture()
  const worker={postMessage(_,ports){ports[0].postMessage('airbeep-next');ports[0].close()}}
  const registration={active:worker,addEventListener(){}}
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{controller:worker,ready:Promise.resolve(registration),register:async()=>registration,addEventListener(){}}}})
  await offline($,()=>{})
  assert.equal($('upgrade').textContent,'Apply update')
  assert.ok(!location.reloaded)
  const storage=window.sessionStorage
  $('text').value='  🌊  '
  window.sessionStorage={setItem(){throw Error()}}
  await $('upgrade').onclick()
  assert.ok(!location.reloaded)
  window.sessionStorage=storage
  await $('upgrade').onclick()
  assert.equal(location.reloaded,true)
  $('text').value=''
  openDraft($,()=>{})
  assert.equal($('text').value,'  🌊  ')
  assert.equal(store.size,0)
  listeners.beforeinstallprompt({preventDefault(){},prompt(){},userChoice:Promise.resolve({outcome:'accepted'})})
  assert.equal($('install').hidden,false)
  await $('install').onclick()
  assert.equal($('install').hidden,true)
})
