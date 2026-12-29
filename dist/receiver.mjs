import {icons,identify} from './content.mjs'

// Only derive destinations from an explicit, complete value. Display, copy
// and share always use the unmodified message, including whitespace.
export function receipt(text){
  const s=text.trim()
  const {kind}=identify(text)
  const base={kind,copy:kind==='Code'?'Copy code':'Copy'}
  const unsafe=/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\\]/
  if(kind==='Website link'){
    const blocked={...base,detail:'Check this address carefully. Opening is disabled.'}
    if(unsafe.test(s)||/^https?:\/\/[/?#]/i.test(s))return blocked
    const url=new URL(/^https?:\/\//i.test(s)?s:'https://'+s)
    if(url.username||url.password||!['https:','http:'].includes(url.protocol))return blocked
    const warning=url.protocol==='http:'?'Unencrypted site':'Open in browser'
    return {...base,label:'Open link',href:url.href,detail:warning+' · '+url.host}
  }
  if(kind==='Email'){
    // A single recipient only. No query parameters, mail headers or lists.
    const [local,host]=s.split('@')
    if(!/^[a-z0-9_+'-]+(?:\.[a-z0-9_+'-]+)*$/i.test(local)||
      !host.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label)))return base
    return {...base,label:'Compose',href:'mailto:'+encodeURIComponent(local)+'@'+host}
  }
  if(kind==='Phone number'){
    const digits=s.replace(/^tel:/i,'').replace(/[ ().-]/g,'')
    if(/^\+?\d{7,15}$/.test(digits))return {...base,label:'Dial',href:'tel:'+digits}
  }
  if(kind==='Coordinates'){
    const query=s.split(',').map(part=>part.trim()).join(',')
    return {...base,label:'Open Maps',href:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query),
      detail:'Opening sends these coordinates to Google Maps.'}
  }
  return base
}

function launch(href){
  const link=document.createElement('a')
  link.href=href
  link.rel='noopener noreferrer'
  if(/^https?:/.test(href))link.target='_blank'
  link.click()
}

export function receiver($,open=launch){
  const card=$('receivedCard'),box=$('message'),action=$('useMessage')
  const copy=$('copyMessage'),share=$('shareMessage'),notice=$('notice')
  let generation=0
  function clear(){
    generation++
    card.hidden=true
    box.textContent=$('destination').textContent=$('receivedKind').textContent=''
    action.onclick=copy.onclick=share.onclick=null
    action.hidden=share.hidden=true
    notice.textContent=''
  }
  function display(text){
    clear()
    const current=generation
    const view=receipt(text)
    $('receivedKind').textContent=view.kind
    $('receivedIcon').setAttribute('d',icons[view.kind])
    box.textContent=text
    box.classList.toggle('sourceText',view.kind==='Code')
    box.dir=view.kind==='Code'?'ltr':'auto'
    $('destination').textContent=view.detail||''
    $('destination').hidden=!view.detail
    if(view.href){
      action.hidden=false
      action.textContent=view.label
      action.onclick=()=>{
        if(generation!==current)return
        try{open(view.href)}
        catch{notice.textContent='Could not open this item. Try Copy.'}
      }
    }
    copy.textContent=view.copy
    copy.onclick=async()=>{
      if(generation!==current)return
      try{
        await navigator.clipboard.writeText(text)
        if(generation===current){
          notice.textContent='Copied to clipboard.'
          copy.textContent='✓ Copied'
          setTimeout(()=>{if(generation===current)copy.textContent=view.copy},1800)
        }
      }catch{
        if(generation!==current)return
        const range=document.createRange()
        range.selectNodeContents(box)
        const selection=window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
        notice.textContent='Choose Copy from your device’s selection menu.'
      }
    }
    if(typeof navigator.share==='function'){
      share.hidden=false
      share.onclick=async()=>{
        if(generation!==current)return
        try{await navigator.share({text})}
        catch(e){
          if(generation===current&&e.name!=='AbortError')notice.textContent='Sharing unavailable. Try Copy.'
        }
      }
    }
    card.hidden=false
    box.scrollTop=0
  }
  return {clear,display}
}
