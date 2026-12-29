import {recoverAudio} from './demo-engine.mjs'

self.onmessage=({data})=>{
  try{
    const started=performance.now()
    const result=recoverAudio(data)
    self.postMessage({result,ms:performance.now()-started})
  }catch{
    self.postMessage({result:null})
  }
}
