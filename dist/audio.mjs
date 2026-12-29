import {playbackClock} from './playback.mjs'
import {chimeAudio} from './chime.mjs'
import {quickStyle,colourSignal,isChime} from './tones.mjs'
import {fastAudio} from './fast.mjs'
import {encode,decoder} from './signal.mjs'

// Keep the processor source in memory so Receive can start after going offline.
const processor = `
class Capture extends AudioWorkletProcessor {
  constructor(){super();this.block=new Float32Array(1024);this.n=0}
  process(inputs){
    const samples=inputs[0][0]
    if(samples)for(const sample of samples){
      this.block[this.n++]=sample
      if(this.n===1024){this.port.postMessage(this.block);this.n=0}
    }
    return true
  }
}
registerProcessor('capture',Capture)`

// Generate a representative data texture without a sync header or payload.
export function previewSignal(rate,style){
  if(isChime(style))return chimeAudio(null,rate,style)
  const texture=Uint8Array.from({length:120},(_,i)=>(i*73+i*i*29+(i>>1))&255)
  return colourSignal(fastAudio(texture,null,rate),rate,style)
}

function output(ctx,message,done,fail,style,onPlayback){
  const source=ctx.createBufferSource()
  // Omit the synchronization sequence and limit previews to a fraction of a frame.
  const samples=message===null
    ? quickStyle(style)
      ? previewSignal(ctx.sampleRate,style)
      : encode('Hello World',ctx.sampleRate,style).slice(Math.round(.55*ctx.sampleRate),Math.round(1.35*ctx.sampleRate))
    : encode(message,ctx.sampleRate,style)
  if(message===null){
    const ramp=Math.round(ctx.sampleRate*.015)
    for(let j=0;j<ramp;j++){
      samples[j]*=j/ramp
      samples[samples.length-j-1]*=j/ramp
    }
  }
  source.buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate)
  source.buffer.copyToChannel(samples,0)
  source.connect(ctx.destination)
  let live=true
  source.onended=()=>{if(live)done()}
  ctx.resume().then(()=>{
    if(!live)return
    const start=ctx.currentTime+.006
    source.start(start)
    if(onPlayback)onPlayback(playbackClock(ctx,samples,start,style))
  }).catch(e=>{if(live)fail(e)})
  return ()=>{live=false;source.disconnect()}
}
export function play(message,done,fail,style,onPlayback){
  const ctx=new AudioContext()
  try{
    const stop=output(ctx,message,done,fail,style,onPlayback)
    return ()=>{stop();ctx.close()}
  }catch(error){ctx.close();throw error}
}

export function listen(report,fail,mode='desk'){
  const ctx=new AudioContext()
  let stream,node,live=true,stopOutput,playing=false,watchdog,ready=false,lastBlock=0,lastMeter=0
  const feed=decoder(ctx.sampleRate,report,mode)
  const stop=()=>{
    live=false
    clearInterval(watchdog)
    stopOutput?.()
    stream?.getTracks().forEach(t=>t.stop())
    node?.disconnect()
    ctx.close()
  }
  async function begin(){
    const resumed=ctx.resume().catch(e=>{if(live)fail(e)})
    if(!navigator.mediaDevices?.getUserMedia)throw Error('secure')
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1}})
    if(!live){stream.getTracks().forEach(t=>t.stop());return}
    stream.getAudioTracks()[0].onended=()=>{if(live)fail(Error('ended'))}
    await resumed
    if(!live)return
    const mic=ctx.createMediaStreamSource(stream)
    const send=(packet,done,style,onPlayback)=>{
      playing=true
      stopOutput=output(ctx,packet,()=>{playing=false;done()},fail,style,onPlayback)
    }
    function consume(samples){
      if(!live||!samples?.length)return
      lastBlock=performance.now()
      if(!ready){
        ready=true
        report('ready',send)
      }
      if(playing||!live)return
      if(mode!=='desk' && mode!=='paired' && lastBlock-lastMeter>100){
        let sum=0
        for(const x of samples)sum+=x*x
        report('level',Math.sqrt(sum/samples.length))
        lastMeter=lastBlock
      }
      try{feed(samples)}catch{if(live)fail(Error('processing'))}
    }
    function fallback(){
      if(!live)return
      try{
        if(node){
          mic.disconnect()
          node.disconnect()
          if(node.port)node.port.onmessage=null
        }
        node=ctx.createScriptProcessor(2048,1,1)
        node.onaudioprocess=e=>consume(e.inputBuffer.getChannelData(0))
        mic.connect(node)
        node.connect(ctx.destination)
        lastBlock=performance.now()
      }catch{fail(Error('stalled'))}
    }
    const url=URL.createObjectURL(new Blob([processor],{type:'text/javascript'}))
    try{
      await ctx.audioWorklet.addModule(url)
      if(!live)return
      node=new AudioWorkletNode(ctx,'capture')
      node.port.onmessage=e=>consume(e.data)
      node.onprocessorerror=fallback
      mic.connect(node)
      node.connect(ctx.destination)
    }catch{
      if(!live)return
      fallback()
    }finally{URL.revokeObjectURL(url)}
    if(!live)return
    lastBlock=performance.now()
    watchdog=setInterval(()=>{
      if(!live||performance.now()-lastBlock<2000)return
      if(node.port)fallback()
      else fail(Error('stalled'))
    },500)
  }
  begin().catch(e=>{if(live)fail(e)})
  return stop
}
