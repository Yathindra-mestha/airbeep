import test from 'node:test'
import assert from 'node:assert/strict'
import {session} from '../dist/session.mjs'
import {decoder,encode} from '../dist/signal.mjs'
function setup(){
  const attempts=[],screens=[],timers=new Set()
  const clock={setTimeout(fn,ms){const timer={fn,ms};timers.add(timer);return timer},clearTimeout(t){timers.delete(t)}}
  const open=mode=>(report,fail)=>{
    const a={mode,report,fail,closed:false}
    attempts.push(a)
    return ()=>a.closed=true
  }
  const flow=session({clock,render:(...args)=>screens.push(args),listen:open('receive'),play:(text,...args)=>open('send')(...args)})
  return {flow,attempts,screens,timers,screen:()=>screens.at(-1),expire(ms){
    assert.equal(timers.size,1)
    const [timer]=timers
    assert.equal(timer.ms,ms)
    timer.fn()
  }}
}
test('silence, manual retry and late callback isolation',()=>{
  const {flow,attempts,screen,expire,timers}=setup()
  flow.start('receive')
  attempts[0].report('ready')
  expire(30000)
  assert.equal(screen()[1],'No signal detected')
  assert.ok(attempts[0].closed)
  assert.equal(attempts.length,1)
  flow.retry();flow.retry()
  assert.equal(attempts.length,2)
  attempts[1].report('ready')
  attempts[0].report('verified','Hello World')
  assert.equal(screen()[1],'Listening…')
  attempts[1].report('signal')
  expire(5000)
  assert.equal(screen()[1],'Audio interrupted')
  flow.home();flow.retry()
  assert.equal(attempts.length,2)
  assert.equal(timers.size,0)
})
test('damaged audio and unexpected text hidden, fresh transmission verified',()=>{
  const {flow,attempts,screen,timers}=setup()
  flow.start('receive')
  for(const [i,text] of ['Hello World','Hello Earth','Hello World'].entries()){
    const a=attempts[i]
    a.report('ready')
    const feed=decoder(48000,a.report)
    const x=encode(text,48000)
    if(i===0)x.fill(0,48000)
    for(let j=0;j<x.length;j+=1024)feed(x.subarray(j,j+1024))
    assert.ok(a.closed)
    assert.equal(timers.size,0)
    if(i<2){
      assert.equal(screen()[0],'error')
      assert.ok(!screen().join(' ').includes('Hello'))
      flow.retry()
    }else assert.deepEqual(screen().slice(0,2),['done','Hello World'])
  }
})
test('permission denial and hidden tab release microphone',()=>{
  const {flow,attempts,screen}=setup()
  flow.start('receive')
  attempts[0].fail({name:'NotAllowedError'})
  assert.match(screen()[2],/blocked/)
  flow.retry()
  flow.interrupt()
  assert.equal(screen()[1],'Test stopped')
  assert.ok(attempts.every(a=>a.closed))
  flow.retry()
  assert.equal(attempts[2].mode,'receive')
  flow.home()
  assert.ok(attempts[2].closed)
})
test('playback retry never reports delivery',()=>{
  const {flow,attempts,screen,expire}=setup()
  flow.start('send')
  attempts[0].fail(Error())
  flow.retry()
  expire(9000)
  flow.retry()
  attempts[2].report()
  assert.equal(screen()[1],'Sound played')
  assert.ok(attempts.every(a=>a.mode==='send'&&a.closed))
})
