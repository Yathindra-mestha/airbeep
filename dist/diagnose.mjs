import {encode,decoder} from './signal.mjs'
export function silentCheck(style){
  const id=crypto.getRandomValues(new Uint32Array(1))[0]
  for(const packet of [{id,text:'Desk '+id},{id,accepted:true}]){
    const rate=48000
    const sound=encode(packet,rate,style)
    const samples=new Float32Array(sound.length+rate/3)
    samples.set(sound,2871)
    let result
    const feed=decoder(rate,(type,data)=>{if(type==='verified')result=data},packet.text?'message':'reply')
    for(let i=0;i<samples.length;i+=1024)feed(samples.subarray(i,i+1024))
    if(result?.id!==id||result.text!==packet.text||result.accepted!==packet.accepted)throw Error('Mismatch')
  }
}
