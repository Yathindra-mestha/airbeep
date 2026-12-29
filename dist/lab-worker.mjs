import {receive} from './lab-engine.mjs'
self.onmessage=({data})=>{
  const start=performance.now()
  try{
    const decoded=receive(data)
    self.postMessage({...decoded,ms:performance.now()-start})
  }catch{
    self.postMessage({error:true})
  }
}
