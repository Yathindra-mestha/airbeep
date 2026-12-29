import test from 'node:test'
import assert from 'node:assert/strict'
import {transfer} from '../dist/transfer.mjs'
import {encode,decoder} from '../dist/signal.mjs'
import {recoverAudio} from '../dist/demo-engine.mjs'
import {continuation} from '../dist/dialogue.mjs'
import {tones} from '../dist/tones.mjs'
import {silentCheck} from '../dist/diagnose.mjs'

function send(tone,text){
  let packet
  const flow=transfer({style:()=>tone,show(){},listen(report){
    report('ready',(value,done)=>{packet=value;done()})
  }})
  flow.send(text)
  flow.home()
  return packet
}
function receiver(packet){
  let last,reply
  const flow=transfer({style:()=> 'bankai',show:(state,data)=>{last={state,data}},
    listen(report){report('ready');report('signal',.75);report('verified',packet)},
    play(packet,done,fail,tone){reply={packet,done,fail,tone}}
  })
  flow.receive()
  return {flow,view:()=>last,reply:()=>reply}
}
for(const tone of Object.keys(tones)){
  test(tone+' recovered through the actual audio triggers only the intended receipt',()=>{
    const packet=send(tone,'Hello World')
    const audio=encode(packet,48000,tone)
    assert.ok(audio.length<48000)
    const recovered=recoverAudio(audio)
    assert.deepEqual(recovered,packet)
    const r=receiver(recovered)
    assert.equal(!!r.view().data.bankai,tone==='bankai')
    r.flow.decide(true)
    assert.equal(r.view().state,'responding')
    assert.equal(r.reply().packet.id,packet.id)
    if(tone==='bankai')assert.equal(r.reply().tone,'continuation')
    r.reply().done()
    assert.equal(r.view().data.bankai,tone==='bankai')
    assert.equal(r.view().data.text,'Hello World')
  })
}
test('Bankai decline, reply failure and retry',()=>{
  const packet=send('bankai','Message')
  const r=receiver(packet)
  r.flow.decide(false)
  r.reply().done()
  assert.equal(r.view().data.bankai,false)
  const b=receiver(packet)
  b.flow.decide(true)
  b.reply().fail()
  assert.equal(b.view().data.bankai,false)
  b.flow.retry()
  b.reply().done()
  assert.equal(b.view().data.bankai,true)
})
test('Ending is a separate 3.07 s recording and no message',()=>{
  for(const rate of [44100,48000]){
    const samples=continuation(rate)
    assert.equal(samples.length,rate*3.07)
    assert.ok(samples.some(x=>Math.abs(x)>.2))
    assert.ok(samples.every(x=>Math.abs(x)<.6))
    assert.ok(Math.abs(samples.at(-1))<.001)
  }
  assert.equal(recoverAudio(continuation(48000)),null)
  silentCheck('bankai')
})
for(const rate of [44100,48000])test('Confirmation rides the voice at '+rate,()=>{
  const packet={id:0xba001234,accepted:true}
  const audio=encode(packet,rate,'continuation')
  const voice=continuation(rate)
  assert.equal(audio.length,voice.length)
  assert.deepEqual(audio.slice(Math.ceil(rate*1.94)),voice.slice(Math.ceil(rate*1.94)))
  const verified=[]
  const read=decoder(rate,(kind,v)=>{if(kind==='verified')verified.push(v)},'reply')
  for(let i=0;i<audio.length;i+=1024)read(audio.slice(i,i+1024))
  assert.deepEqual(verified,[packet,packet])
})

