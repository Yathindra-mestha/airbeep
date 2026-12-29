import {savedTone} from './tones.mjs'
import {listen} from './audio.mjs'
import {createCode,importCode,openPacket,seal} from './pair-code.mjs'
import {prepare} from './packet.mjs'
const $=id=>document.getElementById(id)
let session
function reset(){
  const s=session
  session=null
  clearTimeout(s?.timer)
  s?.stop?.()
}
function view(title,status){
  $('title').textContent=title
  $('status').textContent=status
  $('content').replaceChildren()
  $('actions').replaceChildren()
  $('notice').textContent=''
}
function button(label,click,primary=false){
  const b=document.createElement('button')
  b.textContent=label
  if(primary)b.className='main'
  b.onclick=click
  $('actions').append(b)
  return b
}
function field(label,area=false){
  const el=document.createElement(area?'textarea':'input')
  el.placeholder=label
  el.setAttribute('aria-label',label)
  el.autocomplete='off'
  el.spellcheck=false
  el.autocapitalize='off'
  $('content').append(el)
  return el
}
function note(text,tag='p'){
  const p=document.createElement(tag)
  p.textContent=text
  $('content').append(p)
}
function start(){
  reset()
  view('One-time pairing','Experimental and untested. Use harmless text only. Put both devices on this page.')
  note('Choose Receive first. Enter the displayed code privately on the sender. Each transfer needs a new code.')
  button('Send',()=>setup(false),true)
  button('Receive',()=>setup(true))
}
function end(title,detail){
  reset()
  view(title,detail)
  button('Start over',start,true)
}
function setup(receiver){
  view(receiver?'Pair this receiver':'Find a receiver',receiver?'Let the sender enter this private code and tap Find. Then tap Announce here.':'Type the receiver’s code. Tap Find before the receiver taps Announce.')
  const code=receiver?createCode():null
  if(receiver)note(code,'output')
  const entry=field(receiver?'Receiver name (up to 11 bytes)':'One-time code')
  if(receiver)entry.value='Phone'
  else entry.type='password'
  button('Back',start)
  button(receiver?'Announce':'Find',()=>{
    const name=receiver?entry.value.trim():''
    const secret=receiver?code:entry.value
    if(receiver&&(!name||new TextEncoder().encode(name).length>11)){
      $('notice').textContent='Use a short name up to 11 bytes.'
      return
    }
    if(!/^[0-9a-f]{32}$/i.test(secret.replace(/\s/g,''))){
      $('notice').textContent='Enter all 32 characters from the receiver.'
      return
    }
    run(receiver,name,secret)
  },true)
}
function run(receiver,name,code){
  reset()
  const s=session={}
  const guard=fn=>(...args)=>{
    if(session!==s)return
    try{Promise.resolve(fn(...args)).catch(fail)}catch{fail()}
  }
  const fail=()=>{if(session===s)end('Transfer stopped','Check microphone permission and the pairing code. Nothing was confirmed.')}
  function step(title,detail,phase,seconds=60){
    s.phase=phase
    clearTimeout(s.timer)
    s.timer=setTimeout(guard(()=>end('Timed out','No verified result. Check the other device before trying again.')),seconds*1000)
    view(title,detail)
    button('Stop',start)
  }
  async function play(type,text,next){
    step('Sending sound…','Keep this tab open and both devices still.','playing')
    const packet=await seal(s.key,type,s.challenge,text,[3,4].includes(type)?s.context:[])
    if(session!==s)return
    if(type===2||type===5)s.context=packet.sealed.slice(0,12)
    s.output(packet,guard(next),savedTone())
  }
  function compose(target){
    step('Send a message','To '+target+' · Keep the other device listening.','compose',90)
    const text=field('Non-sensitive message',true)
    const send=button('Send',guard(()=>{
      const info=prepare(text.value)
      const compressed=info.compressed&&info.content.length<=32
      const value=compressed?info.content:text.value
      play(compressed?5:2,value,()=>step('Waiting for reply','The receiver can accept or decline.','reply'))
    }),true)
    send.disabled=true
    text.oninput=()=>{
      send.disabled=true
      try{
        const n=prepare(text.value).content.length
        send.disabled=!text.value.trim()||n>32
        $('notice').textContent=n+' / 32 packed bytes'+(n>32?' · Shorten your message':'')
      }catch{$('notice').textContent='Shorten your message.'}
    }
  }
  function decide(text,allow){
    play(allow?3:4,'',()=>{
      reset()
      view(allow?'Message received':'Declined','Reply sound played.')
      if(allow){
        note(text)
        button('Copy',async()=>{
          try{await navigator.clipboard.writeText(text);$('notice').textContent='Copied.'}
          catch{$('notice').textContent='Select the message to copy it.'}
        })
      }
      button('Done',start,true)
    })
  }
  step('Starting…','Allow the microphone on this device.','setup',30)
  const event=guard(async(type,value)=>{
    if(type==='ready'){
      s.output=value
      s.key=await importCode(code)
      if(session!==s)return
      if(receiver){
        s.challenge=crypto.getRandomValues(new Uint8Array(8))
        await play(1,name,()=>step('Listening…','Waiting for your paired sender.','receive',120))
      }else step('Finding receiver…','Tap Announce on the other device.','find')
      return
    }
    if(!['find','receive','reply'].includes(s.phase))return
    if(type==='invalid')return end('Couldn’t verify sound','Check the other device and try again with a new code.')
    if(type!=='verified')return
    const phase=s.phase
    const packet=await openPacket(s.key,value,phase==='reply'?s.context:[])
    if(session!==s||phase!==s.phase)return
    if(phase==='find'&&packet.type===1){
      s.challenge=packet.challenge
      step('Receiver found','Select the device you recognize.','pick')
      button(packet.text,()=>compose(packet.text),true)
      return
    }
    if(!s.challenge||!s.challenge.every((v,i)=>packet.challenge[i]===v))return
    if(phase==='receive'&&[2,5].includes(packet.type)){
      s.context=value.sealed.slice(0,12)
      step('Incoming message','Accept to reveal the text. Either choice plays a reply.','choose')
      button('Decline',guard(()=>decide(packet.text,false)))
      button('Accept',guard(()=>decide(packet.text,true)),true)
    }else if(phase==='reply'&&[3,4].includes(packet.type)){
      end(packet.type===3?'Message accepted':'Message declined','The reply matched this paired transfer.')
    }
  })
  try{s.stop=listen(event,fail,'paired')}catch{fail()}
}
window.addEventListener('pagehide',start)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&session)end('Pairing stopped','Keep both pages visible while exchanging sound.')})
start()
