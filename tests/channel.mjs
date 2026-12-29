import {encode,decoder} from '../dist/signal.mjs'
import assert from 'node:assert/strict'
export const link='https://airbeep-audio-7k3.flowerybamboo128.chatgpt.site/'
export const profiles={
 clean:{},
 desk:{paths:[[.002,.55],[.007,-.33],[.018,.3],[.031,.19]],noise:.003},
 room:{paths:[[.003,.66],[.009,-.58],[.022,.49],[.037,.35],[.052,-.29],[.068,.22]],noise:.005},
 quiet:{gain:.03,noise:.01},
 start:{skip:.045},
 fan:{hum:.08,noise:.007},
 speech:{hum:.03,interference:.034,noise:.004},
 clipped:{gain:4,clip:.22},
 gaps:{gap:.055},
 cut:{cut:true},
 silence:{gain:0}, noise:{gain:0,noise:.2}
}
export function run(packet,style,profile,from=48000,to=44100,seed=1){
  const {gain=.16,noise=0,hum=0,interference=0,skip=0,gap=0,clip=1,cut,paths=[]}=profile
  const x=encode(packet,from,style)
  const offset=seed*113%to+3571
  const y=new Float32Array(Math.ceil(x.length*to/from)+offset+to/3)
  const delays=paths.map(([t,v])=>[Math.round(t*to),v])
  for(let i=0;i<y.length-offset;i++){
    const pos=i*from/to,j=Math.floor(pos)
    if(i/to<skip||i/to>.23&&i/to<.23+gap||cut&&j>x.length*(profile.cutFraction??.45))continue
    y[i+offset]=gain*((x[j]||0)*(1-pos+j)+(x[j+1]||0)*(pos-j))
  }
  for(let i=y.length-1;i>=0;i--){
    const t=i/to
    let v=y[i]
    for(const [d,g] of delays)v+=(y[i-d]||0)*g
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    v+=noise*(seed/2147483648-1)+hum*Math.sin(2*Math.PI*110*t)+interference*Math.sin(2*Math.PI*(810+80*Math.sin(t*4))*t)
    y[i]=Math.max(-clip,Math.min(clip,v))
  }
  const events=[]
  const feed=decoder(to,(kind,data)=>events.push([kind,data]),packet.sealed?'paired':packet.text?'message':'reply')
  for(let i=0;i<y.length;i+=1024)feed(y.subarray(i,i+1024))
  for(const [kind,data] of events)if(kind==='verified')assert.deepEqual(data,packet)
  return events.map(([kind])=>kind).join(' ')||'miss'
}
