const sample='Hello World'
function microphoneReason(error){
  if(error.name==='NotAllowedError')return 'Microphone access was blocked. Allow it in Brave and your device settings, then tap Retry.'
  if(error.name==='NotFoundError')return 'No microphone was found. Connect one and tap Retry.'
  if(error.message==='secure')return 'Microphone access is unavailable here. Open the secure Airbeep link in Brave.'
  if(error.message==='ended')return 'The microphone stopped. Check its connection and tap Retry.'
  return 'The microphone couldn’t start. Close other apps using it and tap Retry.'
}

export function session({play,listen,render,clock=globalThis}){
  let current=null, retryMode=null
  function end(){
    const old=current
    current=null
    if(!old)return
    clock.clearTimeout(old.timer)
    old.release?.()
  }
  function home(){
    end()
    retryMode=null
    render('home','Share through sound','Send the test message Hello World to a nearby device.')
  }
  function failure(mode,title,detail){
    end()
    retryMode=mode
    render('error',title,detail)
  }
  function start(mode){
    if(current)return
    retryMode=null
    const attempt=current={mode}
    const guard=fn=>(...args)=>{if(current===attempt)fn(...args)}
    const fail=guard((title,detail)=>failure(mode,title,detail))
    function wait(ms,title,detail){
      clock.clearTimeout(attempt.timer)
      attempt.timer=clock.setTimeout(()=>fail(title,detail),ms)
    }
    const finish=guard((title,detail)=>{
      end()
      render('done',title,detail)
    })
    const audioError=guard(error=>{
      if(mode==='send')fail('Playback failed','Check the speaker output. When the phone is listening, tap Retry.')
      else fail('Can’t listen',microphoneReason(error))
    })
    const report=guard((event,message,weak)=>{
      if(event==='ready'){
        render('busy','Listening…','Tap Send on the laptop within 30 seconds. Keep this screen open.')
        wait(30000,'No signal detected','No opening beeps were recognized in 30 seconds. Tap Retry here, then Send on the laptop.')
      }else if(event==='signal'){
        render('busy','Checking sound…','Keep both devices still until the beeps finish.')
        wait(5000,'Audio interrupted','The sound check didn’t finish. Tap Retry here, then send again.')
      }else if(event==='verified' && message===sample){
        finish(message,'Message verified. Tap Receive for another test.')
      }else{
        const reason=event==='verified'?'The received text didn’t match the test message.':
          weak>0?weak+' of 50 tones were unclear on the first pass.':
          'The opening beeps were detected, but the message failed its check. The cause is unknown.'
        fail('Couldn’t verify message',reason+' Tap Retry here, then Send on the laptop.')
      }
    })
    try{
      let release
      if(mode==='send'){
        render('busy','Sending…','Keep the phone listening until the beeps end.')
        wait(9000,'Playback interrupted','Playback didn’t finish. Check the speaker and tap Retry when the phone is listening.')
        release=play(sample,()=>finish('Sound played','Check the phone for delivery. Tap Send to play again.'),audioError)
      }else{
        render('busy','Starting microphone…','Allow microphone access to listen for Airbeep.')
        wait(30000,'Microphone not ready','The microphone didn’t start in 30 seconds. Check permission and tap Retry.')
        release=listen(report,audioError)
      }
      if(attempt===current)attempt.release=release
      else release?.()
    }catch(e){audioError(e)}
  }
  return {start,home,retry(){if(retryMode)start(retryMode)},interrupt(){
    if(current)failure(current.mode,'Test stopped','Airbeep stopped when the tab was hidden. Keep it visible and tap Retry.')
  }}
}
