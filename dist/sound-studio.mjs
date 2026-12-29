import {play,previewSignal} from './audio.mjs'
import {tones,savedTone} from './tones.mjs'
import {duration,maxBytes} from './packet.mjs'
import {scenePreview} from './bankai.mjs'

export const colours={
  bloom:'#ff9a55',dew:'#5dd6ef',drift:'#b89afa',
  bankai:'#ff647a',fast:'#f3cb69',gentle:'#75dfbf'
}
export function soundLength(name){
  const seconds=n=>Number(duration(n,name).toFixed(3))
  const min=seconds(1),max=seconds(maxBytes)
  return min===max?min+' s':min+'–'+max+' s'
}

// Cache only the drawing instructions. No microphone or playback is needed.
const plots=new Map()
export function waveform(name){
  if(plots.has(name))return plots.get(name)
  const audio=previewSignal(48000,name)
  const bars=54
  const levels=Array.from({length:bars},(_,i)=>{
    const start=Math.floor(i*audio.length/bars),end=Math.floor((i+1)*audio.length/bars)
    let sum=0
    for(let j=start;j<end;j++)sum+=audio[j]*audio[j]
    return Math.sqrt(sum/(end-start))
  })
  // Both Fast modes use the same signal. Keep their relative level visible.
  const peak=referencePeak(name,levels)
  const path=levels.map((level,i)=>{
    const half=Math.round(15*(level/peak)**.78)+1
    return 'M'+(4*i+2)+' '+(18-half)+'v'+2*half
  }).join('')
  plots.set(name,path)
  return path
}
let fastPeak
function referencePeak(name,levels){
  if(name==='gentle'){
    if(!fastPeak)waveform('fast')
    return fastPeak
  }
  const peak=Math.max(.00001,...levels)
  if(name==='fast')fastPeak=peak
  return peak
}

// Cancel pending AudioContext starts as well as active audio and visual frames.
export function previewPlayer(update,output=play){
  let active=null
  function stop(error=false){
    const old=active
    active=null
    old?.release?.()
    old?.cancelPaint?.()
    update(null,error===true)
  }
  function toggle(name,paint){
    const same=active?.name===name
    stop()
    if(same)return
    const session=active={name}
    update(name)
    const finish=failed=>{if(active===session)stop(failed)}
    try{
      const release=output(null,()=>finish(false),()=>finish(true),name,clock=>{
        if(active===session)session.cancelPaint=paint(clock)
      })
      if(active===session)session.release=release
      else release()
    }catch{finish(true)}
  }
  return {stop,toggle}
}

export function soundStudio($,save,output=play){
  const cards=new Map()
  const dialog=$('preferences')
  let selected=savedTone()
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const player=previewPlayer((playing,failed)=>{
    for(const [name,{card,button}] of cards){
      const active=playing===name
      card.classList.toggle('isPlaying',active)
      button.setAttribute('aria-label',(active?'Stop ':'Preview ')+tones[name][0])
      button.title=active?'Stop preview':'Preview '+tones[name][0]
      card.style.removeProperty('--played')
    }
    $('soundShortcut').textContent=tones[selected][0]
    $('voiceNote').hidden=selected!=='bankai'&&playing!=='bankai'
    $('sampleStatus').textContent=failed?'Preview unavailable. Check your audio output.':
      playing?'Previewing '+tones[playing][0]:'Send sound · '+tones[selected][0]
  },output)

  for(const [name,colour] of Object.entries(colours)){
    const [title,caption]=tones[name]
    const card=$('soundCard').content.firstElementChild.cloneNode(true)
    const radio=card.querySelector('input'),button=card.querySelector('button')
    card.style.setProperty('--tone',colour)
    radio.value=name
    radio.checked=selected===name
    card.querySelector('strong').textContent=title
    card.querySelector('.toneCaption').textContent=caption
    card.querySelector('.toneLength').textContent=soundLength(name)
    radio.onchange=()=>{
      if(!radio.checked)return
      selected=name
      player.stop()
      save(name)
      $('result').textContent='Run the check for this sound.'
    }
    let scene
    if(name==='bankai'){
      scene=document.createElement('canvas')
      scene.id='bankaiScene'
      scene.setAttribute('aria-hidden','true')
      card.append(scene)
    }
    button.onclick=()=>player.toggle(name,clock=>{
      if(reduced.matches||$('motion').getAttribute('aria-label')==='Play animation')return
      if(scene)card.classList.add('showScene')
      const cancel=scene&&scenePreview(scene,clock)
      let id
      function draw(now){
        const {progress}=clock(now)
        card.style.setProperty('--played',100*progress+'%')
        if(progress<1&&!reduced.matches)id=requestAnimationFrame(draw)
      }
      id=requestAnimationFrame(draw)
      return ()=>{cancelAnimationFrame(id);cancel?.();card.classList.remove('showScene')}
    })
    $('toneList').append(card)
    cards.set(name,{card,button})
  }
  player.stop()
  const unpainted=[...cards]
  let renderId
  function paintNext(){
    renderId=null
    if(!dialog.open||!unpainted.length)return
    const [name,{card}]=unpainted.shift()
    const drawing=waveform(name)
    for(const path of card.querySelectorAll('.tonePlot path'))path.setAttribute('d',drawing)
    if(unpainted.length)renderId=requestAnimationFrame(paintNext)
  }
  function open(){
    dialog.showModal()
    dialog.scrollTop=0
    if(unpainted.length&&!renderId)renderId=requestAnimationFrame(paintNext)
  }
  return {open,stop:player.stop,style:()=>selected}
}
