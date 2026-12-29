// Only keep recent meter readings and counts. Never retain a recording.
export function measurements(){
  const recent=[]
  let count=0,peak=0,loud=0,baseline=0,during=0,signalPeak=0
  return {
    add(value,phase){
      if(!Number.isFinite(value)||value<0)return
      count++
      peak=Math.max(value,peak)
      recent.push(value)
      if(recent.length>48)recent.shift()
      if(phase==='listening'){
        baseline++
        if(value>=.04)loud++
      }
      if(phase==='checking'){
        during++
        signalPeak=Math.max(value,signalPeak)
      }
    },
    read(){
      return {count,peak,recent:[...recent],busy:baseline>=15&&loud/baseline>=.7,
        quiet:during>=2&&signalPeak>0&&signalPeak<.003}
    }
  }
}
const issues={
  size:['Check your message','This message can’t fit in one sound.','Edit the text and send a shorter section.','Wait for acceptance before sending the rest.'],
  permission:['Microphone blocked','Airbeep needs permission to hear messages and replies.','In Brave, open site controls beside the address and allow Microphone.','On Android, check Settings → Apps → Brave → Permissions. On Windows, allow desktop apps in Microphone privacy settings.'],
  missing:['No microphone found','The browser couldn’t find an audio input.','Connect or enable a microphone.','Select it in your browser’s microphone settings.'],
  secure:['Secure page needed','This page can’t access the microphone.','Use the HTTPS page directly in Brave or the local preview on this computer.','Allow microphone access when prompted.'],
  mic:['Microphone unavailable','The browser couldn’t open the microphone.','Close apps using the microphone.','Check your selected input and retry.'],
  setup:['Microphone not ready','No audio arrived within 30 seconds.','Check for a microphone permission prompt.','Make sure your selected input is available.'],
  ended:['Microphone disconnected','The audio input stopped.','Reconnect the microphone or select another input.','Close any other app using the microphone.'],
  stalled:['Microphone stalled','The browser stopped supplying audio.','Check that the selected microphone is still connected.','Keep Brave in the foreground and retry.'],
  processing:['Audio processing stopped','Airbeep couldn’t finish reading the audio.','Run the silent check below.','Retry with other audio apps closed.'],
  rate:['Chime unavailable','This audio output doesn’t support the selected chime.','Try Fast · Softer once. Your saved sound stays the same.','Keep the other device listening.'],
  playback:['Playback interrupted','The sound didn’t finish normally.','Check your speaker output and media volume.','Keep the app open until playback finishes.'],
  timeout:['No signal detected','No Airbeep start signal was detected before listening ended.','Check the sender’s speaker output and move the devices closer.','Tap Retry here first, then send once.'],
  silent:['No signal detected','The microphone level stayed near zero.','Check for mute and select the correct microphone.','Tap Retry here first and watch the mic meter while sending.'],
  invalid:['Couldn’t verify message','A signal arrived, but the message failed verification. No text was shown.','Place the devices closer with the microphone unobstructed.','Tap Retry here, then ask the sender to send once.'],
  partial:['Audio interrupted','The signal started but verification timed out.','Keep both tabs visible and the devices still.','Tap Retry here before sending again.'],
  reply:['Delivery unconfirmed','No matching reply arrived in 45 seconds.','Ask whether the message arrived before sending again.','If it didn’t arrive, start Receive again on the other device.'],
  hidden:['Transfer interrupted','The Airbeep tab was hidden.','Keep this tab visible and the screen awake.','Check that the other device is ready.'],
  stop:['Transfer stopped','You stopped this attempt.','Resume when both devices are ready.','Keep the screen on during the transfer.'],
  receipt:['Reply interrupted','The other device may still be waiting.','Check your speaker output.','Retry reply while the sender is listening. This only repeats your decision.']
}
export function diagnosis(code,a,weak=0){
  const levels=a?.levels?.read()||measurements().read()
  if(code==='timeout'&&levels.count>=3&&levels.peak<.00001)code='silent'
  const phase=a?.phase||'compose'
  const sending=a?.kind==='send'||code==='size'
  const uncertain=sending&&(phase==='waiting'||phase==='playing'&&code!=='rate')
  let [title,detail,first,second]=issues[code]
  if(['timeout','invalid','partial'].includes(code)&&levels.busy){
    first='The mic picked up sustained loud audio. Pause nearby audio or try a quieter spot.'
  }else if(code==='invalid'&&levels.quiet){
    first='The mic level was low during verification. Move the devices closer.'
  }
  if(code==='invalid'&&weak>0)detail+=' '+weak+(weak===1?' tone was':' tones were')+' unclear on the first pass.'
  if(code==='reply'&&a.unclear)detail='A reply was unclear. No matching reply was verified in 45 seconds.'
  if(uncertain){
    if(phase==='waiting')title='Delivery unconfirmed'
    detail+=' The message may have arrived. Check before resending.'
  }
  const stages=code==='receipt'?['Listen','Verify','Reply']:sending?['Mic','Send','Reply']:['Mic','Listen','Verify']
  const index=code==='receipt'?2:['playing','listening'].includes(phase)?1:['waiting','checking'].includes(phase)?2:0
  return {title,detail,steps:[first,second],code,phase,levels,weak,unclear:a?.unclear||0,
    sending,uncertain,stages,index,tone:a?.tone}
}
