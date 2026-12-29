import test from 'node:test'
import assert from 'node:assert/strict'
import {receipt,receiver} from '../dist/receiver.mjs'

test('link actions show the actual host and use HTTPS for bare domains',()=>{
  const link=receipt('  example.org/path?a=1&b=2#part  ')
  assert.equal(link.label,'Open link')
  assert.equal(link.href,'https://example.org/path?a=1&b=2#part')
  assert.match(link.detail,/example\.org/)
  assert.match(receipt('http://Example.org:8080/').detail,/Unencrypted.*example\.org:8080/)
  assert.match(receipt('https://例子.测试/').detail,/xn--/)
})

test('malformed or ambiguous addresses never get a launch action',()=>{
  for(const text of ['javascript:alert(1)','data:text/html,x','file:///secret','intent://abc',
    'https://safe.com@evil.com','https://user:pass@evil.com','https://a.com\\@evil.com',
    'https://foo.org/a\u202eb','https:///example.com','https://','mailto:a@example.com',
    'a?bcc=leak@example.com','a%0ab@example.com','a,b@example.com','<script>alert(1)</script>',
    'tel:*123#','tel:123456789;ext=22','91,0','10,181','2026-01-12']){
    assert.equal(receipt(text).href,undefined,text)
  }
})

test('email, dial and map actions are restricted to the displayed item',()=>{
  assert.equal(receipt('dev+demo@example.org').href,'mailto:dev%2Bdemo@example.org')
  assert.equal(receipt('+91 (98765) 12345').href,'tel:+919876512345')
  assert.equal(receipt('tel:123456789').href,'tel:123456789')
  const location=receipt('-12.345, 77.65')
  assert.equal(location.label,'Open Maps')
  assert.equal(new URL(location.href).searchParams.get('query'),'-12.345,77.65')
  assert.match(location.detail,/Google Maps/)
})

test('ordinary text, numeric strings, emoji and calendar data stay passive',()=>{
  for(const value of ['Hello World','00123456789','🌱','BEGIN:VEVENT\nEND:VEVENT']){
    assert.equal(receipt(value).href,undefined)
    assert.equal(receipt(value).copy,'Copy')
  }
  assert.equal(receipt('const a = 4').copy,'Copy code')
})

function fixture(t,share=true){
  const nodes={},opened=[],copied=[],shared=[]
  const $=id=>nodes[id]??={setAttribute(){},classList:{toggle(){}}}
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  const nav={clipboard:{writeText:async value=>copied.push(value)}}
  if(share)nav.share=async value=>shared.push(value)
  Object.defineProperty(globalThis,'navigator',{value:nav,configurable:true})
  t.after(()=>original?Object.defineProperty(globalThis,'navigator',original):delete globalThis.navigator)
  const ui=receiver($,url=>opened.push(url))
  return {$,ui,opened,copied,shared,nav}
}

test('only explicit taps launch, copy or share and preserve the full text',async t=>{
  const {$,ui,opened,copied,shared}=fixture(t)
  const value='  https://example.org/?q=Test#Part\n'
  ui.display(value)
  assert.equal($('message').textContent,value)
  assert.equal(opened.length+copied.length+shared.length,0)
  await $('copyMessage').onclick()
  await $('shareMessage').onclick()
  assert.deepEqual(copied,[value])
  assert.deepEqual(shared,[{text:value}])
  assert.deepEqual(opened,[])
  const launch=$('useMessage').onclick
  launch()
  ui.clear()
  launch()
  assert.deepEqual(opened,[value.trim()])
  assert.equal($('message').textContent,'')
  assert.equal($('destination').textContent,'')
  assert.equal($('receivedCard').hidden,true)
})

test('subsequent receipts discard previous actions and keep code literal',async t=>{
  const {$,ui,copied}=fixture(t,false)
  ui.display('example.org')
  const value='<img src=x onerror=alert(1)>\n  ಕನ್ನಡ 🌱  '
  ui.display(value)
  assert.equal($('message').textContent,value)
  assert.equal($('useMessage').hidden,true)
  assert.equal($('useMessage').onclick,null)
  assert.equal($('shareMessage').hidden,true)
  assert.equal($('copyMessage').textContent,'Copy code')
  await $('copyMessage').onclick()
  assert.deepEqual(copied,[value])
})

test('dismissed actions cannot overwrite feedback on the next receipt',async t=>{
  const {$,ui,nav}=fixture(t)
  ui.display('one')
  nav.share=async()=>{throw Object.assign(Error(),{name:'AbortError'})}
  await $('shareMessage').onclick()
  assert.equal($('notice').textContent,'')
  const pending=$('copyMessage').onclick()
  ui.display('two')
  await pending
  assert.equal($('notice').textContent,'')
})
