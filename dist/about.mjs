import {transmit,exact} from './demo-engine.mjs'
import {inspectDraft} from './composer.mjs'
const $=id=>document.getElementById(id)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let paused=reduced.matches,t=0,x=0,y=0,frame,last=0,visible=true
function surface(id){
 const c=$(id),r=Math.min(devicePixelRatio,2),w=c.clientWidth,h=c.clientHeight
 if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
 const g=c.getContext('2d')
 g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h)
 return {g,w,h}
}
function paint(now=performance.now()){
 cancelAnimationFrame(frame)
 const {g,w,h}=surface('art'),s=Math.min(w,h)
 if(!paused)t+=Math.min(60,now-last)/1000
 last=now
 g.translate(w/2,h/2)
 g.globalCompositeOperation='lighter'
 for(let k=0;k<74;k++){
  const u=k/73,a=6.283*u-t*.8,r=s*(.102+.28*u),tilt=.48*Math.cos(a)+x*.5
  const cx=s*((u-.5)*.24+.038*Math.sin(a)+x*.15*(1-u)),cy=s*(.058*Math.cos(a)+y*.18*(1-u))
  g.beginPath()
  for(let i=0;i<=156;i++){
   const p=i*Math.PI/78,q=r*(1+.085*Math.sin(p*3+a)+.035*Math.cos(p*7-a*2+t))
   const X=q*Math.cos(p)*(.69+.19*Math.sin(a)),Y=q*Math.sin(p)
   g.lineTo(cx+X*Math.cos(tilt)-Y*Math.sin(tilt),cy+X*Math.sin(tilt)+Y*Math.cos(tilt))
  }
  const light=Math.pow(.5+.5*Math.cos(9*u-2*t),5)
  g.strokeStyle='rgba(255,'+Math.round(76+98*light)+',32,'+(.22+.57*light)+')'
  g.lineWidth=.8+light*.9;g.stroke()
 }
 if(visible&&!paused)frame=requestAnimationFrame(paint)
}
function motion(){ $('pause').textContent=paused?'Play motion':'Pause motion';paint() }
$('pause').onclick=()=>{paused=!paused;motion()}
$('art').onpointermove=e=>{const b=e.target.getBoundingClientRect();x=(e.clientX-b.left)/b.width-.5;y=(e.clientY-b.top)/b.height-.5;if(paused)paint()}
$('art').onpointerleave=()=>{x=y=0;if(paused)paint()}
new IntersectionObserver(([e])=>{visible=e.isIntersecting;paint()}).observe($('art'))
motion()
addEventListener('scroll',()=>{$('progress').style.width=100*scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)+'%'})
const stages=[...$('stages').children]
let tx,worker,step=2,verified='',timer,advance
function select(buttons,n){buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===n))}
function chart(){
 const {g,w,h}=surface('wave')
 if(!tx||!w)return
 const a=tx.samples,pos=+$('time').value/750
 g.globalAlpha=step===2?1:.16
 for(let i=0;i<w;i+=3){
  let peak=0
  for(let j=Math.floor(i*a.length/w);j<Math.min(a.length,(i+3)*a.length/w);j++)peak=Math.max(peak,Math.abs(a[j]))
  g.fillStyle=i/w<pos?'#ff8930':'#a9a4a1'
  const height=Math.min(h-8,2+peak*h*3.6)
  g.fillRect(i,(h-height)/2,2,height)
 }
 if(step===2){g.fillStyle='#fff';g.fillRect(pos*(w-2),0,2,h);$('caption').textContent='Bloom · '+$('time').value+' / 750 ms'}
}
function show(n){
 step=n;select(stages,n)
 $('time').hidden=n!==2
 $('heading').textContent=['Characters become bytes','Make room for recovery','A message you can hear','Check before showing'][n]
 $('explain').textContent=['Airbeep converts each character into UTF-8 bytes. An emoji can take several bytes. Try adding one and watch the count change.','Airbeep compresses the text when that saves space. It adds a transfer ID, a checksum and extra data that can repair some damaged parts.','Each bar shows the loudest sample in a short slice of the actual sound. Drag the slider to inspect time. The Bloom chime carries data through tiny changes in the timing of its sound waves.','A separate decoder gets the audio samples alone. This demo reveals the recovered text only when both the text and transfer ID match the original.'][n]
 $('readout').textContent='';$('caption').textContent=''
 if(tx){
  const bytes=new TextEncoder().encode(tx.packet.text)
  $('readout').textContent=[Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(' '),tx.raw+' → '+tx.packed+' bytes','',verified][n]
  $('caption').textContent=['UTF-8 · hexadecimal','Text before and after packing','','Recovered message'][n]
 }
 chart()
}
stages.forEach((b,i)=>b.onclick=()=>{clearTimeout(advance);show(i)})
$('time').oninput=()=>{clearTimeout(advance);chart()}
function trace(manual=false){
 clearTimeout(timer);clearTimeout(advance);worker?.terminate();worker=null
 verified='';tx=null;$('result').textContent=''
 const text=$('draft').value,info=inspectDraft(text,'bloom')
 $('fit').textContent=info.valid?info.detail:info.status
 $('run').disabled=$('time').disabled=!info.valid
 show(manual&&!reduced.matches?0:2)
 if(!info.valid)return
 $('result').textContent='Encoding…'
 timer=setTimeout(()=>{
  try{
   tx=transmit(text,'bloom');show(step)
   const job=worker=new Worker('./demo-worker.mjs',{type:'module'})
   function finish(result){
    if(job!==worker)return
    clearTimeout(timer);job.terminate();worker=null
    if(exact(tx.packet,result))verified=result.text
    $('result').textContent=verified?'✓ Exact match':'Couldn’t verify · Run trace again'
    show(step)
   }
   job.onmessage=e=>finish(e.data.result);job.onerror=()=>finish(null)
   timer=setTimeout(()=>finish(null),10000)
   job.postMessage(tx.samples)
   if(manual){
    function next(){show(step+1);if(step<3)advance=setTimeout(next,850)}
    if(reduced.matches)show(3)
    else advance=setTimeout(next,850)
   }
  }catch{$('result').textContent='Trace unavailable · Reload to retry'}
 },manual?0:150)
}
$('draft').oninput=()=>trace()
$('run').onclick=()=>trace(true)
$('example').onclick=()=>{$('draft').value=$('draft').value==='Hello 🌊'?'Hello World':'Hello 🌊';trace(true)}
addEventListener('resize',()=>{paint();chart()})
const tones=[...$('tones').children]
function results(n){
 select(tones,n)
 const bankai=n===3
 $('hits').textContent=bankai?'11 / 12':'8 / 8'
 $('speed').textContent=['936–961','924–968','933–953','944–971'][n]+' ms'
 $('note').textContent=bankai?'v16 · Quieter mix. One 150-character message failed verification. The timing range covers successful attempts.':'v15 · All eight messages matched in these two rounds. Each sound lasted 750 ms.'
 $('dots').replaceChildren(...Array.from({length:bankai?12:8},(_,i)=>{const dot=document.createElement('i');if(i===11)dot.className='miss';return dot}))
}
tones.forEach((b,i)=>b.onclick=()=>results(i))
results(0);trace()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{})
