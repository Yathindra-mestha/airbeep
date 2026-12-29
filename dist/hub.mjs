export function hub($,read,write,open,stop){
  const menu=$('hubMenu'),content=$('hubContent'),status=$('hubStatus')
  const paths={
    Appearance:'M12 3a9 9 0 1 0 0 18c4 0-2-6 3-6h2c7 0 5-12-5-12ZM7 11v.1M10 7v.1M15 8v.1',
    Sound:'M3 10v4m5-9v14m4-17v20m4-15v10m5-7v4',
    Receiving:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    Privacy:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM9 12l2 2 4-5',
    Accessibility:'M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 8l9 2 9-2M12 10v4l-5 8m5-8 5 8',
    Diagnostics:'M2 12h5l3-8 4 16 3-8h5',
    About:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.1'
  }
  function select(name){
    stop()
    for(const pane of content.children)pane.hidden=pane.dataset.pane!==name
    for(const b of menu.children)b.setAttribute('aria-pressed',String(b.textContent===name))
    content.scrollTop=0
    $('manageLog').hidden=!$('remember').checked
    $('offlineCopy').textContent=$('offline').textContent
  }
  for(const [name,path] of Object.entries(paths)){
    const b=document.createElement('button')
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'+name
    b.onclick=()=>select(name)
    menu.append(b)
  }
  function launch(name){
    select(name)
    open()
    menu.querySelector('[aria-pressed=true]').focus({preventScroll:true})
  }
  $('settings').onclick=()=>launch('Appearance')
  $('soundShortcut').onclick=()=>launch('Sound')
  let timer
  function save(key,value){
    const ok=write(key,value)
    clearTimeout(timer)
    status.textContent=ok?'✓ Saved on this device':'Storage unavailable · changes may reset'
    timer=setTimeout(()=>status.textContent='',2400)
  }
  const colour=()=>$('palette').querySelector('[aria-pressed=true]').title
  $('colourName').textContent=colour()
  $('palette').addEventListener('click',()=>$('colourName').textContent=colour())
  for(let i=0;i<46;i++){
    const bar=document.createElement('i')
    bar.style.height=(6+Math.abs(Math.sin(i*.38)*Math.cos(i*.14))*75)+'%'
    bar.style.animationDelay=(-i*.084)+'s'
    $('bars').append(bar)
  }
  $('manageLog').onclick=()=>$('history').click()
  $('remember').addEventListener('change',()=>$('manageLog').hidden=!$('remember').checked)
  new MutationObserver(()=>$('offlineCopy').textContent=$('offline').textContent).observe($('offline'),{childList:true,subtree:true,characterData:true})
  $('capabilities').textContent='Microphone API '+(navigator.mediaDevices?.getUserMedia?'available':'unavailable')+' · Web Audio '+(window.AudioContext||window.webkitAudioContext?'available':'unavailable')+'.'
  const vibrator=typeof navigator.vibrate==='function'
  $('buzz').disabled=!vibrator
  $('buzzHelp').textContent=vibrator?'A short pulse when a message is ready to accept.':'Vibration is unavailable in this browser.'
  for(const key of ['large','contrast','buzz','ending']){
    const el=$(key)
    el.checked=key==='ending'?read(key)!=='off':read(key)==='on'&&!el.disabled
    const apply=()=>document.body.classList.toggle('hub-'+key,el.checked)
    apply()
    el.onchange=()=>{apply();save(key,el.checked?'on':'off')}
  }
  $('artMotion').dataset.saved=read('motion')||''
  $('artMotion').addEventListener('change',()=>save('motion',$('artMotion').checked?'on':'off'))
  let seconds=[15,60].includes(Number(read('duration')))?Number(read('duration')):30
  function display(){
    for(const b of $('durations').children)b.setAttribute('aria-pressed',String(parseInt(b.textContent)===seconds))
    $('durationNote').textContent=seconds+' seconds · '+({15:'Quick exchanges',30:'Standard listening window',60:'Extra time to prepare the sender'})[seconds]
  }
  for(const b of $('durations').children)b.onclick=()=>{seconds=parseInt(b.textContent);display();save('duration',seconds)}
  display()
  return {listeningTime:()=>seconds,ending:()=>$('ending').checked,vibrate:()=>{if($('buzz').checked&&vibrator)try{navigator.vibrate(45)}catch{}}}
}
