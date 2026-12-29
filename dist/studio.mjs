import {paintPlayback} from './playback.mjs'
export function studio($){
  const canvas=$('art'),ctx=canvas.getContext('2d')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const modes=[...document.querySelectorAll('[data-shape]')]
  const {cos,sin,PI}=Math, tau=2*PI
  let playback=null,preview=null,touched=false,deadline=0,timer
  let time=0,last=0,angle=0,tilt=0,dx=0,dy=0,drag,mode=0
  let state='home',pulse=0,level=0,letters=0,paused=reduced.matches,request=0
  const mix=[1,0,0]
  const motion=$('motion')
  function wake(){if(!request&&!document.hidden)request=requestAnimationFrame(draw)}
  function ping(){pulse=paused?0:1;wake()}
  function pause(value){
    paused=value
    $('artMotion').checked=!paused
    document.body.classList.toggle('still',paused)
    motion.setAttribute('aria-label',paused?'Play animation':'Pause animation')
    motion.title=motion.getAttribute('aria-label')
    motion.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor">'+(paused?'<path d="M7 4l12 8-12 8z"/>':'<path d="M8 5v14m8-14v14" stroke-width="3"/>')+'</svg>'
    pulse=0
    wake()
  }
  const motionSetting=$('artMotion')
  pause(motionSetting.dataset.saved ? motionSetting.dataset.saved==='off' : paused)
  motionSetting.onchange=()=>pause(!motionSetting.checked)
  motion.onclick=()=>motionSetting.click()
  reduced.onchange=()=>pause(reduced.matches)
  const stage=$('stage'),reset=$('resetArt')
  function position(){
    const b=modes[mode]
    if(!b.offsetWidth)return
    $('selection').style.width=b.offsetWidth+'px'
    $('selection').style.transform='translateX('+b.offsetLeft+'px)'
  }
  new ResizeObserver(position).observe($('controls'))
  function moved(){
    touched=true
    $('hint').hidden=true
    reset.hidden=state!=='home'
  }
  function restore(){
    angle=tilt=dx=dy=0
    touched=false
    reset.hidden=true
    $('hint').hidden=state!=='home'
    ping()
  }
  reset.onclick=()=>{restore();canvas.focus({preventScroll:true})}
  modes.forEach((button,i)=>button.onclick=()=>{
    preview=null
    mode=i
    position()
    modes.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===mode)))
    ping()
  })
  canvas.onpointerdown=e=>{
    if(state==='home'&&!paused){
      const rect=canvas.getBoundingClientRect(),ring=$('gesture')
      ring.style.left=e.clientX-rect.left+'px'
      ring.style.top=e.clientY-rect.top+'px'
      ring.animate([{opacity:1,transform:'scale(.25)'},{opacity:0,transform:'scale(4)'}],{duration:600,easing:'ease-out'})
    }
    drag={x:e.clientX,y:e.clientY}
    canvas.setPointerCapture(e.pointerId)
    ping()
  }
  canvas.onpointermove=e=>{
    const box=canvas.getBoundingClientRect()
    if(drag){
      moved()
      angle+=(e.clientX-drag.x)*5/box.width
      tilt+=(e.clientY-drag.y)*4/box.height
      drag={x:e.clientX,y:e.clientY}
    }else if(!paused){
      dx=(e.clientX-box.left)/box.width-.5
      dy=(e.clientY-box.top)/box.height-.5
    }
    wake()
  }
  canvas.onpointerleave=()=>{dx=dy=0}
  canvas.onlostpointercapture=()=>{drag=null;dx=dy=0}
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Enter','Home'].includes(e.key))return
    e.preventDefault()
    if(e.key==='Home')return restore()
    moved()
    if(e.key==='ArrowLeft')angle-=.22
    else if(e.key==='ArrowRight')angle+=.22
    else if(e.key==='ArrowUp')tilt-=.22
    else if(e.key==='ArrowDown')tilt+=.22
    else if(paused)angle+=.4
    ping()
  }
  new ResizeObserver(wake).observe(canvas)
  new MutationObserver(wake).observe(document.documentElement,{attributes:true,attributeFilter:['style']})
  document.addEventListener('visibilitychange',wake)
  const ring=Array.from({length:57},(_,j)=>[cos(tau*j/56),sin(tau*j/56)])
  function draw(now){
    request=0
    const busy=['playing','responding','listening','waiting','checking'].includes(state)
    if(!playback&&!paused&&now-last<(busy?48:30)){wake();return}
    const delta=Math.min(55,now-last)/1000
    last=now
    if(!paused)time+=delta*(state==='playing'?4:1)
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    const dpr=Math.min(devicePixelRatio,2)
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    }
    ctx.setTransform(dpr,0,0,dpr,w*dpr/2,h*dpr/2)
    ctx.clearRect(-w/2,-h/2,w,h)
    const accent=getComputedStyle(canvas).getPropertyValue('--accent').trim()
    if(playback&&!paused){
      const frame=playback(now)
      if(frame.progress<1){
        paintPlayback(ctx,w,h,accent,frame)
        wake()
        return
      }
      playback=null
    }
    const scale=Math.min(w*.46,h*.47)
    const target=state==='home'?(preview??mode):state==='compose'||busy?1:0
    for(let i=0;i<3;i++)mix[i]+=((target===i?1:0)-mix[i])*(paused?1:Math.min(1,delta*7))
    const [o,v,l]=mix
    level+=(Number($('inputLevel').value)-level)*.35
    const t=time*.85,energy=level*.65+pulse*.2
    const rx=tilt+.44+.18*sin(t*.6)+dy*.45,ry=angle-.29+.17*cos(t*.48)+dx*.55
    const ca=cos(rx),sa=sin(rx),cb=cos(ry),sb=sin(ry)
    const n=busy?96:Math.min(212,Math.round(scale*.51)+82)
    const spread=Math.min(1.85,w*.427/scale)
    const shift=angle+tilt+dx*.8+dy*.6
    ctx.globalCompositeOperation='lighter'
    ctx.strokeStyle=accent
    ctx.lineWidth=Math.max(.78,scale*.0056)
    for(let k=0;k<(l>.01?n*2:n);k++){
      const u=(k%n)/n,a=u*tau,x=2*u-1
      const twist=a*3-t, radius=.676+.065*cos(twist)+.035*sin(a*5+t)
      const tube=(.255+.072*sin(twist)+.052*cos(5*a+t*1.2)+energy*.19)
      const rise=.19*sin(a*2+t)+.11*cos(twist)
      const envelope=sin(PI*u)**.7
      const freq=state==='compose'?letters*.12:0
      const wav=envelope*sin(a*2.2-t*2+freq+shift)*(.26+energy*.38)
      const helix=a*1.65+t+shift+(k>=n?PI:0)
      const cx=cos(a),cy=sin(a)
      const depth=sb*cx*radius+sa*cy*radius+ca*rise
      ctx.globalAlpha=Math.min(1,Math.max(.32,.66+.3*depth+.11*cos(3*a+t)+.11*pulse))*(k>=n?l*.72:1)
      ctx.beginPath()
      for(const [p,q] of ring){
        const r=radius+tube*p
        const X=r*cx,Y=r*cy,Z=rise+tube*q
        const oy=ca*Y-sa*Z,oz=sa*Y+ca*Z
        const ox=cb*X-sb*oz
        const zoom=1+.09*(sb*X+cb*oz)
        const wx=x*1.03+envelope*.12*p
        const wy=wav+envelope*(.24+energy*.18)*q
        const hx=x*.94+.105*p
        const hy=(.42+pulse*.12)*sin(helix)+.13*q+.06*p*cos(helix)
        const px=o*ox*zoom+v*wx*spread+l*hx
        const py=o*oy*zoom+v*wy+l*hy
        ctx.lineTo(scale*px,scale*py)

      }
      ctx.stroke()
    }
    ctx.globalAlpha=1
    ctx.globalCompositeOperation='source-over'
    pulse*=.92
    if(!paused)wake()
  }
  return {
    playback(clock){if(!paused){playback=clock;wake()}},
    preview(value){
      preview=value
      stage.dataset.preview=value===1?'send':value===2?'receive':''
      wake()
    },
    state(value,listeningTime=30){
      if(value!=='waiting')playback=null
      preview=null
      stage.dataset.preview=''
      reset.hidden=!touched||value!=='home'
      if(state!==value){
        clearInterval(timer)
        const seconds=value==='listening'?listeningTime:value==='waiting'?45:0
        $('clock').hidden=!seconds
        if(seconds){
          deadline=performance.now()+seconds*1000
          const tick=()=>{
            const left=Math.max(0,(deadline-performance.now())/1000)
            $('clock').textContent=Math.ceil(left)+'s left'
            $('clock').style.setProperty('--remaining',left/seconds*360+'deg')
            $('clock').classList.toggle('ending',left<=5)
          }
          tick()
          timer=setInterval(tick,250)
        }
      }
      state=value
      $('hint').hidden=touched||state!=='home'
      $('controls').hidden=state!=='home'
      if(state==='home')position()
      $('stage').classList.toggle('live',state==='listening'||state==='waiting')
      if(!paused)$('panel').animate([{opacity:.32,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:260,easing:'ease-out'})
      ping()
    },
    type(n){letters=n;ping()}
  }
}
