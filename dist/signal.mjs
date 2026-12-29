import {chimeAudio,chimeReader} from './chime.mjs'
import {quickStyle,colourSignal,isChime} from './tones.mjs'
import {protect,recover,parity} from './recovery.mjs'
import {fastAudio,fastReader} from './fast.mjs'
import {fastParity,capacities,shifts,pairedShifts,interval,checksum,pack,unpack} from './packet.mjs'
const sync = [0, 4, 8, 12, 15, 10, 5, 1]
export const period = .050
const originalPitch = i => 960 + 120*i
const softPitch = i => 620 + 40*i
const count=size=>sync.length+2*(size+4+parity)

export function encode(message,rate,style='soft') {
  const legacy=typeof message==='string'
  const data=legacy?new TextEncoder().encode(message):pack(message)
  const size=data.length, period=legacy?.050:interval
  if(legacy && size!==11)throw Error('Expected 11 bytes')
  const frame = new Uint8Array(size+4)
  frame.set(data)
  new DataView(frame.buffer).setUint32(size, checksum(data))
  // Rotate the frequency mapping so repeated letters don't share a single weak tone.
  const shift=legacy?0:(message.sealed?pairedShifts:shifts)[capacities.indexOf(size-5)]
  if(!legacy&&(isChime(style)||style==='continuation'))return chimeAudio(frame,rate,style)
  const quick=!legacy&&quickStyle(style)
  const protectedFrame=protect(frame,quick?fastParity:parity)
  if(quick){
    const sound=fastAudio(protectedFrame,shift,rate)
    return colourSignal(sound,rate,style)
  }
  const body=Array.from(protectedFrame).flatMap(b=>[b>>4,b&15])
  const notes = [...sync.map(n=>(n+shift)&15),...body.map((n,i)=>(n+7*i)&15)]
  const samples = new Float32Array(Math.round(rate*period*notes.length))
  if(style==='soft'){
    // A continuous sine with short glides avoids restarting the tone 58 times.
    let phase=0
    for(let j=0;j<samples.length;j++){
      const t=j/rate, i=Math.min(notes.length-1,Math.floor(t/period))
      const u=Math.min(1,(t-i*period)/.008)
      const pitch=softPitch(notes[i])
      const prev=softPitch(notes[Math.max(0,i-1)])
      const fade=Math.min(1,t/.018,(samples.length-1-j)/rate/.018)
      samples[j]=.32*Math.sin(phase)*(.5-.5*Math.cos(Math.PI*fade))
      phase+=2*Math.PI/rate*(prev+(pitch-prev)*(.5-.5*Math.cos(Math.PI*u)))
    }
    return samples
  }
  notes.forEach((n,i)=>{
    const start = Math.round(rate*period*i)
    for(let j=start;j<Math.round(rate*period*(i+1));j++){
      const t=(j-start)/rate
      const ramp=Math.min(1,t/.004,(period-t)/.006)
      samples[j]=.68*ramp*Math.sin(2*Math.PI*originalPitch(n)*t)
    }
  })
  return samples
}

// Find the strongest tone in the middle of a symbol, away from echoes at the edges.
export function decoder(rate,report,mode='desk'){
  let selected
  const readers=[softPitch,originalPitch].map(pitch=>reader(rate,(...event)=>{
    if(!selected || selected===pitch){
      selected=event[0]==='signal'?pitch:null
      report(...event)
    }
  },pitch,mode))
  if(mode!=='desk')readers.unshift(fastReader(rate,(...event)=>{
    if(!selected||selected==='fast'){
      selected=event[0]==='signal'?'fast':null
      report(...event)
    }
  },mode))
  if(mode!=='desk')readers.unshift(chimeReader(rate,(...event)=>{
    if(!selected||selected==='chime'){
      selected=event[0]==='signal'?'chime':null
      report(...event)
    }
  },mode))
  return chunk=>{for(const feed of readers)feed(chunk)}
}

function reader(rate,report,frequency,mode){
  const legacy=mode==='desk'
  const period=legacy?.050:interval
  const allowed=legacy?[0]:mode==='paired'?[3,12]:mode==='reply'?[shifts[0]]:shifts.slice(1)
  let size=11,symbols=count(size)
  const soft=frequency===softPitch
  const step = soft?1:Math.max(1,Math.floor(rate/14000))
  const factors = Array.from({length:16},(_,k)=>2*Math.cos(2*Math.PI*frequency(k)*step/rate))
  const round = seconds=>Math.round(seconds*rate)
  const span = round(period)
  const hop = round(.01)
  const buffer = new Float32Array(rate*(mode==='message'||mode==='paired'?16:4))
  let length=0, cursor=0, start=-1

  function tone(at,wide=false){
    const edge=round(soft?.009:wide?.004:.012)
    const end=at+span-(soft?round(.005):edge)
    let energy=0,count=0
    for(let i=at+edge;i<end;i+=step){energy+=buffer[i]**2;count++}
    if(energy/count<1e-9) return [-1,0]
    let best=0,second=0,index=-1
    for(let k=0;k<16;k++){
      let a=0,b=0
      for(let i=at+edge;i<end;i+=step){
        const next=buffer[i]+factors[k]*a-b
        b=a;a=next
      }
      const power=a*a+b*b-factors[k]*a*b
      if(power>best){second=best;best=power;index=k}
      else if(power>second)second=power
    }
    const quality=2*best/(count*energy)
    return [quality>(soft?.017:.046)?index:-1,quality,2*(best-second)/(count*energy)]
  }
  // A single missing frequency should not hide the whole opening sequence.
  // Require at least six distinct notes in order and cap each contribution.
  function match(at){
    let candidates=allowed.map(shift=>({shift,hits:0,score:0}))
    for(let i=0;i<sync.length;i++){
      const [n,q]=tone(at+round(i*period),true)
      for(const item of candidates){
        if(n===((sync[i]+item.shift)&15)){item.hits++;item.score+=Math.min(q,.8)}
      }
      candidates=candidates.filter(c=>i+1-c.hits<=2)
      if(!candidates.length)return
    }
    return candidates.find(c=>c.hits>=6 && c.score>(soft?.22:.55))
  }
  let missing=0
  function read(offset){
    const frame=new Uint8Array(size+4+parity)
    const confidence=Array(frame.length).fill(1)
    let weak=0
    for(let i=0;i<frame.length*2;i++){
      const [n,,margin]=tone(start+offset+round((sync.length+i)*period))
      confidence[i>>1]=Math.min(confidence[i>>1],n<0?0:margin)
      if(n<0)weak++
      frame[i>>1]=(frame[i>>1]<<4)|(n<0?0:(n-7*i)&15)
    }
    if(offset===0)missing=weak
    if(weak>10)return
    const order=confidence.map((_,i)=>i).sort((a,b)=>confidence[a]-confidence[b])
    // Try normal correction first. Keep two parity bytes in reserve on every retry.
    for(const count of [0,2,4,6,8]){
      const data=recover(frame,order.slice(0,count))
      if(!data)continue
      const payload=data.slice(0,size)
      if(checksum(payload)!==new DataView(data.buffer).getUint32(size))continue
      if(!legacy)return unpack(payload,mode==='paired')
      try{return new TextDecoder('utf-8',{fatal:true}).decode(payload)}catch{}
    }
  }

  return chunk=>{
    if(length+chunk.length>buffer.length) throw Error('Audio buffer overflow')
    buffer.set(chunk,length)
    length+=chunk.length
    const header=round(sync.length*period)
    while(start<0 && cursor+header+span<=length){
      let high=match(cursor)
      if(high){
        start=cursor
        for(let shift=round(.005);shift<=span;shift+=round(.005)){
          const score=match(cursor+shift)
          if(score && score.score>high.score){high=score;start=cursor+shift}
        }
        if(!legacy)size=5+capacities[(mode==='paired'?pairedShifts:shifts).indexOf(high.shift)]
        symbols=count(size)
        report('signal',symbols*period)
      }
      cursor+=hop
    }
    if(start>=0 && length>=start+round(symbols*period)){
      // Retry nearby alignments, always enforcing the complete frame checksum.
      const value=read(0)??read(-hop)??read(soft?round(.005):hop)
      cursor=start+round(symbols*period)-hop
      start=-1
      report(value===undefined?'invalid':'verified',value,missing)
    }
    if(start<0 && cursor>rate/2){
      buffer.copyWithin(0,cursor,length)
      length-=cursor;cursor=0
    }
  }
}
