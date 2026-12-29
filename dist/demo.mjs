import {inspectDraft} from './composer.mjs'
import {prepare} from './packet.mjs'
import {savedTone,tones} from './tones.mjs'
import {colours,waveform} from './sound-studio.mjs'
import {playbackClock} from './playback.mjs'
import {transmit,rate,exact} from './demo-engine.mjs'
import {envelope,paintWave} from './demo-wave.mjs'

const $=id=>document.getElementById(id)
const input=$('draft'),canvas=$('signal'),ctx=canvas.getContext('2d')
const seek=$('seek'),slow=$('slow'),send=$('send'),speaker=$('speaker')
const narrow=matchMedia('(max-width: 760px)'),reduce=matchMedia('(prefers-reduced-motion: reduce)')
const examples=['Hello World','https://example.org/hello?from=Airbeep','Hello ಕನ್ನಡ 🌱✨','Echo! '.repeat(34).trim()]
const toneButtons=new Map()
const idleIcon=$('badge').querySelector('path').getAttribute('d')
let tone=savedTone(),audible=false,paused=reduce.matches,running=null,review=null
let levels=null,progress=null,length=0,bend=0,pulse=0,phase=0,last=0,frame=0
const text=(id,value)=>{$(id).textContent=value}
function status(state,title,phone,hint){
  document.body.dataset.state=state
  text('state',title)
  text('phoneState',phone)
  text('phoneHint',hint)
  $('badge').querySelector('path').setAttribute('d',state==='success'?'M6 16l7 7L26 9':state==='error'?'M9 9l14 14M9 23 23 9':idleIcon)
}
function position(p){
  progress=p
  seek.value=Math.round(1000*(p??0))
  const elapsed=((p??0)*length).toFixed(3)+' s'
  text('time',elapsed)
  seek.setAttribute('aria-valuetext',elapsed)
  text('flight',p===null?'Sound wave':p===1?'Complete':Math.round(100*p)+'%')
}
function wake(){
  if(!frame&&!document.hidden)frame=requestAnimationFrame(draw)
}
function draw(now){
  frame=0
  const dt=Math.min(60,now-last)/1000
  if(!running&&!review&&!paused&&now-last<33){wake();return}
  last=now
  if(!paused){phase+=dt;pulse*=.93}
  if(running?.clock){
    const session=running
    position(session.clock(now))
    if(progress===1){
      session.clock=null
      session.played=true
      finish(session)
    }
  }else if(review){
    const p=Math.min(1,(now-review.start)/(4000*length))
    position(p)
    if(p===1)stopReview()
  }
  const ratio=Math.min(2,devicePixelRatio),w=canvas.clientWidth,h=canvas.clientHeight
  if(w&&h){
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
    }
    ctx.setTransform(ratio,0,0,ratio,0,0)
    const reviewing=review||(!running&&levels)
    paintWave(ctx,w,h,{vertical:narrow.matches,colour:colours[tone],levels,
      time:reviewing?progress*5:phase,progress:paused&&running?null:progress,
      bend:paused?0:bend,burst:pulse})
  }
  if(running?.clock||review||(!paused&&!levels))wake()
}
function stopReview(){
  review=null
  slow.textContent='¼× replay'
}
function motion(pausedNow){
  paused=pausedNow
  if(paused)stopReview()
  const label=paused?'Resume motion':'Pause motion'
  $('motion').title=label
  $('motion').setAttribute('aria-label',label)
  $('motion').querySelector('path').setAttribute('d',paused?'M7 4 20 12 7 20Z':'M8 5v14m8-14v14')
  wake()
}
function controls(busy){
  input.readOnly=busy
  speaker.disabled=busy
  for(const button of document.querySelectorAll('[data-example],#tones button'))button.disabled=busy
  send.querySelector('span').textContent=busy?'Cancel':levels?'Send again':'Send demo'
  seek.disabled=slow.disabled=busy||!levels
}
function reset(){
  stopReview()
  levels=null
  length=0
  position(null)
  controls(false)
  $('output').hidden=true
  text('output','')
  text('elapsed','—')
  const info=inspectDraft(input.value,tone)
  send.disabled=!info.valid
  text('kind',info.kind)
  text('fit',info.status)
  $('fit').classList.toggle('over',!info.valid)
  text('seconds',info.seconds||'—')
  const details=info.valid?prepare(input.value):null
  const bytes=n=>n+(n===1?' byte':' bytes')
  text('original',details?bytes(details.raw):'—')
  text('packed',details?bytes(details.content.length):'—')
  text('saving',details?.compressed?Math.round(100*(1-details.content.length/details.raw))+'% saved':'')
  status('idle',info.valid?'Ready to send':'Check message','Waiting','Virtual receiver')
  text('note','Edit the laptop message or pick a sample. Try Repeat to see lossless compression.')
  pulse=1
  wake()
}
function release(session){
  if(session!==running)return
  running=null
  clearTimeout(session.timeout)
  session.worker?.terminate()
  session.audio?.close().catch(()=>{})
  controls(false)
}
function fail(session,note){
  if(running!==session)return
  release(session)
  reset()
  status('error','Demo interrupted','No match','Nothing displayed')
  text('note',note)
  send.querySelector('span').textContent='Retry demo'
}
function finish(session){
  if(running!==session)return
  if(!session.decoded||!session.played){
    if(session.played)status('checking','Checking the audio','Checking…','Comparing the result')
    return
  }
  const {packet,decoded:{result,ms}}=session
  if(!exact(packet,result))return fail(session,'The decoded text or transfer ID did not match. Try again.')
  release(session)
  text('output',result.text)
  $('output').hidden=false
  $('output').scrollTop=0
  text('elapsed',ms.toFixed(1)+' ms')
  status('success','Exact match','Verified','Text and ID matched')
  text('note','Drag the timeline or replay at quarter speed to inspect the sound. Replays are silent.')
  wake()
}
async function start(){
  if(running){release(running);reset();return}
  if(send.disabled)return
  reset()
  const session=running={}
  controls(true)
  status('encoding','Encoding text','Waiting','Preparing the signal')
  session.timeout=setTimeout(()=>fail(session,'The demo took too long. Keep this tab open and try again.'),10000)
  try{
    if(audible){
      const audio=session.audio=new AudioContext()
      await audio.resume()
      if(running!==session)return
    }
    const {packet,samples,seconds}=transmit(input.value,tone)
    session.packet=packet
    length=seconds
    levels=envelope(samples)
    const worker=session.worker=new Worker(new URL('./demo-worker.mjs',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      if(running!==session)return
      session.decoded=data
      finish(session)
    }
    worker.onerror=()=>fail(session,'The local decoder could not start. Reload the demo and try again.')
    // Send only audio to the decoder. The comparison stays on this side.
    worker.postMessage(samples)
    if(session.audio){
      const audio=session.audio,source=audio.createBufferSource()
      source.buffer=audio.createBuffer(1,samples.length,rate)
      source.buffer.copyToChannel(samples,0)
      source.connect(audio.destination)
      const at=audio.currentTime+.02
      const clock=playbackClock({sampleRate:rate,get currentTime(){return audio.currentTime},
        getOutputTimestamp:audio.getOutputTimestamp?.bind(audio),outputLatency:audio.outputLatency,baseLatency:audio.baseLatency},samples,at,tone)
      source.start(at)
      session.clock=now=>clock(now).progress
    }else{
      const at=performance.now()
      session.clock=now=>Math.max(0,Math.min(1,(now-at)/(1000*seconds)))
    }
    status('playing',audible?'Playing signal':'Simulating sound','Decoding…','Virtual receiver')
    text('note','The virtual phone receives only the audio samples.')
    position(0)
    wake()
  }catch{
    fail(session,audible?'Could not start playback. Switch to Silent and retry.':'Could not run the demo. Reload and try again.')
  }
}
function select(name){
  tone=name
  document.documentElement.style.setProperty('--tone',colours[name])
  for(const [id,button] of toneButtons)button.setAttribute('aria-pressed',String(id===tone))
  reset()
}
for(const [name,colour] of Object.entries(colours)){
  const button=document.createElement('button')
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 216 36')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS(svg.namespaceURI,'path')
  svg.append(path)
  button.style.setProperty('--ink',colour)
  button.append(svg,tones[name][0])
  button.onclick=()=>select(name)
  toneButtons.set(name,button)
  $('tones').append(button)
  requestAnimationFrame(()=>path.setAttribute('d',waveform(name)))
}
for(const button of document.querySelectorAll('[data-example]')){
  button.onclick=()=>{
    input.value=examples[button.dataset.example]
    input.scrollTop=0
    reset()
  }
}
input.oninput=reset
input.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&!e.repeat&&!running){
    e.preventDefault()
    send.click()
  }
}
send.onclick=start
speaker.onclick=()=>{
  audible=!audible
  speaker.setAttribute('aria-pressed',String(audible))
  speaker.querySelector('span').textContent=audible?'Sound on':'Silent'
  $('volume').setAttribute('d',audible?'M16 8q4 4 0 8m3-11q7 7 0 14':'m16 9 6 6m0-6-6 6')
  $('warning').hidden=!audible
}
slow.onclick=()=>{
  if(review){stopReview();return}
  if(paused)motion(false)
  const resume=progress<1?progress:0
  review={start:performance.now()-resume*4000*length}
  slow.textContent='Pause'
  wake()
}
seek.oninput=()=>{stopReview();position(Number(seek.value)/1000);wake()}
canvas.onpointermove=e=>{
  const box=canvas.getBoundingClientRect()
  bend=2*(narrow.matches?(e.clientX-box.left)/box.width:(e.clientY-box.top)/box.height)-1
  wake()
}
canvas.onpointerleave=()=>{bend=0;wake()}
canvas.onpointerdown=()=>{pulse=1;wake()}
$('motion').onclick=()=>motion(!paused)
reduce.onchange=()=>motion(reduce.matches)
window.addEventListener('resize',wake)
function suspend(){
  stopReview()
  if(running){release(running);reset();text('note','The demo stopped when the tab was hidden. Send again when ready.')}
  if(audible)speaker.click()
  cancelAnimationFrame(frame)
  frame=0
}
window.addEventListener('pagehide',suspend)
window.addEventListener('pageshow',wake)
document.addEventListener('visibilitychange',()=>document.hidden?suspend():wake())
motion(reduce.matches)
select(tone)
