import {bankaiVoice} from './bankai-voice.mjs'
import {continuation} from './dialogue.mjs'
import {longEncode,longDecode} from './long-code.mjs'
import {checksum,unpack} from './packet.mjs'
import {protect,recover} from './recovery.mjs'
import {colourSignal,chimeSeconds} from './tones.mjs'

// A quiet, continuous band of sound under the bell. Data changes phase,
// never jumps between pitches. Each group starts with a reference so the
// receiver can measure the room's effect on each frequency independently.
const bands=128,groups=6,period=.030,lead=.030,windowSize=.020
const bits=groups*3*bands, bytes=143, parity=6
const sync=[1,1,-1,1,-1,-1]
const signs=[],positions=Array.from({length:bits},(_,i)=>i)
let seed=417
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
for(let i=bits-1;i>=0;i--){
  const j=Math.floor(random()*(i+1))
  ;[positions[i],positions[j]]=[positions[j],positions[i]]
  signs.push(random()>.5?1:-1)
}
const parityBit=n=>{n^=n>>4;n^=n>>2;return (n^(n>>1))&1}
const a=Int8Array.from({length:128},(_,i)=>1-2*parityBit(i&121))
const b=Int8Array.from({length:128},(_,i)=>1-2*parityBit(i&91))
function spread(frame){
  const span=frame.length<=28?35:frame.length<=64?71:bytes
  const data=new Uint8Array(span-parity)
  data[0]=frame.length
  data.set(frame,1)
  const input=protect(data,parity),out=new Int8Array(bits)
  if(span===bytes)return longEncode(input,longOrder)
  let state=0
  for(let i=0;i<bits/2;i++){
    const j=i%((span+1)*8)
    state=((state<<1)|((input[j>>3]>>(j%8))&1))&127
    out[positions[2*i]]=a[state]
    out[positions[2*i+1]]=b[state]
  }
  return out
}
// Soft-decision convolutional decoder. A final independent checksum is
// mandatory even when the best candidate has a high correlation score.
function readBits(input,span){
  const count=(span+1)*8
  let old=new Float64Array(64).fill(-Infinity),next=new Float64Array(64)
  old[0]=0
  const path=new Uint8Array(count*64)
  for(let i=0;i<count;i++){
    let x=0,y=0
    for(let j=i;j<bits/2;j+=count){x+=input[positions[2*j]];y+=input[positions[2*j+1]]}
    for(let j=0;j<64;j++){
      const d=x*a[j]+y*b[j],p=j>>1,left=old[p]+d,right=old[p+32]-d
      next[j]=Math.max(left,right)
      path[i*64+j]=left>=right?p:p+32
    }
    ;[next,old]=[old,next]
  }
  const out=new Uint8Array(span)
  let state=0
  for(let i=count-1;i>=0;i--){
    if(i<span*8)out[i>>3]|=(state&1)<<(i%8)
    state=path[i*64+state]
  }
  return out
}
const phases=Array.from({length:bands},()=>random()*Math.PI*2)
const longOrder=Array.from({length:bits*2},(_,i)=>i)
for(let i=longOrder.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1))
  ;[longOrder[i],longOrder[j]]=[longOrder[j],longOrder[i]]
}
const frequency=k=>(k+27)*50
let cached
function basis(rate){
  if(cached?.rate===rate)return cached
  const n=Math.round(rate*windowSize)
  const waves=phases.map((phase,k)=>Float32Array.from({length:n},(_,i)=>Math.sin(phase+2*Math.PI*frequency(k)*i/rate)))
  const quadrature=phases.map((phase,k)=>Float32Array.from({length:n},(_,i)=>Math.cos(phase+2*Math.PI*frequency(k)*i/rate)))
  const pilot=Float32Array.from({length:n},(_,i)=>waves.reduce((sum,w)=>sum+w[i],0))
  return cached={rate,waves,quadrature,pilot,n}
}
export function chimeAudio(frame,rate,style){
  if(rate<40000)throw Error('sample-rate')
  if(!frame&&style==='bankai')return bankaiVoice(rate)
  const {waves,quadrature,pilot,n}=basis(rate)
  const samples=new Float32Array(Math.round(chimeSeconds*rate))
  const data=frame?spread(frame):new Int8Array(bits).fill(1)
  // Short frames repeat their bits, so they need less energy than the
  // reference used to find the start of each group in a noisy room.
  const voice=style==='bankai'
  const fullFrame=data.length>bits
  const gain=voice&&!fullFrame ? (frame.length<=28 ? .055 : .145) : 1
  for(let slot=0;slot<groups*4;slot++){
    const start=Math.round((lead+slot*period)*rate),end=Math.round((lead+(slot+1)*period)*rate)
    const part=slot%4,base=(Math.floor(slot/4)*3+part-1)*bands
    const level=voice&&!part ? (fullFrame ? 1.06 : frame.length<=28 ? .088 : .165) : gain
    const block=new Float32Array(n)
    if(!part&&frame)for(let j=0;j<n;j++)block[j]=sync[slot>>2]*pilot[j]
    else for(let k=0;k<bands;k++){
      const index=Math.max(base,0)+k
      const weight=frame?signs[index]*data[index]:signs[(slot*97+3*k)%bits]
      const wave=waves[k]
      if(data.length>bits){
        const q=quadrature[k],b=data[bits+index]*signs[bits-1-index]
        for(let i=0;i<n;i++)block[i]+=(wave[i]*weight+q[i]*b)*Math.SQRT1_2
      }else for(let i=0;i<n;i++)block[i]+=wave[i]*weight
    }
    for(let i=start;i<end;i++){
      const edge=Math.min(1,(i-start)/(.0015*rate),(end-1-i)/(.0015*rate))
      samples[i]=block[(i-start)%n]*level*(data.length>bits ? .017 : .013)*Math.sin(edge*Math.PI/2)**2
    }
  }
  if(style==='continuation'){
    const speech=continuation(rate)
    const alpha=1-Math.exp(-2*Math.PI*1550/rate)
    // Repeat the same receipt under the next phrase. The sender stops
    // listening on the first verified reply, even if the second is still playing.
    for(const offset of [0,Math.round(rate*1.18)]){
      let low=speech[offset]
      for(let i=0;i<samples.length;i++){
        const j=offset+i
        low+=alpha*(speech[j]-low)
        const fade=Math.min(1,i/(.012*rate),(samples.length-1-i)/(.015*rate))
        speech[j]+=fade*(low-speech[j]+samples[i]*.17)
      }
    }
    return speech
  }
  return colourSignal(samples,rate,style,voice ? frame.length : 0)
}
export function chimeReader(rate,report,mode){
  if(rate<40000)return ()=>{}
  const {pilot,n}=basis(rate),sample=t=>Math.round(t*rate)
  const stride=1
  const buffer=new Float32Array(2*rate)
  const samples=Math.ceil(n/stride)
  const bins=phases.map((_,k)=>{
    const w=2*Math.PI*frequency(k)*stride/rate
    return [Float32Array.from({length:samples},(_,i)=>Math.cos(w*i)),Float32Array.from({length:samples},(_,i)=>Math.sin(w*i))]
  })
  // Suppress the bell itself when locating the quiet reference.
  const filter=()=>{
    const stages=Array.from({length:4},(_,j)=>{
      const w=2*Math.PI*1550/rate,alpha=Math.sin(w)*Math.cos((2*j+1)*Math.PI/16)
      const b=(1+Math.cos(w))/(2*(1+alpha)),a1=-2*Math.cos(w)/(1+alpha),a2=(1-alpha)/(1+alpha)
      let u=0,v=0
      return x=>{const y=b*x+u;u=v-2*b*x-a1*y;v=b*x-a2*y;return y}
    })
    return x=>{for(const fn of stages)x=fn(x);return x}
  }
  const clean=filter(),refFilter=filter()
  pilot.forEach(refFilter)
  const ref=pilot.map(refFilter)
  const norm=ref.reduce((s,x)=>s+x*x,0)
  let cursor=2,length=0,start=null
  function match(at,step=3){
    let sum=0,power=0
    for(let i=0;i<n;i+=step){
      const j=at+i,x=buffer[j]
      sum+=x*ref[i];power+=x*x
    }
    return power>1e-10?sum/Math.sqrt(norm*power/step):0
  }
  function read(shift){
    const soft=new Float32Array(bits*2),scores=[]
    const rs=[],is=[]
    for(let slot=0;slot<groups*4;slot++){
      const re=new Float32Array(bands),im=new Float32Array(bands)
      rs.push(re);is.push(im)
      const at=start+sample(slot*period+shift)
      if(at<0||at+n>length)return
      for(let k=0;k<bands;k++){
        const [c,s]=bins[k]
        let x=0,y=0
        for(let i=0;i<samples;i++){
          const v=buffer[at+i*stride]
          x+=v*c[i];y+=v*s[i]
        }
        const polarity=slot%4?1:sync[slot>>2]
        re[k]=x*polarity;im[k]=y*polarity
      }
    }
    const phases=[]
    for(let g=0;g<groups;g++){
      let p=0,q=0
      for(let k=0;k<bands;k++){
        const norm=Math.hypot(rs[g*4][k],is[g*4][k])*Math.hypot(rs[0][k],is[0][k])+1e-9
        p+=(rs[g*4][k]*rs[0][k]+is[g*4][k]*is[0][k])/norm
        q+=(is[g*4][k]*rs[0][k]-rs[g*4][k]*is[0][k])/norm
      }
      phases.push(Math.atan2(q,p))
    }
    // Refine pilot alignment against all six groups. A single loud
    // consonant in the first group must not set the phase of every bit.
    const avgX=new Float32Array(bands),avgY=new Float32Array(bands)
    for(let g=0;g<groups;g++){
      const c=Math.cos(phases[g]),s=Math.sin(phases[g])
      for(let k=0;k<bands;k++){
        const x=rs[g*4][k],y=is[g*4][k],norm=Math.hypot(x,y)+1e-8
        avgX[k]+=(x*c+y*s)/norm
        avgY[k]+=(y*c-x*s)/norm
      }
    }
    for(let g=0;g<groups;g++){
      let p=0,q=0
      for(let k=0;k<bands;k++){
        const x=rs[g*4][k],y=is[g*4][k],norm=Math.hypot(x,y)+1e-8
        p+=(x*avgX[k]+y*avgY[k])/norm
        q+=(y*avgX[k]-x*avgY[k])/norm
      }
      phases[g]=Math.atan2(q,p)
    }
    // Estimate echo and interference independently in each band.
    const reliability=Float32Array.from({length:bands},(_,k)=>{
      let x=0,y=0,energy=0
      for(let g=0;g<groups;g++){
        const r=rs[4*g][k],m=is[4*g][k],c=Math.cos(phases[g]),s=Math.sin(phases[g])
        x+=r*c+m*s;y+=m*c-r*s
        energy+=r*r+m*m
      }
      return (x*x+y*y)/(groups*energy+1e-10)
    })
    for(let slot=0;slot<groups*4;slot++){
      const part=slot%4
      if(!part)continue
      const base=(Math.floor(slot/4)*3+part-1)*bands
      for(let k=0;k<bands;k++){
        let x=rs[slot][k],y=is[slot][k],r=0,m=0
        for(let g=0;g<groups;g++){
          const theta=phases[slot>>2]-phases[g]
          r+=(rs[g*4][k]*Math.cos(theta)-is[g*4][k]*Math.sin(theta))/groups
          m+=(is[g*4][k]*Math.cos(theta)+rs[g*4][k]*Math.sin(theta))/groups
        }
        const den=Math.pow(1e-9+x*x+y*y+r*r+m*m,.78)
        const index=base+k
        soft[index]=(x*r+y*m)*signs[index]/den
        soft[bits+index]=(x*m-y*r)*signs[bits-1-index]/den
        scores.push(Math.abs(soft[index]))
      }
    }
    const cap=scores.sort((x,y)=>x-y)[Math.floor(bits*.76)]
    for(let i=0;i<soft.length;i++)soft[i]=Math.max(-cap,Math.min(cap,soft[i]))
    const weighted=soft.map((v,i)=>v*reliability[i%bands]**1.4)
    return verify(weighted)??verify(soft)
  }
  function verify(soft){
    for(const span of [35,71,bytes]){
      const packet=decodeSpan(soft,span)
      if(packet)return packet
    }
  }
  function decodeSpan(soft,span){
    const guess=span===bytes?longDecode(soft,longOrder):readBits(soft,span)
    const data=recover(guess,[],parity)
    if(!data||data[0]<9||data[0]>data.length-1||data.slice(1+data[0]).some(Boolean))return
    const payload=data.slice(1,data[0]-3)
    if(checksum(payload)!==new DataView(data.buffer,data.byteOffset).getUint32(data[0]-3))return
    const value=unpack(payload,mode==='paired',mode==='nearby')
    if(value&&((mode==='reply')===(typeof value.accepted==='boolean')))return value
  }
  return chunk=>{
    for(const x of chunk)buffer[length++]=clean(x)
    const gap=sample(4*period)
    while(start===null&&cursor+4*gap+n+sample(.012)<length){
      if(Math.abs(match(cursor))>.13&&Math.abs(match(cursor+gap))>.10){
        const score=at=>Math.abs(match(at,1)+match(at+gap,1)-match(at+2*gap,1)+match(at+3*gap,1)-match(at+4*gap,1))
        if(score(cursor)>.60){
          let best=.84
          for(let i=cursor;i<cursor+sample(.010);i++){
            const s=score(i)
            if(s>best){best=s;start=i}
          }
          if(start!==null){
            report('signal',chimeSeconds-lead)
            break
          }
        }
      }
      cursor+=Math.max(1,Math.floor(rate/24000))
    }
    if(start!==null&&length>=start+sample(groups*4*period)){
      const value=read(.007)??read(.005)??read(.009)??read(.003)??read(-.001)
      cursor=start+sample(groups*4*period)-stride
      start=null
      report(value?'verified':'invalid',value,0)
    }
    if(start===null&&cursor>rate*.5){
      buffer.copyWithin(0,cursor-2,length)
      length-=cursor-2;cursor=2
    }
  }
}



