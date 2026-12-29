import {session} from './session.mjs'
import {play,listen} from './audio.mjs'
const $=id=>document.getElementById(id)
const send=$('send'), receive=$('receive'), stop=$('stop'), wave=$('wave')
const dialog=document.querySelector('dialog')
$('guide').onclick=()=>dialog.showModal()
$('close').onclick=()=>dialog.close()
for(let i=-34;i<=34;i++){
  const bar=document.createElement('i')
  const height=2+Math.exp(-i*i/360)*(18+46*Math.cos(i*.34)**2)*(1+.18*Math.sin(i*1.7))
  bar.style.setProperty('--h',height+'%')
  bar.style.setProperty('--d',i*.13-5+'s')
  bar.style.opacity=Math.min(1,1.65-Math.abs(i)/23)
  wave.append(bar)
}
const retry=$('retry'), back=$('back')
const sound=$('sound')
try{if(localStorage.getItem('airbeep.sound')==='original')sound.value='original'}catch{}
sound.onchange=()=>{try{localStorage.setItem('airbeep.sound',sound.value)}catch{}}
function render(state,title,detail){
  $('title').textContent=title
  $('status').textContent=detail
  const busy=state==='busy', error=state==='error'
  sound.disabled=busy
  send.hidden=receive.hidden=busy||error
  stop.hidden=!busy
  retry.hidden=back.hidden=!error
  wave.classList.toggle('active',busy)
  document.body.dataset.state=state
  if(error)retry.focus({preventScroll:true})
}
const test=session({play:(...args)=>play(...args,sound.value),listen,render})
send.disabled=receive.disabled=false
send.onclick=()=>test.start('send')
receive.onclick=()=>test.start('receive')
stop.onclick=back.onclick=test.home
retry.onclick=test.retry
document.addEventListener('visibilitychange',()=>{if(document.hidden)test.interrupt()})
window.addEventListener('pagehide',test.home)
