import test from 'node:test'
import assert from 'node:assert/strict'
import {frame,discover,parse} from '../dist/discovery.mjs'
import {pack,unpack} from '../dist/packet.mjs'
import {encode,decoder} from '../dist/signal.mjs'
import {tones} from '../dist/tones.mjs'
test('discovery ignores ordinary messages and expires conflicting names',()=>{
 const list=new Map()
 const a=frame('A','00000001','Phone')
 discover(list,a,0)
 discover(list,a,1)
 assert.equal(list.size,1)
 discover(list,frame('A','00000001','Other'),2)
 assert.equal(list.get('00000001').conflict,true)
 discover(list,frame('A','12345678','Phone'),3)
 assert.equal(list.size,2)
 discover(list,null,55003)
 assert.equal(list.size,0)
 assert.equal(parse({text:a.text,id:a.id}),undefined)
 assert.equal(unpack(pack(a)),undefined)
 assert.equal(unpack(pack({id:1,text:'plain'}),false,true),undefined)
 assert.throws(()=>frame('M','ffffffff','bad'))
})
function decode(audio){
 let found
 const feed=decoder(48000,(type,v)=>{if(type==='verified')found=v},'nearby')
 for(let i=0;i<audio.length;i+=1024)feed(audio.subarray(i,i+1024))
 feed(new Float32Array(12000))
 return found
}
for(const tone of Object.keys(tones))test('addressed chime '+tone,()=>{
 const packet=frame('M','0BADCAFE','  Hi 🐚\nhttps://example.org/a?x=5')
 const audio=encode(packet,48000,tone)
 assert.deepEqual(decode(audio),packet)
})
test('overlaps never create an unknown entry',()=>{
 const a=frame('A','ABCDEF01','Laptop'),b=frame('A','11223344','Phone')
 const x=encode(a,48000,'bloom'),y=encode(b,48000,'bloom')
 assert.deepEqual(decode(x),a)
 const result=decode(x.map((v,i)=>(v+y[i])*.5))
 if(result)assert.deepEqual(result,result.id===a.id?a:b)
})
