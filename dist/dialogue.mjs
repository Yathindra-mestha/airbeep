import {clip} from './continuation.mjs'
import {playbackClock} from './playback.mjs'

export function continuation(rate){
  const bytes=atob(clip)
  const pcm=new Float32Array(bytes.length/2)
  for(let i=0;i<pcm.length;i++){
    const sample=bytes.charCodeAt(i*2)+256*bytes.charCodeAt(i*2+1)
    pcm[i]=(sample<<16)/2147483648
  }
  return Float32Array.from({length:Math.round(rate*pcm.length/24000)},(_,i)=>{
    const pos=i*24000/rate,j=Math.floor(pos),f=pos-j
    return pcm[j]*(1-f)+(pcm[j+1]||0)*f
  })
}

// This clip is local entertainment. It never carries bytes or a receipt.
export function dialogue(button,visual){
  let active
  function stop(){
    const job=active
    if(!job)return
    active=null
    clearTimeout(job.timeout)
    cancelAnimationFrame(job.frame)
    job.source?.disconnect()
    job.ctx?.close()
    visual(null)
    button.dataset.active='false'
    button.textContent='Replay Bankai ending'
  }
  function clear(){stop();button.hidden=true}
  async function open(){
    stop()
    button.hidden=false
    button.dataset.active='true'
    button.style.setProperty('--spoken','0%')
    button.textContent='Stop Bankai ending'
    const job=active={}
    function blocked(){
      if(job!==active)return
      stop()
      button.textContent='Tap to play Bankai ending'
    }
    try{
      const ctx=job.ctx=new AudioContext()
      job.timeout=setTimeout(blocked,1800)
      await ctx.resume()
      if(job!==active)return
      clearTimeout(job.timeout)
      const samples=continuation(ctx.sampleRate)
      const source=job.source=ctx.createBufferSource()
      source.buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate)
      source.buffer.copyToChannel(samples,0)
      source.connect(ctx.destination)
      source.onended=()=>{if(job===active)stop()}
      const start=ctx.currentTime+.01
      source.start(start)
      const clock=playbackClock(ctx,samples,start,'continuation')
      visual(clock)
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        const tick=now=>{
          if(active!==job)return
          const {progress}=clock(now)
          button.style.setProperty('--spoken',progress*100+'%')
          if(progress<1)job.frame=requestAnimationFrame(tick)
        }
        job.frame=requestAnimationFrame(tick)
      }
    }catch{blocked()}
  }
  button.onclick=()=>active?stop():open()
  function replay(){button.hidden=false;button.textContent='Replay Bankai ending'}
  return {stop,clear,open,replay}
}
