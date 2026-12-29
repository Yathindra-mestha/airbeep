const statusLine=document.getElementById('status')
const title=document.querySelector('h1')
const showFallback=()=>{
  title.textContent='Update not confirmed'
  statusLine.textContent='Stay online, close all Airbeep tabs and reopen this link. Look for v17 on both devices.'
  document.getElementById('open').hidden=false
}
async function refresh(){
  if(!navigator.serviceWorker){
    location.replace('./')
    return
  }
  const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
  await reg.update()
  const ready=await navigator.serviceWorker.ready
  const until=Date.now()+25000
  while(Date.now()<until){
    const current=navigator.serviceWorker.controller
    if(current && current.state==='activated' && current===ready.active){
      const version=await new Promise(resolve=>{
        const ch=new MessageChannel()
        const timeout=setTimeout(()=>{ch.port1.close();resolve(null)},900)
        ch.port1.onmessage=e=>{clearTimeout(timeout);ch.port1.close();resolve(e.data)}
        current.postMessage('check-files',[ch.port2])
      })
      if(version==='airbeep-17-native1'){
        location.replace('./')
        return
      }
    }
    await new Promise(resolve=>setTimeout(resolve,300))
  }
  showFallback()
}
refresh().catch(showFallback)
