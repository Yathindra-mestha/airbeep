const build='airbeep-17-nearby1'
const handoff='airbeep.updateDraft'
const instructions={
  Android:['Open Airbeep in Brave or Chrome.','Open ⋮ and choose Install app or Add to Home screen.','Confirm, then launch Airbeep from the new icon.'],
  iPhone:['Open Airbeep in Safari and tap Share.','Choose Add to Home Screen. Enable Open as Web App if shown.','Tap Add and open Airbeep from your Home Screen.'],
  Desktop:['Open Airbeep in Chrome or Edge.','Choose the install icon in the address bar or Install Airbeep in the browser menu.','Confirm to open a separate app window.']
}
export function openDraft($,compose){
  const hash=window.location.hash
  let value='',note=''
  if(hash.startsWith('#draft=')||hash==='#paste'||hash==='#write'){
    window.history.replaceState(null,'',window.location.pathname)
    try{if(hash.startsWith('#draft='))value=decodeURIComponent(hash.slice(7))}catch{}
    if(hash!=='#write')note=value?'Shared draft · Review before sending.':'Could not import this share. Paste the text here.'
  }else{
    try{
      value=window.sessionStorage.getItem(handoff)
      window.sessionStorage.removeItem(handoff)
    }catch{}
    if(!value)return
    note='Draft restored after update. Review before sending.'
  }
  $('text').value=value
  compose()
  $('draftFeedback').textContent=note
}
export async function offline($,compose){
  openDraft($,compose)
  const status=$('offline'),install=$('install'),help=$('installHelp'),panel=$('native')
  const check=$('recheck'),upgrade=$('upgrade'),note=$('upgradeNote')
  const network=()=>$('network').textContent=navigator.onLine===false?'OFFLINE':'ONLINE'
  network()
  for(const event of ['online','offline'])window.addEventListener(event,network)
  const tabs=[...$('platforms').children]
  function guide(name){
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.textContent===name))
    $('steps').replaceChildren(...instructions[name].map(line=>{
      const li=document.createElement('li')
      li.textContent=line
      return li
    }))
  }
  for(const tab of tabs)tab.onclick=()=>guide(tab.textContent)
  guide(/Android/i.test(navigator.userAgent)?'Android':/iPhone|iPad/i.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'iPhone':'Desktop')
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone
  function installed(){
    install.hidden=true
    $('steps').hidden=$('platforms').hidden=true
    help.textContent='Installed · Open Airbeep from its app icon.'
  }
  if(standalone)installed()
  window.addEventListener('appinstalled',installed)
  window.addEventListener('beforeinstallprompt',event=>{
    if(standalone)return
    event.preventDefault()
    install.hidden=false
    install.onclick=async()=>{
      install.hidden=true
      try{
        await event.prompt()
        if((await event.userChoice).outcome==='accepted'){installed();return}
      }catch{}
      help.textContent='You can install later from the browser menu.'
    }
  })
  let registration,updated=false,checking=false
  function display(state,title,detail){
    $('localCard').dataset.state=state
    $('localState').textContent=title
    $('localDetail').textContent=detail
    status.classList.toggle('ready',state==='ready')
    status.textContent=updated?'Update ready ↗':title
  }
  function fallback(){
    display('missing','Offline copy unavailable','Keep this page open. Reconnect and reload to try saving the app again.')
  }
  function available(){
    updated=true
    status.textContent='Update ready ↗'
    upgrade.textContent='Apply update'
    note.textContent='Ready to reload. An unfinished message will be kept in this tab for the update.'
  }
  async function verify(){
    if(checking)return
    checking=check.disabled=true
    display('checking','Checking files…','Inspecting the app stored on this device.')
    try{
      if(!registration?.active)throw Error()
      const result=await new Promise((resolve,reject)=>{
        const channel=new MessageChannel()
        const timeout=setTimeout(()=>{channel.port1.close();reject(Error())},9000)
        channel.port1.onmessage=event=>{
          clearTimeout(timeout)
          channel.port1.close()
          resolve(event.data)
        }
        registration.active.postMessage('check-files',[channel.port2])
      })
      if(result===build)display('ready','Saved for offline use','All required files are here. You can reopen Airbeep without a connection.')
      else if(result&&registration.active===navigator.serviceWorker.controller){
        display('update','App version changed','Reload to check the latest offline copy.')
        available()
      }else fallback()
    }catch{fallback()}finally{checking=check.disabled=false}
  }
  check.onclick=verify
  status.onclick=$('openNative').onclick=()=>{
    panel.showModal()
    panel.scrollTop=0
    if(registration?.active)verify()
  }
  upgrade.onclick=async()=>{
    if(updated){
      const draft=$('text').value
      if(draft)try{window.sessionStorage.setItem(handoff,draft)}catch{
        note.textContent='This tab cannot save your draft. Finish it before updating.'
        return
      }
      window.location.reload()
      return
    }
    if(!registration||navigator.onLine===false){
      note.textContent='Connect to the internet and reopen Airbeep to check for updates.'
      return
    }
    upgrade.disabled=true
    note.textContent='Looking for updates…'
    try{
      await registration.update()
      if(!updated)note.textContent=registration.installing?'Saving the new version…':'Airbeep is up to date.'
    }catch{note.textContent='Update check failed. Check your connection and retry.'}
    finally{upgrade.disabled=false}
  }
  if(!navigator.serviceWorker)return fallback()
  const timer=setTimeout(fallback,12000)
  try{
    registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    const changed=()=>{if(!updated)verify()}
    navigator.serviceWorker.addEventListener('controllerchange',changed)
    registration.addEventListener('updatefound',()=>{
      const worker=registration.installing
      worker?.addEventListener('statechange',()=>{
        if(worker.state==='redundant')note.textContent='Update interrupted. Try again online.'
      })
    })
    await navigator.serviceWorker.ready
    clearTimeout(timer)
    await verify()
  }catch{clearTimeout(timer);fallback()}
}
