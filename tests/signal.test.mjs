import {encode,decoder,period} from '../dist/signal.mjs'
import {protect,recover} from '../dist/recovery.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
const msg='Hello World'
function trial({rate=48000,offset=0,gain=1,noise=0,echo=0,damage=false,cut=false,onlyNoise=false,message=msg,speed=1,drop=[],style='soft'}={}){
  const x=encode(message,rate,style)
  for(const note of drop)x.fill(0,note*rate*period,(note+1)*rate*period)
  assert.equal(x.length/rate,2.9)
  const y=new Float32Array(x.length+offset+rate/3)
  let seed=7
  for(let i=0;i<y.length;i++){
    const j=Math.round((i-offset)*speed)
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const signal=onlyNoise || (cut && j>rate) || (damage && j>rate*.72 && j<rate*.78) ? 0 : (x[j]||0)+echo*(x[j-Math.round(rate*.018)]||0)
    y[i]=gain*signal+noise*(seed/2147483648-1)
  }
  const events=[]
  const feed=decoder(rate,(type,value)=>events.push(type==='verified'?value:type))
  for(let i=0;i<y.length;i+=1024)feed(y.subarray(i,i+1024))
  return events
}
for(const rate of [16000,44100,48000]){
  test('clean '+rate,()=>assert.deepEqual(trial({rate}),['signal',msg]))
  for(const gain of [.25,.5,.75,1])test('mixed '+rate+' gain '+gain,()=>{
    assert.deepEqual(trial({rate,gain,offset:rate+913,echo:.36,noise:.06,speed:1.001}),['signal',msg])
  })
}
test('decode different bytes',()=>assert.deepEqual(trial({message:'Hello Earth'}),['signal','Hello Earth']))
test('truncated message rejected',()=>assert.deepEqual(trial({cut:true}),['signal','invalid']))
test('60 ms loss recovered',()=>assert.deepEqual(trial({damage:true}),['signal',msg]))
test('excessive loss rejected',()=>assert.deepEqual(trial({drop:Array.from({length:18},(_,i)=>i+10)}),['signal','invalid']))
test('recover one to five arbitrary byte errors',()=>{
  for(let k=1;k<=125;k++){
    const original=Uint8Array.from({length:15},(_,i)=>k*13+i*37)
    const frame=protect(original)
    for(let i=0;i<=k%5;i++)frame[(k+i*7)%25]^=k+i
    assert.deepEqual(recover(frame),original)
  }
})
test('noise alone',()=>assert.deepEqual(trial({onlyNoise:true,noise:.5}),[]))
for(const rate of [16000,44100,48000]){
  test('eight isolated faded tones '+rate,()=>{
    for(const message of ['Hello World','Hello Earth']){
      assert.deepEqual(trial({rate,message,noise:.01,drop:[8,13,18,23,28,33,38,43]}),['signal',message])
    }
  })
}
test('six known missing bytes and two other errors',()=>{
  const bytes=Uint8Array.from({length:15},(_,i)=>i*9)
  const frame=protect(bytes)
  const lost=[1,4,6,8,12,19]
  for(const i of [...lost,10,23])frame[i]^=127
  assert.deepEqual(recover(frame,lost),bytes)
})
test('soft output level and duration',()=>{
  const rms=x=>Math.sqrt(x.reduce((sum,y)=>sum+y*y,0)/x.length)
  const a=encode(msg,48000),b=encode(msg,48000,'original')
  const diff=20*Math.log10(rms(a)/rms(b))
  console.log('RMS change in dB',diff)
  assert.ok(diff < -5 && diff > -7)
  assert.equal(a.length,b.length)
})
for(const style of ['soft','original']){
  for(const rate of [16000,44100,48000]){
    test(style+' matched trials '+rate,()=>{
      for(const gain of [1,.5,.25,.1,.03]){
        assert.deepEqual(trial({style,rate,gain,offset:rate+123,noise:.045,echo:.38}),['signal',msg])
      }
      assert.deepEqual(trial({style,rate,cut:true}),['signal','invalid'])
    })
  }
}
for(const rate of [16000,44100,48000]){
  test('five missing data tones '+rate,()=>assert.deepEqual(trial({rate,drop:[9,14,19,24,29]}),['signal',msg]))
  test('burst loss '+rate,()=>assert.deepEqual(trial({rate,drop:[12,13,14,15,16,17]}),['signal',msg]))
}
for(const rate of [16000,44100,48000]){
  test('missing opening notes '+rate,()=>assert.deepEqual(trial({rate,drop:[0,1],offset:rate*2+312}),['signal',msg]))
  test('weak signal with noise and echo '+rate,()=>assert.deepEqual(trial({rate,gain:.03,noise:.045,echo:.38,offset:rate+123}),['signal',msg]))
  test('weak damaged frame '+rate,()=>assert.deepEqual(trial({rate,gain:.03,noise:.045,damage:true}),['signal',msg]))
}
