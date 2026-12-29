import {rate} from './demo-engine.mjs'
const size=1024,bins=size/4,columns=220
const windowFn=Float64Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(size-1)))
const reverse=Uint16Array.from({length:size},(_,i)=>parseInt(i.toString(2).padStart(10,'0').split('').reverse().join(''),2))
const cos=Float64Array.from({length:size/2},(_,i)=>Math.cos(-2*Math.PI*i/size))
const sin=Float64Array.from({length:size/2},(_,i)=>Math.sin(-2*Math.PI*i/size))
// 1024-point Hann-windowed FFT. Show the lower 12 kHz, including all
// Airbeep carriers. Amplitudes are relative to a full-scale sinusoid.
export function spectrum(samples,position){
  const x=new Float64Array(size),y=new Float64Array(size)
  const offset=Math.round(position*(samples.length-1))-size/2
  for(let j=0;j<size;j++)x[reverse[j]]=(samples[offset+j]||0)*windowFn[j]
  for(let span=2;span<=size;span*=2){
    const half=span/2
    for(let start=0;start<size;start+=span){
      for(let k=0;k<half;k++){
        const a=start+k,b=a+half,idx=k*size/span
        const re=x[b]*cos[idx]-y[b]*sin[idx],im=x[b]*sin[idx]+y[b]*cos[idx]
        x[b]=x[a]-re;y[b]=y[a]-im
        x[a]+=re;y[a]+=im
      }
    }
  }
  return Float32Array.from({length:bins},(_,k)=>20*Math.log10(Math.max(1e-6,Math.hypot(x[k],y[k])*4/size)))
}
export function peakHz(values){
  let k=0
  for(let i=1;i<values.length;i++)if(values[i]>values[k])k=i
  return values[k]<=-100?null:Math.round(k*rate/size)
}
const ramp=[[11,13,21],[24,32,68],[48,74,141],[70,194,208],[255,137,42],[255,235,168],[255,255,253]]
function heatmap(samples){
  const surface=document.createElement('canvas')
  surface.width=columns;surface.height=bins
  const ctx=surface.getContext('2d'),pixels=ctx.createImageData(columns,bins)
  for(let x=0;x<columns;x++){
    const levels=spectrum(samples,x/(columns-1))
    for(let k=0;k<bins;k++){
      const v=Math.max(0,Math.min(5.999,(levels[k]+90)/14))
      const j=Math.floor(v),f=v-j,i=((bins-1-k)*columns+x)*4
      for(let c=0;c<3;c++)pixels.data[i+c]=ramp[j][c]*(1-f)+ramp[j+1][c]*f
      pixels.data[i+3]=255
    }
  }
  ctx.putImageData(pixels,0,0)
  return surface
}
function line(ctx,w,h,data,colour,frequency){
  ctx.beginPath()
  if(frequency){
    for(let k=0;k<data.length;k++)ctx.lineTo(k*w/(data.length-1),h*(1-Math.max(0,(data[k]+96)/96)))
  }else{
    for(let x=0;x<w;x++){
      let low=1,high=-1
      for(let i=Math.floor(x*data.length/w);i<Math.floor((x+1)*data.length/w);i++){
        low=Math.min(low,data[i]);high=Math.max(high,data[i])
      }
      ctx.moveTo(x,h*(.5-.47*high));ctx.lineTo(x,h*(.5-.47*low)+.6)
    }
  }
  ctx.strokeStyle=colour;ctx.lineWidth=frequency?1.6:1;ctx.stroke()
}
export function plot(canvas){
  const ctx=canvas.getContext('2d')
  let cached,heat
  return (raw,recording,mode,position)=>{
    const ratio=Math.min(2,window.devicePixelRatio||1)
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return null
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
    }
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.clearRect(0,0,w,h)
    if(!recording){cached=heat=null;return null}
    const frequency=mode==='Spectrum',map=mode==='Spectrogram'
    const values=spectrum(recording,position)
    if(map){
      if(cached!==recording){heat=heatmap(recording);cached=recording}
      ctx.drawImage(heat,0,0,w,h)
    }
    ctx.beginPath()
    for(let i=1;i<12;i++){ctx.moveTo(w*i/12,0);ctx.lineTo(w*i/12,h)}
    for(let i=1;i<8;i++){ctx.moveTo(0,h*i/8);ctx.lineTo(w,h*i/8)}
    ctx.strokeStyle='#ffffff17';ctx.lineWidth=1;ctx.stroke()
    if(!map){
      // A short persistence glow makes overlapping traces visible.
      ctx.save()
      ctx.globalCompositeOperation='lighter'
      line(ctx,w,h,frequency?spectrum(raw,position):raw,'#bd6925',frequency)
      line(ctx,w,h,frequency?values:recording,'#36aec3',frequency)
      ctx.restore()
    }
    if(!frequency){
      const x=position*w
      ctx.fillStyle='#ffffff0a';ctx.fillRect(0,0,x,h)
      ctx.fillStyle='#fff';ctx.fillRect(x-1,0,2,h)
      ctx.beginPath();ctx.moveTo(x-6,0);ctx.lineTo(x+6,0);ctx.lineTo(x,9);ctx.fill()
    }
    return peakHz(values)
  }
}
