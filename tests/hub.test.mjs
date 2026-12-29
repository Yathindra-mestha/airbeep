import test from 'node:test'
import assert from 'node:assert/strict'
import {transfer} from '../dist/transfer.mjs'
for(const seconds of [15,30,60])test('Listening window '+seconds+' and short Bankai receipt',()=>{
  let report,ms,reply
  const flow=transfer({clock:{setTimeout(fn,delay){ms=delay;return 1},clearTimeout(){}},
    listeningTime:()=>seconds,ending:()=>false,style:()=>'bankai',show(){},
    listen(fn){report=fn;fn('ready');return ()=>{}},
    play(packet,done,fail,tone){reply={packet,tone};done();return ()=>{}}
  })
  flow.receive()
  assert.equal(ms,seconds*1000)
  const id=0xba001234
  report('signal',1)
  report('verified',{id,text:'Test'})
  flow.decide(true)
  assert.deepEqual(reply,{packet:{id,accepted:true},tone:'bloom'})
})
