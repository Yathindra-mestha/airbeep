import {play,listen} from './audio.mjs'
import {transfer} from './transfer.mjs'
import {receiver} from './receiver.mjs'
import {composer} from './composer.mjs'
import {preferences} from './preferences.mjs'
import {offline} from './offline.mjs'
import {silentCheck} from './diagnose.mjs'
import {rescue} from './rescue.mjs'
import {diagnosis} from './troubleshoot.mjs'
import {dialogue} from './dialogue.mjs'

const $=id=>document.getElementById(id)
const prefs=preferences($)
const recovery=rescue($,prefs.style)
const received=receiver($)
import {studio} from './studio.mjs'
const visual=studio($)
const line=dialogue($('dialogue'),visual.playback)
$('preferences').addEventListener('toggle',()=>{if($('preferences').open)line.stop()})
const draft=composer($,prefs.style,n=>visual.type(n))
$('preferences').addEventListener('close',()=>draft.refresh())
const flow=transfer({listeningTime:prefs.listeningTime,ending:prefs.ending,play,listen,show,onPlayback:visual.playback,style:prefs.style,save:prefs.save,
  level:rms=>{$('inputLevel').value=Math.max(0,1+Math.log10(Math.max(rms,1e-5))/5)}})
$('diagnose').onclick=async()=>{
  prefs.stop()
  $('diagnose').disabled=true
  $('result').textContent='Checking message and reply…'
  try{
    await new Promise(done=>setTimeout(done,40))
    silentCheck(prefs.style())
    $('result').textContent='Passed. This browser decoded a message and reply in memory. Speaker and microphone still need a live test.'
  }catch{
    $('result').textContent='Decoder check failed. Close all Airbeep tabs and reopen online.'
  }finally{$('diagnose').disabled=false}
}
const wave=$('wave'),input=$('text'),actions=$('actions')
const icons={
  Send:'M21 3 3 10l8 3 3 8 7-18ZM11 13 21 3',
  Receive:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4m-3 0h6',
  Retry:'M4 5v6h6M4 11a8.5 8.5 0 1 1 1 6'
}
function button(name,fn,main=false){
  const btn=document.createElement('button')
  if(main)btn.className='main'
  if(icons[name]){
    const ns='http://www.w3.org/2000/svg'
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
    svg.setAttribute('viewBox','0 0 24 24')
    svg.setAttribute('aria-hidden','true')
    path.setAttribute('d',icons[name])
    svg.append(path)
    btn.append(svg)
  }
  btn.append(name)
  btn.onclick=fn
  btn.onpointermove=e=>{
    if(e.pointerType!=='mouse')return
    const rect=btn.getBoundingClientRect()
    btn.style.setProperty('--spot',e.clientX-rect.left+'px '+(e.clientY-rect.top)+'px')
  }
  actions.append(btn)
  return btn
}
function compose(){
  show('compose')
  input.focus()
}
function show(state,data={}){
  line.clear()
  recovery.clear()
  document.body.dataset.screen=state
  actions.replaceChildren()
  const home=state==='home',writing=state==='compose'
  if(!writing)draft.close()
  const busy=['setup','playing','listening','waiting','checking','responding'].includes(state)
  $('meter').hidden=!['listening','waiting','checking'].includes(state)
  $('inputLevel').value=0
  $('compose').hidden=!writing
  received.clear()
  if(home||state==='sent'||state==='declined')input.value=''
  visual.state(state,prefs.listeningTime())
  wave.classList.toggle('active',busy)
  $('offline').disabled=$('settings').disabled=$('soundShortcut').disabled=$('guide').disabled=$('history').disabled=busy||state==='incoming'
  const title=(a,b,c)=>{
    $('eyebrow').textContent=a
    $('title').textContent=b
    $('status').textContent=c
  }
  const back=()=>button('Back',flow.home)
  if(home){
    title('Nearby sharing','Share via ','Send text and links to a nearby device using only sound. No Wi-Fi or Bluetooth needed.')
    const word=document.createElement('em')
    word.textContent='sound.'
    $('title').append(word)
    const choices=[button('Send',compose,true),button('Receive',flow.receive)]
    choices.forEach((choice,i)=>{
      choice.onpointerenter=e=>{if(e.pointerType==='mouse')visual.preview(i+1)}
      choice.onpointerleave=()=>visual.preview(null)
      choice.onfocus=()=>{if(choice.matches(':focus-visible'))visual.preview(i+1)}
      choice.onblur=()=>visual.preview(null)
    })
  }else if(writing){
    title('Send','Write a message','Keep one receiver listening. Your microphone will listen for its reply.')
    back()
    const send=button('Send',()=>flow.send(input.value),true)
    send.setAttribute('aria-keyshortcuts','Control+Enter Meta+Enter')
    draft.open(send)
  }else if(state==='setup'){
    title('Microphone','Starting…',data.sending?'Allow microphone access to hear the reply.':'Allow microphone access to listen for a message.')
  }else if(state==='listening'){
    title('Receive','Listening…','Tap Send on the other device within '+prefs.listeningTime()+' seconds. Keep this screen open.')
  }else if(state==='checking'){
    title('Receive','Checking sound…','Keep the devices still until the sound finishes.')
  }else if(state==='playing'){
    title('Send','Sending…','Playing '+data.seconds.toFixed(3)+' seconds of sound. Keep this screen open.')
  }else if(state==='waiting'){
    title('Microphone on','Waiting for a reply',data.unclear?'A reply was unclear. Still listening for a matching response.':'Ask the receiver to accept or decline. Listening for up to 45 seconds.')
  }else if(state==='incoming'){
    prefs.vibrate()
    title('Incoming '+data.kind.toLowerCase(),'Accept this message?','The sender’s identity is unknown. Your choice plays a short reply.'+(data.bankai?' Accept to hear the rest of the Bankai line.':''))
    button('Decline',()=>flow.decide(false))
    button('Accept',()=>flow.decide(true),true)
  }else if(state==='responding'){
    title('Receive',data.allow?'Accepted':'Declined',data.bankai?'Playing the Bankai ending with your confirmation…':'Sending your reply through sound…')
    if(data.bankai)received.display(data.text)
  }else if(state==='received'||state==='rejected'){
    const yes=state==='received'
    title('Receive',yes?'Message received':'Message declined',data.failed?'Reply playback failed. The sender may still be waiting.':'Reply sound played.')
    if(yes)received.display(data.text)
    if(yes&&data.bankai)line.replay()
    if(data.failed){
      recovery.open(diagnosis('receipt',{phase:'responding'}))
      button('Retry reply',flow.retry)
    }
    button('Done',flow.home,true)
    button('Receive again',flow.receive)
  }else if(state==='sent'||state==='declined'){
    const yes=state==='sent'
    title('Reply received',yes?'Message accepted':'Message declined',yes?'A matching acceptance sound arrived.':'The receiver declined your message.')
    back()
    button('Send another',compose,true)
  }else if(state==='error'){
    title(data.sending?'Send · Draft kept':'Receive · Recovery',data.title,data.detail)
    button(data.sending?'Discard':'Back',flow.home)
    if(data.sending)button('Edit',compose)
    const retry=data.canRetry?button(data.code==='rate'?'Try Fast':data.uncertain?'Resend':'Retry',data.code==='rate'?flow.retryFast:flow.retry,true):null
    recovery.open(data,retry)
  }
  if(busy&&state!=='responding')button('Stop',()=>data.sending||state==='playing'||state==='waiting'?flow.interrupt('stop'):flow.home())
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){line.stop();prefs.stop();flow.interrupt()}
})
window.addEventListener('pagehide',()=>{prefs.stop();flow.home()})
flow.home()
offline($,compose)
