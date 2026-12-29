const tau=2*Math.PI
const {sin,cos,exp}=Math
const sparks=Array.from({length:112},(_,i)=>({
  u:(i*.618034)%1,phase:i*2.4,speed:1+(i%5)*.23,radius:.25+(i%17)/18
}))

export function envelope(samples){
  const bins=160
  const rms=Float32Array.from({length:bins},(_,i)=>{
    const a=Math.floor(i*samples.length/bins),b=Math.floor((i+1)*samples.length/bins)
    let energy=0
    for(let j=a;j<b;j++)energy+=samples[j]**2
    return Math.sqrt(energy/(b-a))
  })
  const peak=Math.max(1e-6,...rms)
  return rms.map(x=>x/peak)
}

// Draw a tunnel of tilted sound fronts. On narrow screens the same
// composition runs vertically, from the laptop down to the phone.
export function paintWave(ctx,w,h,{vertical=false,colour,time,progress,levels,bend=0,burst=0}){
  ctx.clearRect(0,0,w,h)
  ctx.save()
  if(vertical){ctx.translate(w/2,0);ctx.rotate(Math.PI/2)}
  else ctx.translate(0,h/2)
  const length=vertical?h:w
  const height=Math.min(vertical?w*.31:h*.44,length*1.02)
  const active=progress!==null
  const head=active?progress:.5+.14*sin(time*.8)
  const amplitude=u=>levels?levels[Math.min(levels.length-1,Math.max(0,Math.floor(u*levels.length)))]:.5
  const power=active?amplitude(head):.23
  const center=u=>height*sin(u*Math.PI)*(bend*.27+.047*sin(u*tau+time*1.7))
  const radius=u=>{
    const focus=exp(-((u-head)**2)/.025)
    const modulation=active?amplitude(u)*.21:.06*cos(10*u-time*2)
    return height*(.13+.18*sin(u*Math.PI)+modulation+focus*(.16+power*.27+burst*.12))
  }
  const x=head*length,y=center(head)
  const glow=ctx.createRadialGradient(x,y,0,x,y,height*1.1)
  glow.addColorStop(0,colour+'80')
  glow.addColorStop(.32,colour+'21')
  glow.addColorStop(1,colour+'00')
  ctx.fillStyle=glow
  ctx.fillRect(0,-height*1.6,length,height*3.2)
  ctx.globalCompositeOperation='lighter'
  ctx.strokeStyle=colour
  const count=Math.min(54,Math.max(19,Math.round(length/7)))
  for(let i=0;i<count;i++){
    const u=(i+.5)/count,r=radius(u)
    const k=exp(-((head-u)**2)/.016)
    ctx.lineWidth=.6+k*.7
    ctx.globalAlpha=.13+(.18+.29*k)*(.5+.5*cos(36*u-time*3))
    ctx.beginPath()
    ctx.ellipse(u*length,center(u),r*(.23+.1*sin(7*u+time)),r,.19*sin(tau*u-time),0,tau)
    ctx.stroke()
  }
  for(let i=0;i<9;i++){
    ctx.beginPath()
    ctx.lineWidth=i===0?1.8:.85
    ctx.globalAlpha=i===0?.85:.25
    for(let j=0;j<=120;j++){
      const u=j/120
      const offset=i===0?0:sin(u*tau*(1.4+i*.045)-time*2+i*.67)*radius(u)*.63
      ctx.lineTo(length*u,center(u)+offset)
    }
    ctx.stroke()
  }
  ctx.fillStyle=colour
  for(const s of sparks){
    const u=(s.u+time*.075*s.speed)%1
    const angle=time*s.speed+s.phase
    const px=u*length,py=center(u)+radius(u)*s.radius*1.38*sin(angle)
    ctx.globalAlpha=.48+.34*cos(angle)
    ctx.beginPath();ctx.arc(px,py,.6+s.radius*.87,0,tau);ctx.fill()
  }
  ctx.globalAlpha=1
  ctx.shadowColor=colour;ctx.shadowBlur=14
  ctx.lineWidth=2
  ctx.beginPath();ctx.ellipse(x,y,radius(head)*.26,radius(head),0,0,tau);ctx.stroke()
  ctx.fillStyle='#fff'
  ctx.beginPath();ctx.arc(x,y,3+power*4,0,tau);ctx.fill()
  ctx.restore()
}
