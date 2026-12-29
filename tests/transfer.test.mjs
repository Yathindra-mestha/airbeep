import test from 'node:test'
import assert from 'node:assert/strict'
import {transfer} from '../dist/transfer.mjs'
function device(){
  const views=[],saved=[],calls=[],timers=new Set()
  const clock={setTimeout(fn,ms){const t={fn,ms};timers.add(t);return t},clearTimeout(t){timers.delete(t)}}
  const flow=transfer({clock,style:()=> 'soft',show:(...v)=>views.push(v),save:(...v)=>saved.push(v),
    listen(report,fail,mode){
      const call={report,fail,mode}
      calls.push(call)
      report('ready',(packet,done)=>{call.packet=packet;done()})
      return ()=>call.closed=true
    },
    play(packet,done,fail){const call={packet,done,fail};calls.push(call);return ()=>call.closed=true}
  })
  return {flow,views,saved,calls,last:()=>calls.at(-1),screen:()=>views.at(-1)[0],expire:()=>[...timers][0].fn()}
}
for(const allow of [true,false]){
  test('reply '+allow+' and private prompt',()=>{
    const a=device(),b=device(),text='Test 123 🎈'
    b.flow.receive()
    a.flow.send(text)
    assert.equal(a.screen(),'waiting')
    b.last().report('signal',3)
    b.last().report('verified',a.last().packet)
    assert.ok(b.last().closed)
    assert.equal(b.screen(),'incoming')
    assert.ok(!JSON.stringify(b.views).includes(text))
    assert.equal(b.saved.length,0)
    b.flow.decide(allow)
    b.last().done()
    assert.equal(b.screen(),allow?'received':'rejected')
    assert.equal(JSON.stringify(b.views).includes(text),allow)
    a.last().report('verified',b.last().packet)
    assert.equal(a.screen(),allow?'sent':'declined')
    assert.equal(a.saved.length,Number(allow))
    assert.equal(b.saved.length,Number(allow))
  })
}
test('incoming link reveals only its type and decline discards the destination',()=>{
  const b=device()
  b.flow.receive()
  b.last().report('signal',1)
  b.last().report('verified',{id:41,text:'https://example.org/private?q=secret'})
  assert.deepEqual(b.views.at(-1),['incoming',{kind:'Website link'}])
  b.flow.decide(false)
  b.last().done()
  assert.equal(b.screen(),'rejected')
  assert.doesNotMatch(JSON.stringify(b.views),/example\.org|secret/)
  assert.deepEqual(b.saved,[])
})
test('expired, mismatched and incomplete replies cannot confirm',()=>{
  const a=device()
  a.flow.send('first')
  const old=a.last()
  a.expire()
  assert.equal(a.screen(),'error')
  a.flow.retry()
  old.report('verified',{id:old.packet.id,accepted:true})
  a.last().report('invalid')
  a.last().report('verified',{id:old.packet.id,accepted:true})
  assert.equal(a.screen(),'waiting')
  assert.notEqual(old.packet.id,a.last().packet.id)
  a.flow.interrupt()
  assert.ok(a.last().closed)
  assert.deepEqual(a.saved,[])
})
test('receipt playback failure allows retry without saving twice',()=>{
  const b=device()
  b.flow.receive()
  b.last().report('signal',3)
  b.last().report('verified',{id:99,text:'abc'})
  b.flow.decide(true)
  b.last().fail()
  assert.ok(b.views.at(-1)[1].failed)
  b.flow.retry()
  assert.equal(b.last().packet.id,99)
  b.last().done()
  assert.equal(b.saved.length,1)
})
test('invalid audio, timeout and stop',()=>{
  const b=device()
  b.flow.receive()
  b.last().report('signal',3)
  b.last().report('invalid',null,5)
  assert.equal(b.screen(),'error')
  b.flow.retry()
  b.expire()
  assert.equal(b.screen(),'error')
  b.flow.home()
  b.flow.retry()
  assert.equal(b.screen(),'home')
})
test('meter feedback distinguishes insufficient evidence, mute and sustained high input',()=>{
  for(const [count,rms,code,busy] of [[0,0,'timeout',false],[1,0,'timeout',false],[5,0,'silent',false],[25,.09,'timeout',true],[80,.002,'timeout',false]]){
    const b=device()
    b.flow.receive()
    for(let i=0;i<count;i++)b.last().report('level',rms)
    b.expire()
    const issue=b.views.at(-1)[1]
    assert.equal(issue.code,code)
    assert.equal(issue.levels.busy,busy)
    assert.equal(issue.levels.recent.length,Math.min(count,48))
    b.flow.retry()
    b.expire()
    assert.equal(b.views.at(-1)[1].levels.count,0)
  }
})
test('weak audio feedback uses levels during verification and withholds invalid content',()=>{
  const b=device()
  b.flow.receive()
  b.last().report('signal',.5)
  b.last().report('level',.001)
  b.last().report('level',.002)
  b.last().report('invalid',{text:'bad content'},1)
  const issue=b.views.at(-1)[1]
  assert.match(issue.steps[0],/low/)
  assert.match(issue.detail,/1 tone was/)
  assert.doesNotMatch(JSON.stringify(b.views),/bad content/)
})
test('uncertain sends keep exact drafts, ignore stale events and only retry once',()=>{
  for(const cause of ['stop','hidden','ended','timeout']){
    const a=device()
    const draft='  secret 🌊\n'
    a.flow.send(draft)
    const old=a.last()
    old.report('invalid')
    if(cause==='ended')old.fail(Error('ended'))
    else if(cause==='timeout')a.expire()
    else a.flow.interrupt(cause)
    const issue=a.views.at(-1)[1]
    assert.equal(issue.uncertain,true)
    assert.equal(issue.unclear,1)
    assert.doesNotMatch(JSON.stringify(issue),/secret/)
    assert.ok(old.closed)
    a.flow.retry()
    a.flow.retry()
    old.fail(Error('stalled'))
    assert.equal(a.calls.length,2)
    assert.equal(a.screen(),'waiting')
    assert.equal(a.last().packet.text,draft)
    assert.notEqual(a.last().packet.id,old.packet.id)
  }
})
test('setup failure occurs before delivery and offers a targeted fix',()=>{
  for(const [name,message,code] of [['NotAllowedError','','permission'],['NotFoundError','','missing'],['','secure','secure'],['','stalled','stalled'],['','processing','processing'],['','','mic']]){
    let issue
    const a=transfer({listen(){throw {name,message}},style:()=> 'dew',show:(state,data)=>{if(state==='error')issue=data}})
    a.send('text')
    assert.equal(issue.code,code)
    assert.equal(issue.uncertain,false)
  }
})
test('one-time Fast fallback keeps the saved tone and never starts automatically',()=>{
  const chosen=[]
  let issue
  const a=transfer({style:()=> 'bankai',show:(state,data)=>{if(state==='error')issue=data},
    listen(report,fail){report('ready',(packet,done,tone)=>{chosen.push(tone);fail(Error('sample-rate'))})}})
  a.send('text')
  assert.equal(issue.code,'rate')
  assert.equal(issue.uncertain,false)
  assert.deepEqual(chosen,['bankai'])
  a.retryFast()
  a.retry()
  assert.deepEqual(chosen,['bankai','gentle','bankai'])
})
