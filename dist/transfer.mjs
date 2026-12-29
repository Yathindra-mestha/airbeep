import {message,pack,prepare,duration} from './packet.mjs'
import {identify} from './content.mjs'
import {measurements,diagnosis} from './troubleshoot.mjs'

// Reserve one prefix in ordinary transfer IDs. The reply still echoes
// all 32 bits. Neither the payload capacity nor the sound duration changes.
const bankaiTag=0xba
const tagged=id=>id>>>24===bankaiTag

export function transfer({listeningTime=()=>30,ending=()=>true,listen,play,style,show,onPlayback,level=()=>{},save=()=>{},clock=globalThis}){
  let current, pending, retry, accepted
  function stop(){
    const a=current
    current=null
    if(!a)return
    clock.clearTimeout(a.timer)
    a.release?.()
  }
  function home(){
    stop()
    pending=retry=accepted=null
    show('home')
  }
  function attempt(kind){
    stop()
    const a=current={kind}
    a.guard=fn=>(...args)=>{if(current===a)fn(...args)}
    a.wait=(ms,fn)=>{
      clock.clearTimeout(a.timer)
      a.timer=clock.setTimeout(a.guard(fn),ms)
    }
    a.mount=release=>{if(current===a)a.release=release;else release?.()}
    return a
  }
  function failure(code,again,weak=0){
    const issue=diagnosis(code,current,weak)
    stop()
    pending=null
    retry=again
    show('error',{...issue,canRetry:!!again})
  }
  function receive(){start(null)}
  function send(text){start(text)}
  function start(text,override){
    if(current||pending)return
    accepted=retry=null
    const sending=text!==null
    const again=alternative=>start(text,alternative)
    let packet
    if(sending){
      try{packet=message(text);pack(packet)}
      catch{return failure('size',null)}
    }
    const a=attempt(sending?'send':'receive')
    a.retry=again
    a.phase='setup'
    a.levels=measurements()
    a.tone=override||style()
    if(sending){
      if(a.tone==='bankai')packet.id=(bankaiTag<<24|packet.id&0xffffff)>>>0
      else if(tagged(packet.id))packet.id-=0x01000000
    }
    a.unclear=0
    const error=a.guard(e=>{
      if(e?.message==='sample-rate')return failure('rate',again)
      if(a.phase==='playing')return failure('playback',again)
      const code=['stalled','processing','ended','secure'].includes(e?.message)?e.message:
        e?.name==='NotAllowedError'?'permission':e?.name==='NotFoundError'?'missing':'mic'
      failure(code,again)
    })
    show('setup',{sending})
    a.wait(30000,()=>failure('setup',again))
    const onEvent=a.guard((type,value,weak)=>{
      if(type==='level'){
        a.levels.add(value,a.phase)
        level(value)
        return
      }
      if(type==='ready' && a.phase==='setup'){
        if(!sending){
          a.phase='listening'
          show('listening')
          a.wait(listeningTime()*1000,()=>failure('timeout',again))
          return
        }
        a.phase='playing'
        const seconds=duration(prepare(text).content.length,a.tone)
        show('playing',{seconds})
        a.wait(seconds*1000+5000,error)
        try{
          value(packet,a.guard(()=>{
            a.phase='waiting'
            show('waiting')
            a.wait(45000,()=>failure('reply',again))
          }),a.tone,onPlayback)
        }catch(e){error(e)}
      }else if(sending){
        if(a.phase!=='waiting')return
        if(type==='invalid'){
          a.unclear++
          show('waiting',{unclear:true})
          return
        }
        if(type!=='verified'||value?.id!==packet.id||typeof value.accepted!=='boolean')return
        stop()
        if(value.accepted)save('Sent',text)
        show(value.accepted?'sent':'declined')
      }else if(type==='signal' && a.phase==='listening'){
        a.phase='checking'
        show('checking')
        a.wait((value+3)*1000,()=>failure('partial',again))
      }else if(a.phase==='checking' && (type==='verified'||type==='invalid')){
        if(type!=='verified'||typeof value?.text!=='string'){
          return failure('invalid',again,weak)
        }
        stop()
        pending=value
        show('incoming',{kind:identify(value.text).kind,...(tagged(value.id)&&ending()?{bankai:true}:{})})
      }
    })
    try{a.mount(listen(onEvent,error,sending?'reply':'message'))}catch(e){error(e)}
  }
  function decide(allow){
    if(!pending||current)return
    const reply={id:pending.id,accepted:allow}
    const bankai=tagged(pending.id)
    accepted=allow?pending.text:null
    pending=null
    if(allow)save('Received',accepted)
    function respond(){
      retry=null
      const a=attempt('respond')
      const finish=a.guard(ok=>{
        stop()
        if(!ok)retry=respond
        show(allow?'received':'rejected',{text:accepted,failed:!ok,bankai:bankai&&ending()&&allow&&ok})
      })
      a.cancel=()=>finish(false)
      show('responding',{allow,bankai:bankai&&ending()&&allow,text:accepted})
      a.wait(6500,a.cancel)
      const tone=style()
      try{a.mount(play(reply,()=>finish(true),a.cancel,bankai&&ending()&&allow?'continuation':bankai&&tone==='bankai'?'bloom':tone,onPlayback))}catch{a.cancel()}
    }
    respond()
  }
  return {home,send,receive,decide,
    retry(){if(!current)retry?.()},
    retryFast(){if(!current)retry?.('gentle')},
    interrupt(reason){
      if(!current)return
      if(current.cancel)return current.cancel()
      failure(reason==='stop'?'stop':'hidden',current.retry)
    }
  }
}
