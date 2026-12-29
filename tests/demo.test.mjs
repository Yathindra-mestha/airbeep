import test from 'node:test'
import assert from 'node:assert/strict'
import {transmit,recoverAudio,exact,rate} from '../dist/demo-engine.mjs'
import {envelope,paintWave} from '../dist/demo-wave.mjs'
import {duration} from '../dist/packet.mjs'
import {tones} from '../dist/tones.mjs'

const full=Array.from({length:127},(_,i)=>String.fromCharCode(1+i*47%127)).join('')
for(const tone of Object.keys(tones)){
  test('single-device demo round trips '+tone,()=>{
    for(const value of ['Hello World','https://example.org/hello?from=Airbeep','Hello ಕನ್ನಡ 🌱✨','Echo! '.repeat(34).trim(),'  Mixed\ne\u0301  ',full]){
      const {packet,samples,seconds,raw,packed}=transmit(value,tone)
      assert.equal(seconds,samples.length/rate)
      assert.equal(samples.length,Math.round(duration(packed,tone)*rate))
      assert.equal(raw,new TextEncoder().encode(value).length)
      if(raw>127)assert.ok(packed<raw)
      const result=recoverAudio(samples.slice())
      assert.ok(exact(packet,result))
      assert.equal(result.text,value)
    }
  })
}
test('demo rejects empty and oversized messages, wrong IDs, altered text, silence and truncated signals',()=>{
  for(const value of ['', '   ',full+'abcdef','x'.repeat(8062)])assert.throws(()=>transmit(value,'dew'))
  assert.throws(()=>transmit('Hello','unknown'))
  const {packet,samples}=transmit('Hello World','bloom')
  assert.ok(!exact(packet,null))
  assert.ok(!exact(packet,{...packet,id:packet.id+1}))
  assert.ok(!exact(packet,{...packet,text:packet.text+' '}))
  assert.equal(recoverAudio(new Float32Array(rate)),null)
  assert.equal(recoverAudio(samples.slice(0,2400)),null)
})
test('animation draws valid wave fronts in both layouts at every stage',()=>{
  const levels=envelope(transmit('Hello World','bankai').samples)
  assert.equal(Math.max(...levels),1)
  const fronts=[]
  const check=(...args)=>assert.ok(args.every(Number.isFinite))
  const ctx=new Proxy({
    createRadialGradient:()=>({addColorStop(){}}),
    ellipse(...args){check(...args);fronts.push(args[0])}
  },{get:(obj,key)=>obj[key]??check})
  for(const vertical of [false,true]){
    for(const progress of [null,0,.3,.75,1]){
      paintWave(ctx,360,115,{vertical,colour:'#ff647a',time:2,progress,levels,bend:1})
      if(progress!==null)assert.equal(fronts.at(-1),(vertical?115:360)*progress)
    }
  }
})
