import {silentCheck} from './diagnose.mjs'
import {tones} from './tones.mjs'

function node(tag,text='',className=''){
  const n=document.createElement(tag)
  n.textContent=text
  n.className=className
  return n
}
const db=x=>x>0?Math.round(20*Math.log10(x))+' dBFS':'Silence'
export function rescue($,style){
  const root=$('rescue')
  let timer
  function clear(){
    clearTimeout(timer)
    root.hidden=true
    root.replaceChildren()
  }
  function open(info,retry){
    clear()
    const {stages,index,levels,code}=info
    const trail=node('ol','','route')
    trail.setAttribute('aria-label','Transfer progress')
    stages.forEach((name,i)=>{
      const item=node('li','',i<index?'past':i===index?'here':'')
      item.append(node('b',i<index?'✓':i===index?'!':String(i+1)),name)
      item.setAttribute('aria-label',name+(i<index?' complete':i===index?' stopped here':' pending'))
      trail.append(item)
    })
    if(code!=='size')root.append(trail)
    const header=node('div','','fixHeading'),progress=node('span','0 / 2')
    header.append(node('strong','Try these steps'),progress)
    root.append(header)
    const tasks=info.steps.map(text=>{
      const label=node('label'),box=node('input')
      box.type='checkbox'
      box.onchange=()=>{
        const done=tasks.filter(t=>t.checked).length
        progress.textContent=done===tasks.length?'Steps checked':done+' / '+tasks.length
        header.style.setProperty('--done',done/tasks.length*100+'%')
      }
      label.append(box,node('span',text))
      root.append(label)
      return box
    })
    if(code!=='size'){
      const details=node('details'),summary=node('summary','Signal details')
      details.append(summary)
      if(levels.count){
        const graph=node('div','','meterTrace')
        graph.setAttribute('aria-hidden','true')
        for(const rms of levels.recent){
          const bar=node('i')
          bar.style.height=Math.max(5,100+20*Math.log10(Math.max(1e-5,rms)))+'%'
          graph.append(bar)
        }
        details.append(graph,node('p','Last '+levels.recent.length+' mic readings · Peak across attempt '+db(levels.peak)))
      }
      const meta=[info.phase,code]
      if(info.sending&&tones[info.tone])meta.push(tones[info.tone][0])
      if(info.unclear)meta.push(info.unclear+' unclear')
      details.append(node('p',meta.join(' · '),'fixMeta'))
      const check=node('button','Run silent check'),result=node('p')
      result.setAttribute('role','status')
      check.onclick=()=>{
        check.disabled=true
        result.textContent='Testing a sample message and reply…'
        timer=setTimeout(()=>{
          try{
            silentCheck(code==='rate'?'gentle':style())
            result.textContent='Sample message and reply decoded locally. Speakers and microphone still need a live test.'
          }catch{
            result.textContent='Local check failed. Check for an update before trying again.'
          }finally{check.disabled=false}
        },60)
      }
      details.append(check,result)
      root.append(details)
    }
    if(info.uncertain&&retry){
      const label=node('label','','confirmRetry'),box=node('input')
      box.type='checkbox'
      retry.disabled=true
      box.onchange=()=>{retry.disabled=!box.checked}
      label.append(box,node('span','I checked the receiver and want to send again.'))
      root.append(label)
    }
    root.hidden=false
    if(code!=='receipt'){
      $('title').tabIndex=-1
      $('title').focus({preventScroll:true})
    }
  }
  return {open,clear}
}
