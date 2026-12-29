import test from 'node:test'
import assert from 'node:assert/strict'
import {listen} from '../dist/audio.mjs'
import {encode} from '../dist/signal.mjs'

function mock(t,worklet=true){
  let capture,closed=false,ended=false
  const track={stop(){ended=true}}
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]}
  const node={connect(){},disconnect(){}}
  class Context{
    sampleRate=48000
    audioWorklet={addModule:async()=>{if(!worklet)throw Error('unavailable')}}
    resume(){return Promise.resolve()}
    close(){closed=true}
    createMediaStreamSource(){return node}
    createScriptProcessor(){return capture={...node}}
  }
  class Worklet{constructor(){return capture={...node,port:{}}}}
  for(const [key,value] of Object.entries({AudioContext:Context,AudioWorkletNode:Worklet,navigator:{mediaDevices:{getUserMedia:async()=>stream}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key])
  }
  return {get capture(){return capture},closed:()=>closed&&ended,send(data){
    if(capture.port)capture.port.onmessage({data})
    else capture.onaudioprocess({inputBuffer:{getChannelData:()=>data}})
  }}
}
for(const worklet of [true,false]){
  test('capture path '+(worklet?'worklet':'legacy'),async t=>{
    const device=mock(t,worklet)
    const events=[]
    const stop=listen((...args)=>events.push(args),assert.fail,'message')
    t.after(stop)
    await new Promise(done=>setImmediate(done))
    assert.equal(events.length,0)
    device.send(new Float32Array(1024))
    assert.equal(events[0][0],'ready')
    const pcm=encode({id:55,text:'Hello World'},48000,'soft')
    for(let i=0;i<pcm.length;i+=1024)device.send(pcm.subarray(i,i+1024))
    device.send(new Float32Array(4096))
    assert.deepEqual(events.find(([type])=>type==='verified')[1],{id:55,text:'Hello World'})
    stop()
    assert.ok(device.closed())
  })
}
test('silent worklet fallback and stalled capture',async t=>{
  const device=mock(t)
  const mockTime=t.mock.method(performance,'now',()=>0)
  let timer,error
  t.mock.method(globalThis,'setInterval',fn=>{timer=fn;return 123})
  const stop=listen(()=>{},e=>error=e,'message')
  t.after(stop)
  await new Promise(done=>setImmediate(done))
  assert.ok(device.capture.port)
  mockTime.mock.mockImplementation(()=>3000)
  timer()
  assert.ok(device.capture.onaudioprocess)
  mockTime.mock.mockImplementation(()=>6000)
  timer()
  assert.equal(error.message,'stalled')
})
