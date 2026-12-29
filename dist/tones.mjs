import {bankaiVoice} from './bankai-voice.mjs'
// Original notification envelopes are mixed with quiet phase variations in the audible band.
export const tones={
  fast:['Fast · Desk','The familiar Airbeep signal'],
  gentle:['Fast · Softer','The familiar signal at a lower level'],
  dew:['Dew','Two light, rising drops'],
  bloom:['Bloom','A warm, rounded chime'],
  bankai:['Bankai','Japanese voice with a crimson burst'],
  drift:['Drift','A gentle falling tone']
}
export const chimeSeconds=.750
export const isChime=name=>['dew','bloom','drift','bankai'].includes(name)
export const quickStyle=name=>Object.hasOwn(tones,name)
export function savedTone(){
  try{
    const name=localStorage.getItem('airbeep.sound12')
    if(Object.hasOwn(tones,name))return name

  }catch{}
  return 'bloom'
}
export function colourSignal(samples,rate,style,frameLength=0){
  if(style==='fast')return samples
  if(style==='gentle'){
    for(let i=0;i<samples.length;i++)samples[i]*=.65
    return samples
  }
  const speech=style==='bankai'?bankaiVoice(rate):null
  const fullFrame=frameLength>64
  if(speech&&frameLength>28){
    // Reduce upper speech harmonics competing with the longest payloads.
    const passes=fullFrame?2:1
    for(let pass=0;pass<passes;pass++){
      let y=0
      const a=1-Math.exp(-2*Math.PI*2800/rate)
      for(let i=0;i<speech.length;i++)speech[i]=y+=a*(speech[i]-y)
      y=0
      for(let i=speech.length-1;i>=0;i--)speech[i]=y+=a*(speech[i]-y)
    }
  }
  const length=samples.length/rate
  const layers=style==='dew'
    ? [[784,0,.105,.008,6],[1174.66,.22,.086,.009,5.8]]
    : style==='bloom'
    ? [[523.25,0,.082,.014,4],[784,.015,.068,.018,4.7],[1046.5,.065,.036,.023,5.4]]
    : [[1108.73,0,.084,.009,8],[830.61,.19,.095,.013,5],[415.3,.19,.057,.021,5.1]]
  for(let i=0;i<samples.length;i++){
    const t=i/rate
    if(speech){
      // Taper the data during the consonant gap and quiet tail.
      const mask=Math.min(1,Math.abs(t-.378)/.052,Math.max(0,(.739-t)/.128))
      // Fade out the last carrier as the recording falls silent.
      const tail=fullFrame?1:Math.min(1,Math.max(0,(.744-t)/.023))
      const envelope=fullFrame ? .045+.033*mask : (.53+.47*mask)*tail
      samples[i]=speech[i]+samples[i]*envelope
      continue
    }
    let note=0
    for(const [hz,delay,amp,attack,decay] of layers){
      const age=t-delay*length
      if(age<=0)continue
      const rise=Math.sin(Math.PI*.5*Math.min(1,age/attack))
      note+=amp*rise*rise*Math.exp(-age*decay)*Math.sin(2*Math.PI*hz*age)
    }
    const release=Math.sin(Math.PI*.5*Math.min(1,(samples.length-1-i)/(rate*.085)))
    samples[i]=note*release*release+samples[i]*.135
  }
  // Discard upper-band leakage from symbol boundaries. The symmetric
  // window has no net delay, keeping the bell and visual clock aligned.
  const half=Math.ceil(rate*.001),cutoff=7700/rate
  const kernel=Float64Array.from({length:half+1},(_,i)=>{
    if(!i)return 2*cutoff
    const angle=Math.PI*i/half
    return Math.sin(2*Math.PI*cutoff*i)/(Math.PI*i)*(.42+.5*Math.cos(angle)+.08*Math.cos(2*angle))
  })
  const padded=new Float32Array(samples.length+2*half)
  padded.set(samples,half)
  for(let i=0;i<samples.length;i++){
    const j=i+half
    let value=padded[j]*kernel[0]
    for(let k=1;k<=half;k++)value+=(padded[j-k]+padded[j+k])*kernel[k]
    samples[i]=value
  }
  return samples
}
