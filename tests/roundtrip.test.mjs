import {test} from 'node:test'
import assert from 'node:assert/strict'
import {transfer} from '../dist/transfer.mjs'
import {encode,decoder} from '../dist/signal.mjs'

function device(rate,style){
  const result={states:[],saved:[],rate}
  function output(data,done){
    result.sound=encode(data,rate,style)
    done()
    return ()=>{}
  }
  result.flow=transfer({
    style:()=>style,play:output,
    listen(report,fail,mode){
      result.feed=decoder(rate,report,mode)
      report('ready',output)
      return ()=>{result.feed=null}
    },
    save:(...args)=>result.saved.push(args),
    show:(...args)=>result.states.push(args)
  })
  result.screen=()=>result.states.at(-1)[0]
  return result
}
function channel(source,target,delay=7040){
  const samples=source.sound
  const count=Math.ceil(samples.length*target.rate/source.rate)
  const y=new Float32Array(count+target.rate+delay)
  for(let j=0;j<count;j++){
    const p=j*source.rate/target.rate,k=Math.floor(p)
    y[j+delay]=.14*(samples[k]*(1-(p-k))+(samples[k+1]||0)*(p-k))
  }
  for(let i=y.length-1;i>=0;i--)y[i]+=.25*(y[i-510]||0)+.003*Math.sin(i*.21)
  for(let i=0;i<y.length&&target.feed;i+=1024)target.feed(y.subarray(i,i+1024))
}
for(const [from,to] of [[44100,48000],[48000,44100],[48000,48000],[44100,44100]]){
  for(const text of ['Desk 73!','hello 0123456789','🌱'.repeat(13)]){
    test('Soft both ways '+from+' to '+to+' length '+text.length,()=>{
      const a=device(from,'soft'),b=device(to,'soft')
      try{
        a.flow.send(text)
        b.flow.receive()
        channel(a,b)
        assert.equal(b.screen(),'incoming')
        b.flow.decide(true)
        assert.equal(a.screen(),'waiting')
        assert.equal(a.saved.length,0)
        channel(b,a,from*2+723)
        assert.equal(a.screen(),'sent')
        assert.deepEqual(b.saved,[['Received',text]])
      }finally{a.flow.home();b.flow.home()}
    })
  }
}
test('old acoustic reply cannot accept a new transfer',()=>{
  const a=device(48000,'soft'),b=device(48000,'soft')
  try{
    a.flow.send('first')
    b.flow.receive()
    channel(a,b)
    b.flow.decide(true)
    a.flow.home()
    a.flow.send('second')
    channel(b,a)
    assert.equal(a.screen(),'waiting')
    assert.deepEqual(a.saved,[])
    b.flow.receive()
    channel(a,b)
    b.flow.decide(false)
    channel(b,a)
    assert.equal(a.screen(),'declined')
  }finally{a.flow.home();b.flow.home()}
})
for(const accept of [true,false]){
  for(const text of ['Hello World','aB 42!@% 🎵','नमस्ते 123', 'A'.repeat(72)]){
    test('two-way simulated audio '+accept+' '+text.length,()=>{
      const a=device(44100,'soft'),b=device(48000,'original')
      try{
        b.flow.receive()
        a.flow.send(text)
        channel(a,b)
        assert.equal(b.screen(),'incoming')
        assert.equal(a.screen(),'waiting')
        assert.ok(!JSON.stringify(b.states).includes(text))
        b.flow.decide(accept)
        channel(b,a)
        assert.equal(a.screen(),accept?'sent':'declined')
        assert.equal(b.screen(),accept?'received':'rejected')
        assert.deepEqual(b.saved,accept?[['Received',text]]:[])
        assert.deepEqual(a.saved,accept?[['Sent',text]]:[])
      }finally{a.flow.home();b.flow.home()}
    })
  }
}
