import {paintBankai} from './bankai.mjs'
// Derive both the travelling shape and the playhead from the exact buffer
// sent to the speaker. Keep message data out of the visualizer.
export function playbackClock(ctx,samples,start,style){
  const rate=ctx.sampleRate,duration=samples.length/rate
  const envelope=new Float32Array(180)
  let peak=1e-8
  for(let i=0;i<envelope.length;i++){
    let sum=0
    const a=Math.floor(i*samples.length/envelope.length)
    const b=Math.floor((i+1)*samples.length/envelope.length)
    for(let j=a;j<b;j++)sum+=samples[j]*samples[j]
    peak=Math.max(peak,envelope[i]=Math.sqrt(sum/(b-a)))
  }
  for(let i=0;i<envelope.length;i++)envelope[i]/=peak
  let last=0
  return now=>{
    const stamp=ctx.getOutputTimestamp?.()
    const audible=stamp?.performanceTime>0&&stamp.contextTime>0
      ? stamp.contextTime+Math.max(0,now-stamp.performanceTime)/1000
      : ctx.currentTime-(ctx.outputLatency||0)-(ctx.baseLatency||0)
    const progress=last=Math.min(1,Math.max(last,(audible-start)/duration))
    const at=Math.min(samples.length-1,Math.floor(progress*samples.length))
    const power=envelope[Math.floor(progress*(envelope.length-1))]
    return {style,progress,power,envelope,trace:u=>{
      const j=at-Math.round((progress-u)*rate*.017)
      return j<0||j>=samples.length?0:Math.tanh(samples[j]/(peak*1.7))
    }}
  }
}

// Show the recent waveform under a bright moving head. The full envelope
// remains visible behind it, including gaps between the individual notes.
export function paintPlayback(ctx,w,h,accent,frame){
  if(frame.style==='bankai')return paintBankai(ctx,w,h,frame)
  if(frame.style==='continuation')return paintBankai(ctx,w,h,frame)
  const {progress,power,envelope,trace}=frame
  const width=w*.87,height=h*.36,x0=-width/2,head=x0+progress*width
  ctx.save()
  ctx.strokeStyle=accent
  ctx.fillStyle=accent
  ctx.lineCap='round'
  for(let i=0;i<envelope.length;i++){
    const u=i/(envelope.length-1),x=x0+width*u
    const d=progress-u
    const travel=Math.exp(-Math.pow(d/.14,2))
    const y=1+height*(.24+.45*travel)*envelope[i]
    ctx.globalAlpha=(d<0?.13:.39)+travel*.35
    ctx.lineWidth=Math.max(1,width/290)
    ctx.beginPath();ctx.moveTo(x,-y);ctx.lineTo(x,y);ctx.stroke()
  }
  ctx.globalCompositeOperation='lighter'
  for(let strand=-5;strand<=5;strand++){
    ctx.beginPath()
    ctx.globalAlpha=strand===0?.95:.28
    ctx.lineWidth=strand===0?2:1.1
    for(let i=0;i<=200;i++){
      const d=(200-i)*.0022,u=progress-d
      if(u<0)continue
      const fade=Math.cos(d/.44*Math.PI/2)**2
      const y=height*fade*(trace(u+strand*.002)*.72+strand*.04*power)
      ctx.lineTo(x0+width*u,y)
    }
    ctx.stroke()
  }
  ctx.globalAlpha=1
  ctx.shadowColor=accent
  ctx.shadowBlur=14
  ctx.beginPath();ctx.arc(head,0,3+power*4,0,Math.PI*2);ctx.fill()
  ctx.strokeStyle=accent
  ctx.globalAlpha=.45
  ctx.beginPath();ctx.arc(head,0,10+power*19,0,Math.PI*2);ctx.stroke()
  ctx.restore()
}
