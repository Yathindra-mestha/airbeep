import {clean,scenes,source,simulate} from './lab-engine.mjs'
import {plot} from './lab-plot.mjs'
import {exact} from './demo-engine.mjs'
import {tones,savedTone} from './tones.mjs'
import {colours} from './sound-studio.mjs'
import {inspectDraft} from './composer.mjs'

const $=id=>document.getElementById(id)
function el(tag,text=''){
  const node=document.createElement(tag)
  node.textContent=text
  return node
}
const randomId=()=>crypto.getRandomValues(new Uint32Array(1))[0]
const id=randomId(),names=Object.keys(colours)
const draw=plot($('plot')),hint=$('compareHint').textContent
let settings={...clean},seed=17,raw,recording,currentTone,verified=null
let mode='Spectrogram',step=1,frame,worker,timer,timeout
const examples=['Hello World','https://example.org/waves?color=orange#listen','Echo! '.repeat(25),'Hello · नमस्ते · こんにちは 🌊']
for(const key of names){
  const option=el('option',tones[key][0])
  option.value=key
  $('tone').append(option)
}
$('tone').value=savedTone()
for(const b of document.querySelectorAll('[data-sample]'))b.onclick=()=>{
  $('message').value=examples[b.dataset.sample]
  refresh()
}
for(const name of Object.keys(scenes)){
  const button=el('button',name)
  button.onclick=()=>{settings={...scenes[name]};refresh()}
  $('presets').append(button)
}
const labels={strength:'Signal strength',noise:'Background noise',echo:'Echo',interference:'Interference',distortion:'Distortion',dropout:'Missing audio'}
for(const [key,name] of Object.entries(labels)){
  const label=el('label'),line=el('span'),input=el('input'),value=el('output')
  line.className='row'
  value.id=key+'Value'
  line.append(el('span',name),value)
  Object.assign(input,{id:key,type:'range',min:'0',max:'100'})
  input.setAttribute('aria-label',name)
  input.oninput=()=>{settings[key]=Number(input.value);refresh()}
  label.append(line,input)
  $('knobs').append(label)
}
function controls(){
  for(const key in labels){
    $(key).value=settings[key]
    $(key+'Value').value=settings[key]+'%'
  }
  for(const b of $('presets').children)
    b.setAttribute('aria-pressed',Object.keys(clean).every(k=>settings[k]===scenes[b.textContent][k]))
  $('random').disabled=!settings.noise
}

const hex=data=>Array.from(data,b=>b.toString(16).padStart(2,'0')).join(' ')
for(const [i,title] of ['Text','Packing','Protection','Audio','Result'].entries()){
  const b=el('button')
  b.append(el('small','0'+(i+1)),el('span',title))
  b.onclick=()=>{step=i;inspect()}
  $('steps').append(b)
}
function inspect(){
  Array.from($('steps').children).forEach((b,i)=>b.setAttribute('aria-pressed',step===i))
  let description='Enter a message that fits in one sound.',data=''
  if(raw){
    const {info,packet,bytes,samples,protection}=raw
    if(step===0){
      description=info.raw+' original bytes in UTF-8. Each pair below is one byte.'
      data=hex(new TextEncoder().encode(packet.text))
    }else if(step===1){
      description=info.compressed?info.raw+' bytes → '+info.content.length+' bytes. Compression saves '+(info.raw-info.content.length)+' bytes.':'Original bytes kept. Compression would not save a packet size.'
      data=hex(info.content)
    }else if(step===2){
      description=protection+' adds recovery data to these '+bytes.length+' bytes, including a transfer ID, length, padded message and four checksum bytes.'
      data=hex(bytes)
    }else if(step===3){
      const i=Math.min(samples.length-8,Math.round(samples.length*position()))
      description=samples.length+' samples at 48 kHz. Drag the time slider to inspect eight received samples. '+recording.lost+' silenced, '+recording.clipped+' clipped.'
      data=Array.from(recording.samples.slice(i,i+8),n=>n.toFixed(4)).join('  ')
    }else{
      description=verified?'Exact match. These are the recovered message bytes.':$('verdict').textContent+'. Recovered bytes stay hidden until verification passes.'
      if(verified)data=hex(new TextEncoder().encode(verified.text))
    }
  }
  $('bytes').setAttribute('aria-label',step===3?'Received samples':'Bytes in hexadecimal')
  $('explanation').textContent=description
  $('bytes').textContent=data
}

const position=()=>Number($('seek').value)/1000
function paint(){
  const p=position(),peak=draw(raw?.samples,recording?.samples,mode,p)
  $('cursor').textContent=raw?Math.round(raw.seconds*1000*p)+' ms':'—'
  $('peak').textContent=peak==null?'Peak —':'Peak '+peak+' Hz'
  if(step===3)inspect()
}
function chart(){
  for(const b of document.querySelectorAll('.tabs button'))b.setAttribute('aria-pressed',b.textContent===mode)
  $('heat').hidden=mode!=='Spectrogram'
  $('lines').hidden=!$('heat').hidden
  const freq=mode==='Spectrum'
  const vertical=freq?['0 dB','−24','−48','−72','−96']:mode==='Waveform'?['+1','0','−1']:['12 kHz','9k','6k','3k','0']
  const horizontal=freq?['0','3k','6k','9k','12 kHz']:raw?[0,1,2,3,4].map(i=>Math.round(i*250*raw.seconds)+(i===4?' ms':'')):[]
  $('yAxis').replaceChildren(...vertical.map(t=>el('span',t)))
  $('xAxis').replaceChildren(...horizontal.map(t=>el('span',t)))
  $('plot').style.cursor=freq?'default':'crosshair'
  paint()
}
function pause(){
  if(frame!=null)cancelAnimationFrame(frame)
  frame=null
  $('scan').textContent='Scan'
}
$('scan').onclick=()=>{
  if(frame!=null)return pause()
  const start=performance.now()-(position()===1?0:position()*4500)
  $('scan').textContent='Pause'
  function tick(now){
    $('seek').value=Math.round((now-start)/4.5)
    paint()
    if(position()>=1)pause()
    else frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
}
$('seek').oninput=()=>{pause();paint()}
function scrub(e){
  if(!raw||mode==='Spectrum')return
  pause()
  const box=$('plot').getBoundingClientRect()
  $('seek').value=Math.round(1000*(e.clientX-box.left)/box.width)
  paint()
}
$('plot').onpointerdown=e=>{if(mode!=='Spectrum')$('plot').setPointerCapture(e.pointerId);scrub(e)}
$('plot').onpointermove=e=>{if(e.buttons===1)scrub(e)}
for(const b of document.querySelectorAll('.tabs button'))b.onclick=()=>{mode=b.textContent;chart()}
if(window.ResizeObserver)new ResizeObserver(paint).observe($('plot'))
else window.addEventListener('resize',paint)

function verdict(title,reason='',result=null,state=''){
  verified=result
  $('receipt').dataset.state=state
  $('verdict').textContent=title
  $('reason').textContent=reason
  $('decoded').textContent=result?.text??''
  inspect()
}
function cancel(){
  clearTimeout(timer)
  clearTimeout(timeout)
  worker?.terminate()
  worker=null
  $('compare').textContent='Run comparison'
}
function refresh(){
  cancel()
  pause()
  controls()
  $('race').replaceChildren()
  $('compareHint').textContent=hint
  $('latency').textContent='—'
  const text=$('message').value,tone=$('tone').value,d=inspectDraft(text,tone)
  $('fit').textContent=d.valid?d.detail:d.status
  $('fit').classList.toggle('over',!d.valid)
  for(const key of ['run','compare','seek','scan'])$(key).disabled=!d.valid
  if(!d.valid){
    raw=recording=null
    $('length').textContent=$('ratio').textContent='—'
    verdict('Waiting for input',d.status)
    chart()
    return
  }
  if(raw?.packet.text!==text||currentTone!==tone)raw=source(text,tone,id)
  currentTone=tone
  recording=simulate(raw.samples,settings,seed)
  $('length').textContent=Math.round(raw.seconds*1000)+' ms'
  const ratio=recording.ratio
  $('ratio').textContent=ratio==null?'—':ratio===Infinity?'Clean':ratio.toFixed(1)+' dB'
  verdict($('auto').checked?'Preparing test':'Ready to test','Run test to check this signal.')
  chart()
  if($('auto').checked)timer=setTimeout(()=>run(false),180)
}
function row(key,s,pass,detected){
  const line=el('div'),bar=el('i')
  line.className='raceRow'+(pass?' pass':'')
  bar.style.setProperty('--width',Math.min(100,s.seconds*100/.75)+'%')
  bar.style.setProperty('--ink',colours[key])
  line.append(el('strong',tones[key][0]),bar,el('span',Math.round(s.seconds*1000)+' ms'),el('span',pass?'Verified':detected?'Failed':'Missed'))
  $('race').append(line)
}
function run(batch){
  cancel()
  if(!raw)return
  const queue=batch?[currentTone,...names.filter(k=>k!==currentTone)]:[currentTone]
  let job,key,s,passes=0
  if(batch){
    $('race').replaceChildren()
    $('compare').textContent='Cancel'
  }
  $('latency').textContent='—'
  verdict('Decoding…')
  function fail(){
    if(job&&worker!==job)return
    cancel()
    if(!key||key===currentTone)verdict('Test interrupted','Run test again. If this continues, reload the page.',null,'fail')
    if(batch)$('compareHint').textContent='Comparison interrupted. Try again.'
  }
  function next(){
    clearTimeout(timeout)
    key=queue.shift()
    if(!key){
      if(batch)$('compareHint').textContent=passes+' of '+names.length+' verified in this simulation. Bars show sound length. Missed means no detection. Failed means no exact match.'
      cancel()
      return
    }
    if(batch)$('compareHint').textContent='Checking '+tones[key][0]+'…'
    s=key===currentTone?raw:source(raw.packet.text,key,id)
    const r=key===currentTone?recording:simulate(s.samples,settings,seed)
    timeout=setTimeout(fail,10000)
    job.postMessage(r.samples)
  }
  try{
    job=worker=new Worker(new URL('./lab-worker.mjs',import.meta.url),{type:'module'})
    job.onerror=job.onmessageerror=fail
    job.onmessage=({data})=>{
      if(worker!==job)return
      if(data.error)return fail()
      const pass=exact(s.packet,data.result)
      if(pass)passes++
      if(key===currentTone){
        $('latency').textContent=data.ms.toFixed(1)+' ms'
        if(pass)verdict('Exact match','Message and transfer ID verified in simulation.',data.result,'pass')
        else if(data.detected)verdict('Couldn’t verify message','The signal was detected. Reduce interference or missing audio and retry.',null,'fail')
        else verdict('No signal detected','The decoder missed the start. Try Clean, then increase one effect at a time.',null,'fail')
      }
      if(batch)row(key,s,pass,data.detected)
      next()
    }
    next()
  }catch{fail()}
}
$('compare').onclick=()=>{
  if(worker&&$('compare').textContent==='Cancel'){
    cancel()
    if($('latency').textContent==='—')verdict('Ready to test')
    $('compareHint').textContent='Comparison stopped. Showing completed attempts only.'
  }else run(true)
}
$('run').onclick=()=>{
  if(worker&&$('compare').textContent==='Cancel')$('compareHint').textContent='Comparison stopped. Showing completed attempts only.'
  run(false)
}
$('auto').onchange=$('tone').onchange=$('message').oninput=refresh
$('reset').onclick=()=>{settings={...clean};seed=17;refresh()}
$('random').onclick=()=>{seed=randomId();refresh()}
refresh()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{})
