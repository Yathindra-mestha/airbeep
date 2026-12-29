import test from 'node:test'
import assert from 'node:assert/strict'
import {bankaiVoice} from '../dist/bankai-voice.mjs'
import {paintPlayback,playbackClock} from '../dist/playback.mjs'
import {previewSignal} from '../dist/audio.mjs'
import {encode} from '../dist/signal.mjs'

test('Bankai preview contains voice alone and sending adds a quieter message',()=>{
  for(const rate of [44100,48000]){
    const voice=bankaiVoice(rate)
    assert.deepEqual(previewSignal(rate,'bankai'),voice)
    const tx=encode({id:33,text:'Hello World'},rate,'bankai')
    let speech=0,signal=0
    for(let i=0;i<tx.length;i++){
      speech+=voice[i]**2
      signal+=(tx[i]-voice[i])**2
    }
    assert.ok(signal>0&&signal<speech*.025)
    assert.equal(tx.length,Math.round(.75*rate))
  }
})

test('Bankai animation releases on the second syllable using the output clock',()=>{
  const ctx={sampleRate:48000,getOutputTimestamp:()=>({contextTime:1,performanceTime:1000})}
  const clock=playbackClock(ctx,bankaiVoice(ctx.sampleRate),1,'bankai')
  const words=[],radii=[]
  const gradient={addColorStop(){}}
  const brush={save(){},restore(){},rotate(){},fillRect(){},beginPath(){},stroke(){},moveTo(){},lineTo(){},
    createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,
    arc(x,y,r){assert.ok(r>0);radii.push(r)},fillText(word){words.push(word)}}
  for(const t of [1399,1401,1620])paintPlayback(brush,500,260,'orange',clock(t))
  assert.deepEqual(words,['BAN','BANKAI','BANKAI'])
  assert.ok(radii.at(-1)>radii[21])
  assert.equal(clock(1750).progress,1)
})
