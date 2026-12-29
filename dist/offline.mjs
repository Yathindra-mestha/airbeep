export async function offline($){
  const status=$('offline'),install=$('install'),help=$('installHelp')
  function installed(){
    install.hidden=true
    help.textContent='Running as an installed app.'
  }
  if(matchMedia('(display-mode: standalone)').matches)installed()
  window.addEventListener('appinstalled',installed)
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    install.hidden=false
    help.textContent='Keep Airbeep on this device for quick access.'
    install.onclick=async()=>{
      install.hidden=true
      try{
        await event.prompt()
        if((await event.userChoice).outcome==='accepted')return
      }catch{}
      help.textContent='To install later, use the browser menu.'
    }
  })
  const fallback=()=>{status.classList.remove('ready');status.textContent='Keep this page open for offline use'}
  if(!('serviceWorker' in navigator))return fallback()
  const timeout=setTimeout(fallback,12000)
  try{
    const registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    const updateNotice=()=>{
      status.classList.remove('ready')
      status.textContent='Update ready. Close all Airbeep tabs and reopen.'
    }
    registration.addEventListener('updatefound',()=>{
      const worker=registration.installing
      worker?.addEventListener('statechange',()=>{
        if(worker.state==='installed' && navigator.serviceWorker.controller)updateNotice()
        if(worker.state==='redundant'&&!registration.active)fallback()
      })
    })
    await navigator.serviceWorker.ready
    const verify=()=>{
      const channel=new MessageChannel()
      channel.port1.onmessage=event=>{
        clearTimeout(timeout)
        if(registration.waiting)updateNotice()
        else if(event.data==='airbeep-17'){
          status.classList.add('ready')
          status.textContent='Saved for offline use'
        }else fallback()
        channel.port1.close()
      }
      registration.active?.postMessage('check-files',[channel.port2])
    }
    navigator.serviceWorker.addEventListener('controllerchange',verify)
    verify()
  }catch{clearTimeout(timeout);fallback()}
}
