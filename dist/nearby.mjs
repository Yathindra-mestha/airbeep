import {listen,play} from './audio.mjs'
import {code,frame,parse,discover} from './discovery.mjs'
import {savedTone} from './tones.mjs'
const $=id=>document.getElementById(id),list=new Map()
let session=0,release,timer,state,own,target,pending,expiry
const homeInfo=$('info').textContent
function stop(){
  session++
  release?.()
  release=null
  clearInterval(timer)
  $('time').textContent=''
  document.body.classList.remove('active')
}
function view(next,title,info){
  state=document.body.dataset.state=next
  document.querySelector('h1').textContent=title
  $('info').textContent=info
  for(const id of ['start','setup','list','write','consent','result','again'])$(id).hidden=true
  $('manual').hidden=next!=='scan'
  $('back').hidden=next==='home'
  $('back').textContent=['done','error'].includes(next)?'Done':'Cancel'
  $('status').textContent=''
}
function home(){
  stop()
  list.clear()
  pending=target=null
  $('result').textContent=$('text').value=''
  view('home','Find nearby devices',homeInfo)
  $('start').hidden=false
}
function fail(reason){
  stop()
  view('error','Try again',reason)
  $('again').textContent='Retry'
  $('again').hidden=false
  $('again').onclick=own?host:scan
}
function run(seconds,begin,timeout){
  stop()
  const key=session
  const guard=fn=>(...args)=>{if(key===session)fn(...args)}
  document.body.classList.add('active')
  expiry=Date.now()+seconds*1000
  const tick=guard(()=>{
    const left=Math.ceil((expiry-Date.now())/1000)
    if(left<=0)return timeout()
    $('time').textContent=left+' s left'
    if(state==='scan')render()
  })
  timer=setInterval(tick,500)
  tick()
  const error=guard(e=>fail(e?.name==='NotAllowedError'?'Allow microphone access and retry.':'Audio stopped. Check your speaker and microphone.'))
  try{release=begin(guard,error)}catch(e){error(e)}
}
function render(){
  const count=list.size
  discover(list,null,Date.now())
  if(count===list.size&&$('list').childElementCount===count&&!render.changed)return
  render.changed=false
  $('list').replaceChildren()
  for(const item of list.values()){
    const b=document.createElement('button'),icon=document.createElement('b'),badge=document.createElement('small')
    icon.style.background='hsl('+parseInt(item.id.slice(0,3),16)%360+' 80% 72%)'
    icon.textContent=Array.from(item.text)[0]
    badge.textContent=item.id
    b.append(icon,item.conflict?'Code conflict':item.text,badge)
    b.disabled=item.conflict
    b.onclick=()=>{
      if(item.until<=Date.now())return render()
      target=item
      stop()
      view('write',item.text,'Compare '+item.id+' on the receiver before sending.')
      $('write').hidden=false
      $('text').oninput()
      $('text').focus()
    }
    $('list').append(b)
  }
}
function scan(){
  own=null
  list.clear()
  $('token').value=''
  $('manual').open=false
  view('scan','Scanning nearby','Tap Announce on the receiving device. Announce one at a time.')
  $('list').hidden=false
  run(60,(guard,error)=>listen(guard((type,value)=>{
    if(type==='invalid')$('status').textContent='Unclear sound. Announce again, one device at a time.'
    if(type!=='verified'||parse(value)?.kind!=='A')return
    discover(list,value,Date.now())
    render.changed=true
    render()
    $('status').textContent='Choose a receiver by its matching code.'
  }),error,'nearby'),()=>fail('Scan ended. Start a new scan and announce again.'))
}
function host(){
  own=code()
  view('setup','Choose a nickname','Start scanning on the sender first. Your nickname will be audible as a chime.')
  $('setup').hidden=false
  if(!$('name').value)$('name').value=(/Android|iPhone/i.test(navigator.userAgent)?'Phone ':'Device ')+own.slice(-4)
}
function broadcast(){
  const name=$('name').value.trim()
  if(!/^[\p{L}\p{N} _-]{1,22}$/u.test(name))return $('status').textContent='Use letters, numbers, spaces, underscores or hyphens.'
  view('visible',name,'Match this code on the sender · '+own)
  $('again').textContent='Announce again'
  $('again').onclick=broadcast
  run(60,(guard,error)=>listen(guard((type,value)=>{
    if(type==='ready'){
      $('status').textContent='Announcing…'
      value(frame('A',own,name),guard(()=>{
        $('again').hidden=false
        $('status').textContent='Listening for a message…'
      }),'bloom')
    }
    if(type==='invalid'&&Date.now()>expiry-57500)$('status').textContent='Unclear sound. Ask the sender to retry.'
    if(type!=='verified')return
    const data=parse(value)
    if(data?.kind!=='M'||data.id!==own)return
    stop()
    pending={id:value.id,text:data.text}
    view('consent','Accept a message?','Sender unknown. Your choice plays a reply.')
    $('consent').hidden=false
  }),error,'nearby'),()=>fail('Visibility expired. Announce again to receive.'))
}
$('text').oninput=()=>{
  let valid=false
  try{frame('M',target.id,$('text').value);valid=true}catch{}
  $('send').disabled=!valid
  $('size').textContent=valid?'Fits in one sound':$('text').value.trim()?'Shorten the message':'Enter a message'
}
$('send').onclick=()=>{
  if(Date.now()>=target.until)return fail('Device expired. Scan and announce again. Your draft will be kept.')
  const packet=frame('M',target.id,$('text').value)
  view('sending','Sending to '+target.text,'Keep both screens open.')
  run(45,(guard,error)=>listen(guard((type,value)=>{
    if(type==='ready')value(packet,guard(()=>$('info').textContent='Waiting for Accept or Decline…'),savedTone())
    if(type==='verified'&&value.id===packet.id&&typeof value.accepted==='boolean'){
      stop()
      view('done',value.accepted?'Message accepted':'Message declined','A matching reply arrived.')
    }
  }),error,'reply'),()=>fail('No matching reply. Check the receiver before retrying.'))
}
function decide(accepted){
  const {id,text}=pending
  pending=null
  view('reply','Replying…','Keep this screen open.')
  function finish(ok){
    stop()
    view('done',accepted?'Message received':'Declined',ok?'Reply played.':'Reply failed. Tell the sender before retrying.')
    if(accepted){$('result').textContent=text;$('result').hidden=false}
  }
  run(6,(guard)=>play({id,accepted},guard(()=>finish(true)),guard(()=>finish(false)),'bloom'),()=>finish(false))
}
$('yes').onclick=()=>decide(true)
$('no').onclick=()=>decide(false)
$('back').onclick=home
$('choose').onclick=()=>{
  const id=$('token').value.trim().toUpperCase()
  if(!/^[A-F0-9]{8}$/.test(id)||list.get(id)?.conflict){
    $('status').textContent='Check the code or announce with a new code.'
    return
  }
  target={id,text:'Manual receiver',until:Date.now()+55000}
  stop()
  view('write',target.text,'Compare '+id+' on the receiver before sending.')
  $('write').hidden=false
  $('text').oninput()
  $('text').focus()
}
$('scan').onclick=scan
$('host').onclick=host
$('announce').onclick=broadcast
window.addEventListener('pagehide',home)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&document.body.classList.contains('active'))fail('Sharing paused when you left Airbeep. Start again.')})
home()
