import test from 'node:test'
import assert from 'node:assert/strict'
import {prepare,duration,pack,unpack,maxBytes} from '../dist/packet.mjs'
import {encode} from '../dist/signal.mjs'
import {run,profiles,link} from './channel.mjs'
const raw=Array.from({length:127},(_,i)=>String.fromCharCode(1+(i*47)%127)).join('').replace(/^\x01/,'X')
test('every raw size has a verified subsecond frame',()=>{
  assert.equal(maxBytes,127)
  assert.throws(()=>pack({id:1,text:''}))
  assert.throws(()=>pack({id:1,text:raw+'#'}))
  for(let n=1;n<=maxBytes;n++){
    const text=raw.slice(0,n),packet={id:n*74743,text}
    assert.equal(prepare(text).content.length,n)
    const style=n%2?'fast':'gentle'
    const sound=encode(packet,48000,style)
    assert.ok(sound.length<48000)
    assert.equal(sound.length,Math.round(duration(n,style)*48000))
    assert.equal(run(packet,style,profiles.clean,48000,44100,n),'signal verified')
  }
})
test('mixed text, links, symbols and compression boundaries',()=>{
  let seed=43
  const random=(n,chars)=>Array.from({length:n},()=>chars[(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%chars.length]).join('')
  for(const text of [link,'mailto:test+tag@example.org','https://例子.测试/?🌳#%2f','  ಕನ್ನಡ\n日本語 🎉 e\u0301\t','🍎'.repeat(31),'a'.repeat(8061),random(200,'abcdefghijklmnopqrstuvwxyz '),random(150,Array.from({length:95},(_,i)=>String.fromCharCode(32+i)).join('')),random(270,'0123456789')]){
    const p={text,id:seed}
    assert.deepEqual(unpack(pack(p)),p)
    assert.equal(run(p,'fast',profiles.desk),'signal verified')
  }
})
