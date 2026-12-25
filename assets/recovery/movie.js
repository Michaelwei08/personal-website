'use strict'
// A single silent 2x2 film keeps all four branches on the same decoded frame.
const filmPlayer=(()=>{
  let video, ready=false, wantsFilm=true, failed=false, request=0, sampled=false
  const node=id=>document.getElementById(id)
  const active=()=>wantsFilm&&ready
  function modeUI(){
    const activeFilm=active()
    node('still').hidden=!wantsFilm||failed||node('still').dataset.ready!=='1'
    node('film').setAttribute('aria-pressed',String(wantsFilm))
    node('trace').setAttribute('aria-pressed',String(!wantsFilm))
    node('stage').classList.toggle('cinema',activeFilm)
    node('stage').classList.toggle('comparing',choice!==null)
    node('watch').disabled=node('stage').hidden
    node('traceInfo').hidden=activeFilm||(choice===null&&!node('still').hidden)
    node('filmInfo').hidden=!activeFilm
    node('filmInfo').textContent='MuJoCo · External camera · '+
      (sampled?'20 Hz through step 12, then 5 Hz with final poses':'20 Hz · Every control step')+
      (choice===null?'':document.querySelector('.expanded')?' · Select the panel to return':' · Select a panel to enlarge')
    node('notice').hidden=!wantsFilm||activeFilm
    node('notice').textContent=failed?'Scene unavailable. Showing measured trajectories. Select MuJoCo scene to retry.':
      'Loading the MuJoCo scene. You can explore the trajectories while it loads.'
  }
  function stop(){
    cancelAnimationFrame(request)
    if(video)video.pause()
  }
  function fallback(v){
    if(video!==v)return
    pause()
    ready=false;failed=true
    modeUI();draw()
  }
  function load(k){
    stop()
    if(video){
      video.onerror=video.onloadeddata=video.onseeked=null
      video.removeAttribute('src')
      video.load()
      video.remove()
    }
    failed=ready=false
    const still=node('still')
    still.dataset.ready='0'
    still.onload=()=>{still.dataset.ready='1';modeUI()}
    still.onerror=()=>{still.dataset.ready='0';modeUI()}
    still.alt=goals[k.split('_')[0]]+' — MuJoCo reconstruction after three commands'
    still.src='/assets/recovery/stills/'+k+'.webp'
    sampled=new Set(data.get(k)).size===1
    modeUI()
    const v=video=document.createElement('video')
    v.muted=true;v.playsInline=true;v.preload='auto'
    v.className='decoder'
    v.setAttribute('aria-hidden','true')
    document.body.append(v)
    v.onerror=()=>fallback(v)
    v.onloadeddata=()=>{
      if(v!==video||!wantsFilm)return
      if(Math.round(v.duration*20)!==Math.max(...arms.map(a=>a.frames.length))){
        fallback(v);return
      }
      v.onseeked=()=>{
        if(v!==video||!wantsFilm)return
        const resume=playing&&!ready
        if(resume)pause()
        ready=true;modeUI()
        if(Math.abs(v.currentTime*20-tick)>.95&&!playing){sync(tick);return}
        draw()
        if(resume)play()
      }
      sync(tick)
    }
    v.src='/assets/recovery/films/'+k+'.mp4'
  }
  function sync(n){
    if(video&&video.readyState>=1){
      const t=(n+.12)/20
      if(Math.abs(video.currentTime-t)>.0005)video.currentTime=t
    }
  }
  function switchTo(film){
    pause()
    wantsFilm=film
    if(film&&(failed||(!ready&&video?.readyState>=2))){load(key);draw();return}
    modeUI()
    if(active())sync(tick)
    draw()
  }
  function start(){
    const v=video
    sync(tick)
    v.playbackRate=Number(node('speed').value)
    const run=()=>{
      if(v!==video||!playing||!active())return
      const end=Number(node('time').max)
      const step=Math.min(Math.floor(v.currentTime*20+.001),end)
      if(step!==tick){tick=step;draw()}
      if(step>=end||v.ended){
        pause();tick=end;sync(tick);draw()
      }else request=requestAnimationFrame(run)
    }
    v.play().then(()=>{if(v===video&&playing)run()}).catch(err=>{
      if(v===video&&playing&&err.name!=='AbortError')fallback(v)
    })
  }
  function paint(canvas,index){
    const w=video.videoWidth/2,h=video.videoHeight/2
    if(!w||video.readyState<2)return
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    canvas.getContext('2d').drawImage(video,index%2*w,Math.floor(index/2)*h,w,h,0,0,w,h)
  }
  node('speed').onchange=()=>{if(active())video.playbackRate=Number(node('speed').value)}
  node('film').onclick=()=>switchTo(true)
  node('trace').onclick=()=>switchTo(false)
  return {active,load,sync,start,stop,paint,modeUI}
})()
