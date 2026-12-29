// The second syllable starts 400 ms into the edited vocal.
const impact=.400/.750
const clamp=x=>Math.min(1,Math.max(0,x))
const particles=Array.from({length:145},(_,i)=>({
  angle:i*2.399963, speed:.42+.58*((i*47)%149)/149,
  depth:(i*29%107)/107, bend:Math.sin(i*23)*.33
}))
export function paintBankai(ctx,w,h,{progress:t,power,style}){
  const release=clamp((t-impact)/(1-impact))
  const gather=clamp(t/impact)
  const blast=1-(1-release)**3
  const r=Math.min(w*.42,h*.45)
  const fade=clamp((1-t)*7)
  const strength=.34+.66*Math.sqrt(power)
  ctx.save()
  const aura=ctx.createRadialGradient(0,0,0,0,0,r*1.6)
  aura.addColorStop(0,'#990920')
  aura.addColorStop(.42,'#40000f')
  aura.addColorStop(1,'#05000300')
  ctx.globalAlpha=fade*(.54+.46*strength)
  ctx.fillStyle=aura
  ctx.fillRect(-w/2,-h/2,w,h)
  ctx.rotate(-.23)
  // Broken concentric ink strokes contract on “ban” and expand on “kai”.
  for(let j=0;j<22;j++){
    const a=j*2.4+gather*(j%2?1:-1)+blast
    const radius=r*(.35+.39*(1-gather)+blast*.77+.085*Math.sin(j*4)+.06*power)
    ctx.beginPath()
    ctx.arc(0,0,radius,a,a+.2+(j%6)*.22)
    ctx.lineWidth=Math.max(.6,r*(j%3===0?.065:.012))
    ctx.strokeStyle=['#120107','#ec1237','#ff5044','#080104'][j%4]
    ctx.globalAlpha=fade*(.95-.55*blast)
    ctx.stroke()
  }
  ctx.globalCompositeOperation='lighter'
  for(const p of particles){
    const a=p.angle+p.bend*gather*4
    const d=r*(.11+.22*p.depth+p.speed*(1.02*(1-gather)+1.33*blast))
    const len=r*(.008+.09*p.depth*(1-gather)+.19*blast*(1-release))
    const x=Math.cos(a),y=Math.sin(a)
    ctx.strokeStyle=p.depth>.88?'#ffac78':'#e91128'
    ctx.globalAlpha=strength*fade*(.45+.55*p.depth)
    ctx.lineWidth=.6+1.3*p.depth
    ctx.beginPath()
    ctx.moveTo(x*d*1.36,y*d)
    ctx.lineTo(x*(d+len)*1.36-y*len*p.bend,y*(d+len)+x*len*p.bend)
    ctx.stroke()
  }
  const flare=ctx.createLinearGradient(-w*.46,0,w*.46,0)
  for(const [at,col] of [[0,'#e4143100'],[.38,'#e41431'],[.5,'#fff0cb'],[.62,'#e41431'],[1,'#e4143100']])flare.addColorStop(at,col)
  ctx.fillStyle=flare
  ctx.globalAlpha=strength*fade
  const width=w*(.45+.47*blast)
  ctx.fillRect(-width/2,-1,width,2)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha=fade
  ctx.fillStyle='#fff5eb'
  ctx.shadowBlur=9
  ctx.shadowColor='#74000d'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='900 italic '+Math.round(r*(.31+.035*power))+'px system-ui, sans-serif'
  if(style==='continuation'){
    const word=t<.21?'KATEN':t<.41?'KYŌKOTSU':t<.68?'KARAMATSU':'SHINJŪ'
    ctx.fillText(word,0,0,w*.87)
  }else ctx.fillText(t<impact?'BAN':'BANKAI',0,0)
  ctx.restore()
}

export function scenePreview(canvas,clock){
  const ctx=canvas.getContext('2d')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let id
  function draw(now){
    const frame=clock?.(now)
    const w=canvas.clientWidth,h=canvas.clientHeight
    const ratio=Math.min(devicePixelRatio,2)
    if(!w||!h)return
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio)
      canvas.height=Math.round(h*ratio)
    }
    ctx.setTransform(ratio,0,0,ratio,w*ratio/2,h*ratio/2)
    ctx.clearRect(-w/2,-h/2,w,h)
    const moving=frame&&!reduced.matches&&frame.progress<1
    paintBankai(ctx,w,h,moving?frame:{progress:.7,power:.6})
    if(moving)id=requestAnimationFrame(draw)
  }
  draw(performance.now())
  return ()=>cancelAnimationFrame(id)
}
