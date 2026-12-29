import test from 'node:test'
import assert from 'node:assert/strict'
import {playbackClock,paintPlayback} from '../dist/playback.mjs'
import {encode} from '../dist/signal.mjs'
import {play} from '../dist/audio.mjs'
for(const style of ['dew','bloom','drift']){
  test(style+' schedules its own travelling wave against speaker time',async()=>{
    let source
    const ctx={sampleRate:48000,currentTime:1,outputLatency:.05,baseLatency:.01,
      getOutputTimestamp:()=>({contextTime:1,performanceTime:1000}),
      createBufferSource(){return source={connect(){},disconnect(){},start(t){this.startTime=t}}},
      createBuffer:(channels,size,rate)=>({copyToChannel(data){this.data=data}}),
      resume:async()=>{},close(){}}
    globalThis.AudioContext=class{constructor(){return ctx}}
    try{
      let clock,done=false
      const packet={id:123,text:'Hello World'}
      const stop=play(packet,()=>done=true,assert.fail,style,c=>{clock=c})
      await Promise.resolve()
      assert.deepEqual(source.buffer.data,encode(packet,ctx.sampleRate,style))
      assert.equal(source.startTime,1.006)
      assert.equal(clock(1000).progress,0)
      const points=[]
      const brush={save(){},restore(){},beginPath(){},moveTo(){},lineTo(x,y){assert.ok(Number.isFinite(x+y))},stroke(){},fill(){},arc(x){points.push(x)}}
      for(const t of [1081,1381,1681]){
        const frame=clock(t)
        assert.ok(Math.abs(frame.progress-(t-1006)/750)<1e-8)
        paintPlayback(brush,500,250,'orange',frame)
      }
      assert.ok(points[0]<points[2]&&points[2]<points[4])
      assert.equal(clock(1800).progress,1)
      source.onended()
      assert.equal(done,true)
      stop()
    }finally{delete globalThis.AudioContext}
  })
}
test('clock fallback compensates latency and does not rewind',()=>{
  const ctx={currentTime:1.55,baseLatency:.01,outputLatency:.04,sampleRate:48000}
  const frame=playbackClock(ctx,new Float32Array(48000),1)
  assert.equal(frame(0).progress,.5)
  ctx.currentTime=1.54
  assert.equal(frame(1).progress,.5)
})
