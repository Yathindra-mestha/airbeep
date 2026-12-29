// Thirty-two independent 4-FSK bands carry eight bytes per slot. Each tone is on
// a 50 Hz grid, giving a 20 ms observation window plus 6 ms for transitions.
import {fastParity,capacities,shifts,pairedShifts,checksum,unpack,slotSeconds,leadSeconds} from './packet.mjs'
import {recover} from './recovery.mjs'
const slots=4
const atHz=bin=>500+50*bin
const offset=(slot,lane)=>(slot*3+lane+(slot>>2))&3
function header(code){
  const low=code&3, high=code>>2
  const masks=[low,high,low^high,(low+high)&3]
  let seed=451
  return Array.from({length:128},(_,i)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return (masks[(i+Math.floor(i/32))&3]+(seed>>>30))&3
  })
}
export function fastAudio(frame,code,rate){
  const tones=code===null?[]:header(code)
  for(let i=0;i<Math.ceil(frame.length/8);i++){
    for(let lane=0;lane<32;lane++){
      const b=frame[8*i+(lane>>2)]??0
      tones.push(((b>>((lane&3)*2))+offset(i,lane))&3)
    }
  }
  const pcm=new Float32Array(Math.round(rate*slotSeconds*tones.length/32))
  for(let lane=0;lane<32;lane++){
    let phase=lane*lane*Math.PI/8
    for(let s=0;s<tones.length/32;s++){
      const begin=Math.round(s*slotSeconds*rate),end=Math.round((s+1)*slotSeconds*rate)
      const hz=atHz(lane*4+tones[s*32+lane])
      const last=atHz(lane*4+tones[Math.max(0,s-1)*32+lane])
      for(let j=begin;j<end;j++){
        const t=Math.min(1,(j-begin)/(.003*rate))
        const f=last+(hz-last)*(.5-.5*Math.cos(Math.PI*t))
        const fade=Math.min(1,j/(.005*rate),(pcm.length-1-j)/(.004*rate))
        pcm[j]+=.043*fade*Math.sin(phase)
        phase+=2*Math.PI*f/rate
      }
    }
  }
  // Let the speaker wake up before the first synchronization slot.
  const prefix=Math.round(rate*leadSeconds)
  const result=new Float32Array(prefix+pcm.length)
  for(let j=0;j<prefix;j++)result[j]=.065*Math.sin(Math.PI*j/prefix)**2*Math.sin(2*Math.PI*740*j/rate)
  for(let i=0;i<pcm.length;i++)result[prefix+i]=Math.max(-.48,Math.min(.48,pcm[i]))
  return result
}

export function fastReader(rate,report,mode){
  const paired=mode==='paired'
  const codes=paired?[3,12]:mode==='reply'?[shifts[0]]:shifts.slice(1)
  const headers=codes.map(code=>({code,pattern:header(code)}))
  const sample=t=>Math.round(rate*t)
  const hop=sample(.003), step=Math.max(1,Math.floor(rate/16000))
  const coeff=Array.from({length:128},(_,k)=>2*Math.cos(2*Math.PI*atHz(k)*step/rate))
  const buffer=new Float32Array(rate*3)
  let cursor=0,length=0,locked=null
  // Filter low rumble before evaluating relative tone strength. Average samples
  // before decimation to avoid folding high frequency noise into the bands.
  const w=2*Math.PI*350/rate,alpha=Math.sin(w)/Math.SQRT2
  const b=(1+Math.cos(w))/(2*(1+alpha)),a1=-2*Math.cos(w)/(1+alpha),a2=(1-alpha)/(1+alpha)
  let z1=0,z2=0,total=0,tap=0
  const recent=new Float32Array(step)
  function measure(start){
    const from=start+sample(.004),end=start+sample(.024)
    if(from<0||end>length)return
    let energy=0,n=0
    for(let i=from;i<end;i+=step){energy+=buffer[i]**2;n++}
    if(energy<1e-10*n)return
    const bins=[],confidence=[]
    for(let lane=0;lane<32;lane++){
      let best=0,next=0,winner=0
      for(let k=0;k<4;k++){
        const c=coeff[lane*4+k]
        let a=0,b=0
        for(let j=from;j<end;j+=step){
          const v=buffer[j]+c*a-b
          b=a;a=v
        }
        const power=a*a+b*b-c*a*b
        if(power>best){next=best;best=power;winner=k}
        else if(power>next)next=power
      }
      bins.push(winner)
      confidence.push((best-next)/(n*energy))
    }
    return {bins,confidence}
  }
  function match(start){
    let candidates=headers.map(h=>({...h,hits:0,score:0}))
    for(let s=0;s<slots;s++){
      const m=measure(start+sample(s*slotSeconds))
      if(!m)return
      for(const h of candidates){
        for(let lane=0;lane<32;lane++){
          if(m.bins[lane]===h.pattern[s*32+lane]){
            h.hits++
            h.score+=Math.min(.07,m.confidence[lane])
          }
        }
      }
      candidates=candidates.filter(h=>h.hits>=(s+1)*32-30)
      if(!candidates.length)return
    }
    return candidates.filter(h=>h.score>.12).sort((a,b)=>b.score-a.score)[0]
  }
  function read(delta){
    const {start,bytes}=locked
    const frame=new Uint8Array(bytes),quality=Array(bytes).fill(1)
    let weak=0
    for(let i=0;i<Math.ceil(bytes/8);i++){
      const m=measure(start+delta+sample((slots+i)*slotSeconds))
      for(let lane=0;lane<32;lane++){
        const j=8*i+(lane>>2)
        if(j===bytes)break
        const q=m?.confidence[lane]??0
        quality[j]=Math.min(quality[j],q)
        if(q<.0008)weak++
        if(m)frame[j]|=((m.bins[lane]-offset(i,lane))&3)<<((lane&3)*2)
      }
    }
    if(!delta)locked.weak=weak
    if(weak>bytes*2)return
    const order=quality.map((_,i)=>i).sort((a,b)=>quality[a]-quality[b])
    for(const k of [0,2,4,6,8,10,12,14,16,18,20,22,24]){
      const data=recover(frame,order.slice(0,k),fastParity)
      if(!data)continue
      const payload=data.slice(0,-4)
      if(checksum(payload)!==new DataView(data.buffer,data.byteOffset).getUint32(payload.length))continue
      const value=unpack(payload,paired)
      if(value)return value
    }
  }
  return chunk=>{
    if(chunk.length+length>buffer.length)throw Error('Audio buffer overflow')
    for(const x of chunk){
      const v=b*x+z1
      z1=z2-2*b*x-a1*v
      z2=b*x-a2*v
      total+=v-recent[tap]
      recent[tap]=v
      tap=(tap+1)%step
      buffer[length++]=total/step
    }
    while(!locked&&cursor+sample(slots*slotSeconds+.016)<=length){
      let best=match(cursor)
      if(best){
        let start=cursor
        for(let ms=1;ms<=16;ms++){
          const pos=cursor+sample(ms/1000),candidate=match(pos)
          if(candidate && candidate.score>best.score){best=candidate;start=pos}
        }
        const bytes=capacities[(paired?pairedShifts:shifts).indexOf(best.code)]+9+fastParity
        const seconds=(slots+Math.ceil(bytes/8))*slotSeconds
        locked={start,bytes,end:start+sample(seconds)}
        report('signal',seconds)
      }
      cursor+=hop
    }
    if(locked && length>=locked.end){
      const value=read(0)??read(-sample(.003))??read(sample(.003))
      const weak=locked.weak
      cursor=locked.end-hop
      locked=null
      report(value?'verified':'invalid',value,weak)
    }
    if(!locked&&cursor>rate/2){
      buffer.copyWithin(0,cursor,length)
      length-=cursor;cursor=0
    }
  }
}
