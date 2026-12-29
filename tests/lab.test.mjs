import test from 'node:test'
import assert from 'node:assert/strict'
import {source,simulate,clean,scenes,receive} from '../dist/lab-engine.mjs'
import {exact,rate} from '../dist/demo-engine.mjs'
import {tones} from '../dist/tones.mjs'
import {peakHz,spectrum} from '../dist/lab-plot.mjs'

for(const tone of Object.keys(tones)){
  test('Lab recovers clean '+tone+' audio without the input text',()=>{
    const s=source('波 🌊\nHello!',tone,0xffffffff)
    const r=simulate(s.samples,clean,123)
    assert.equal(r.ratio,Infinity)
    assert.deepEqual(r.samples,s.samples)
    assert.ok(exact(s.packet,receive(r.samples).result))
  })
}
test('Lab distinguishes silence from an intact packet',()=>{
  const s=source('Hello World','bloom',1)
  for(const settings of [{...clean,strength:0},{...clean,dropout:100}]){
    const r=simulate(s.samples,settings,1)
    assert.deepEqual(receive(r.samples),{detected:false,result:null})
    assert.equal(peakHz(spectrum(r.samples,.5)),null)
  }
  assert.equal(receive(simulate(s.samples,scenes['Broken signal'],1).samples).result,null)
})
test('Lab noise is repeatable and independent of source',()=>{
  const s=source('abc'.repeat(45),'bankai',1)
  assert.ok(s.info.compressed)
  const run=seed=>simulate(s.samples,scenes['Café'],seed)
  assert.deepEqual(run(10),run(10))
  assert.notEqual(run(10).samples[100],run(11).samples[100])
  assert.ok(Number.isFinite(run(10).ratio))
  assert.ok(simulate(s.samples,{...clean,distortion:100},1).clipped>0)
})
test('Lab spectrum measures known tones in Hz and dB',()=>{
  const v=spectrum(Float32Array.from({length:4096},(_,i)=>.5*Math.sin(2*Math.PI*1500*i/rate)),.5)
  assert.equal(peakHz(v),1500)
  assert.ok(Math.abs(v[32]+6.02)<.02)
})
