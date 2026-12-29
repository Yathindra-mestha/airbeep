import {prepare,duration,maxBytes,byteLength} from './packet.mjs'
import {limit} from './compact.mjs'

import {icons,identify} from './content.mjs'
export {identify}
const segmenter=typeof Intl.Segmenter==='function' ? new Intl.Segmenter() : null

export function inspectDraft(text,style){
  const empty={kind:'Text',count:0,fill:0,status:'Type or paste to begin',detail:'',seconds:'',valid:false}
  if(!text)return empty
  const tooLong={...empty,count:null,fill:100,status:'Too long for one sound',detail:'Shorten the message to check its size.'}
  if(text.length>limit||byteLength(text)>limit)return tooLong
  const count=segmenter?Array.from(segmenter.segment(text)).length:Array.from(text).length
  if(!text.trim())return {...empty,count,status:'Enter more than spaces'}
  let info
  try{info=prepare(text)}catch{return {...empty,count,status:'Check unsupported characters'}}
  const size=info.content.length,valid=size<=maxBytes
  const detail=(info.compressed?info.raw+' bytes compressed to ':'')+size+' of '+maxBytes+' bytes used'
  return {...identify(text),count,valid,fill:Math.min(100,100*size/maxBytes),detail,
    status:valid?'Fits in one sound':'Too long for one sound. Shorten your message.',
    seconds:valid?Number(duration(size,style).toFixed(3))+' s':''}
}

export function composer($,style,onType){
  const input=$('text'),paste=$('pasteDraft')
  let previous,send,revision=0
  function update(){
    if(!send)return
    revision++
    paste.disabled=false
    $('draftFeedback').textContent=''
    const text=input.value,d=inspectDraft(text,style())
    onType(text.length)
    $('kind').textContent=d.kind
    $('kindIcon').setAttribute('d',icons[d.kind])
    $('domain').textContent=d.domain||''
    $('characters').textContent=d.count===null?'':d.count+(d.count===1?' character':' characters')
    $('count').textContent=d.status
    $('count').classList.toggle('over',!d.valid&&d.fill===100)
    $('sizeInfo').textContent=d.detail
    $('draftDetails').hidden=!d.detail
    $('soundTime').textContent=d.seconds
    $('capacity').style.setProperty('--fill',d.fill+'%')
    $('sample').hidden=!!text||!!previous
    $('clearDraft').hidden=!text
    $('undoDraft').hidden=!previous
    send.disabled=!d.valid
  }
  function snapshot(){return {text:input.value,start:input.selectionStart,end:input.selectionEnd}}
  function replace(text,from=0,to=input.value.length){
    previous=snapshot()
    input.setRangeText(text,from,to,'end')
    update()
    input.focus()
  }
  input.oninput=()=>{previous=null;update()}
  input.onkeydown=e=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&!e.repeat&&send){
      e.preventDefault()
      if(!send.disabled)send.click()
    }
  }
  $('sample').onclick=()=>replace('Hello World')
  $('clearDraft').onclick=()=>replace('')
  $('undoDraft').onclick=()=>{
    if(!previous)return
    const {text,start,end}=previous
    previous=null
    input.value=text
    input.setSelectionRange(start,end)
    update()
    input.focus()
  }
  paste.onclick=async()=>{
    const token=revision,{start,end}=snapshot()
    paste.disabled=true
    try{
      const value=await navigator.clipboard.readText()
      if(token!==revision)return
      if(value)replace(value,start,end)
      else $('draftFeedback').textContent='No text on the clipboard.'
    }catch{
      if(token!==revision)return
      input.focus()
      $('draftFeedback').textContent='Use your keyboard or press and hold in the message box to paste.'
    }finally{if(token===revision)paste.disabled=false}
  }
  return {
    open(button){send=button;update()},
    refresh(){if(send)update()},
    close(){
      revision++
      send=null
      previous=null
      $('draftDetails').open=false
      $('domain').textContent=''
      $('draftFeedback').textContent=''
    }
  }
}
