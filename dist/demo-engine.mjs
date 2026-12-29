import {message,prepare} from './packet.mjs'
import {encode,decoder} from './signal.mjs'
import {tones} from './tones.mjs'

export const rate=48000
export function transmit(text,tone){
  if(!Object.hasOwn(tones,tone))throw Error('Unknown sound')
  const packet=message(text)
  const info=prepare(text)
  const samples=encode(packet,rate,tone)
  return {packet,samples,seconds:samples.length/rate,raw:info.raw,packed:info.content.length}
}

// Match the microphone's callback size. Silent margins let the real decoder
// find the frame and flush its last analysis window without supplying timing.
export function recoverAudio(samples){
  const padded=new Float32Array(samples.length+rate/3)
  padded.set(samples,2871)
  let recovered=null,ambiguous=false
  const feed=decoder(rate,(type,value)=>{
    if(type!=='verified')return
    if(recovered)ambiguous=true
    recovered=value
  },'message')
  for(let i=0;i<padded.length;i+=1024)feed(padded.subarray(i,i+1024))
  return ambiguous?null:recovered
}

export function exact(packet,result){
  return !!result&&packet.id===result.id&&packet.text===result.text
}
