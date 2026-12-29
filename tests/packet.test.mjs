import test from 'node:test'
import assert from 'node:assert/strict'
import {pack,unpack,byteLength,duration,prepare} from '../dist/packet.mjs'
import {encode,decoder} from '../dist/signal.mjs'
function transmit(packet,rate,style,mode,cut=false){
  const x=encode(packet,rate,style)
  assert.ok(Math.abs(x.length/rate-duration(packet.text?prepare(packet.text).content.length:0))<1/rate)
  const y=new Float32Array(x.length+rate)
  if(cut)x.fill(0,x.length/2)
  y.set(x,8173)
  for(let i=y.length-1;i>=0;i--)y[i]+=.24*(y[i-Math.round(rate*.013)]||0)+.007*Math.sin(i*.17)
  const results=[]
  const feed=decoder(rate,(t,data)=>{if(t!=='signal')results.push(t==='verified'?data:t)},mode)
  for(let i=0;i<y.length;i+=1024)feed(y.subarray(i,i+1024))
  return results
}
for(const style of ['soft','original']){
  for(const rate of [44100,48000]){
    for(const [index,packet] of [{id:0,text:'Hello World'},{id:41,text:'你好 🎵  #@!\n'},{id:123,text:'a'.repeat(48)},{id:4294967295,text:'🌊'.repeat(18)},{id:2,accepted:false},{id:3,accepted:true}].entries()){
      test([style,rate,index].join(' '),()=>assert.deepEqual(transmit(packet,rate,style,packet.text?'message':'reply'),[packet]))
    }
  }
}
test('a message cannot act as a reply',()=>assert.deepEqual(transmit({id:44,text:'OK'},48000,'soft','reply'),[]))
test('a reply cannot act as a message',()=>assert.deepEqual(transmit({id:44,accepted:true},48000,'soft','message'),[]))
test('truncated transfer fails',()=>assert.deepEqual(transmit({id:44,text:'test'},48000,'soft','message',true),['invalid']))
test('preserve exact valid text and reject bad input',()=>{
  for(const text of ['  x  ','\uFEFFhello','a\nb','Z'.repeat(72)])assert.equal(unpack(pack({id:32,text})).text,text)
  for(const text of ['','  ','\ud800','x'.repeat(8062)])assert.throws(()=>pack({id:3,text}))
  assert.ok(duration(11)<=3)
})

