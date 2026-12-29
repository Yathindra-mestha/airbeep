import test from 'node:test'
import assert from 'node:assert/strict'
import {run,link,profiles} from './channel.mjs'
import {silentCheck} from '../dist/diagnose.mjs'
import {prepare,duration,pack,unpack} from '../dist/packet.mjs'
import {compact,expand} from '../dist/compact.mjs'
import {createCode,importCode,openPacket,seal} from '../dist/pair-code.mjs'
for(const style of ['soft','fast','gentle','original'])test('silent diagnostic '+style,()=>silentCheck(style))
for(const name of ['quiet','fan','start','desk','clean','gaps']){
  test('Fast recovery '+name,()=>{
    for(const text of [link,'Hello World','OK']){
      assert.equal(run({text,id:4733},'fast',profiles[name]),'signal verified')
    }
  })
}
for(const rate of [16000,44100,48000]){
  test('full Fast frame range '+rate,()=>{
    for(const n of [1,6,12,17,25,33,41,49,57,65,72,73,102,103,127]){
      const text=Array.from({length:n},(_,i)=>String.fromCharCode(33+(i*37)%87)).join('')
      assert.ok(duration(prepare(text).content.length,'fast')<1)
      assert.equal(run({text,id:n},'fast',profiles.clean,48000,rate,n),'signal verified')
    }
  })
}
test('URL, decimal groups, repetition and arbitrary bytes',()=>{
  for(const text of [link,'https://www.example.com/Ab_C?key=0%2B1&k=2#Top','ftp://X.io/path','00001'.repeat(90),'字'.repeat(300),'aBc:ABC!?=.#@_-$+&/']){
    const packet={text,id:34}
    assert.deepEqual(unpack(pack(packet)),packet)
  }
  let x=31
  for(let i=1;i<=256;i++){
    const raw=Uint8Array.from({length:i},()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x>>24})
    assert.deepEqual(expand(compact(raw)),raw)
  }
})
test('invalid and truncated compression data fails closed',()=>{
  for(const bad of [[128,0],[128,1],[255,0],[64],[23,2],[127,0]])assert.throws(()=>expand(Uint8Array.from(bad)))
})
test('paired device message and authenticated reply',async()=>{
  const code=createCode(),a=await importCode(code),b=await importCode(code),challenge=new Uint8Array(8)
  for(const text of ['Phone','hello','A'.repeat(32)]){
    const packet=await seal(a,2,challenge,text)
    assert.equal(run(packet,'fast',profiles.desk),'signal verified')
    assert.equal((await openPacket(b,packet)).text,text)
    const ctx=packet.sealed.slice(0,12)
    const reply=await seal(b,3,challenge,'',ctx)
    assert.equal(run(reply,'fast',profiles.desk),'signal verified')
    assert.equal((await openPacket(a,reply,ctx)).type,3)
    await assert.rejects(openPacket(a,reply))
  }
})
