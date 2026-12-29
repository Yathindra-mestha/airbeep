import test from 'node:test'
import assert from 'node:assert/strict'
import {tones,isChime} from '../dist/tones.mjs'
import {encode,decoder} from '../dist/signal.mjs'
import {duration,prepare} from '../dist/packet.mjs'
import {previewSignal} from '../dist/audio.mjs'
import {profiles,run,link} from './channel.mjs'
const full=Array.from({length:127},(_,i)=>String.fromCharCode(1+(i*47)%127)).join('')
for(const name of Object.keys(tones)){
  test(name+' preview cannot deliver a message or reply',()=>{
    const audio=previewSignal(48000,name)
    assert.ok(audio.length<48000)
    for(const mode of ['message','paired','reply']){
      const events=[],feed=decoder(48000,k=>events.push(k),mode)
      const buffer=new Float32Array(72000)
      buffer.set(audio,3100)
      for(let i=0;i<buffer.length;i+=1024)feed(buffer.subarray(i,i+1024))
      assert.deepEqual(events,[])
    }
  })
  if(!isChime(name))continue
  test(name+' exact messages and replies, both sample rates',()=>{
    for(const [from,to] of [[48000,44100],[44100,48000],[48000,48000],[44100,44100]]){
      for(const p of [{text:'x'},{text:link},{text:'ಕನ್ನಡ 🍊 e\u0301'},{text:full},{accepted:true},{accepted:false}]){
        p.id=0x9cd21ef3
        const audio=encode(p,from,name)
        assert.equal(audio.length,Math.round(from*duration(p.text?prepare(p.text).content.length:0,name)))
        assert.ok(audio.length<from)
        assert.ok(audio.every(x=>Math.abs(x)<1))
        assert.equal(run(p,name,profiles.clean,from,to,342),'signal verified')
      }
    }
  })
  test(name+' desk, interrupted audio and noise',()=>{
    const p={id:1234,text:full}
    assert.equal(run(p,name,profiles.desk),'signal verified')
    // The parity decoder can recover a 45% fragment. run checks the entire packet on success.
    run(p,name,profiles.cut)
    assert.ok(!run(p,name,{cut:true,cutFraction:.1}).includes('verified'))
    for(const bad of ['noise','silence'])assert.ok(!run(p,name,profiles[bad]).includes('verified'))
    assert.throws(()=>encode(p,16000,name),/sample-rate/)
  })
}
