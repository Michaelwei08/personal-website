'use strict'
const $=id=>document.getElementById(id)
const strategies=[
  ['Continue','Use all ten commands, then request the next plan.'],
  ['Pause','Stop now and wait until step 10 to request a plan.'],
  ['Maintain contact','Hold the tool in place with feedback until step 10.'],
  ['Replan now','Stop and request a new plan immediately.']
]
const targets={6:'Cabinet drawer',19:'Moka pot',20:'Stove switch',22:'Cabinet drawer',28:'Upper drawer',
  33:'Microwave door',38:'Moka pot',46:'Soup can',55:'Soup can',57:'Cream cheese'}
const data=new Map(window.recoveryCases), cache=new Map()
const goals={6:'Open the bottom drawer',19:'Put the moka pot on the stove',20:'Turn on the stove',
  22:'Close the bottom drawer',28:'Close the top drawer',33:'Close the microwave',
  38:'Put the right moka pot on the stove',46:'Put the soup can in the basket',
  55:'Put the soup can in the tray',57:'Put the cream cheese in the tray'}
window.traces={}
const view={angle:.78}
let trials,arms,key,choice=null,short=false,tick=3,playing=false,frameId
function label(k){
  const [task,start,r]=k.split('_')
  return 'T'+task+' · '+start+' · '+(r==='M'?'SmolVLA':'π0.5')
}
const cards=strategies.map(([name,desc],i)=>{
  const pick=document.createElement('button')
  pick.innerHTML='<b>0'+(i+1)+'</b><div>'+name+'<span>'+desc+'</span></div>'
  pick.onclick=()=>reveal(i)
  $('options').append(pick)
  const panel=document.createElement('div')
  panel.className='panel'
  panel.innerHTML='<div class="meta"><b>'+name+'</b><span></span></div><canvas aria-label="'+name+
    ' simulation trace"></canvas><div class="meta"><span></span><span></span></div>'
  $('panels').append(panel)
  panel.tabIndex=0
  panel.setAttribute('role','button')
  panel.setAttribute('aria-label','Enlarge '+name)
  panel.onclick=()=>{
    const expand=!panel.classList.contains('expanded')
    cards.forEach(c=>{c.panel.hidden=expand&&c.panel!==panel})
    panel.classList.toggle('expanded',expand)
    panel.setAttribute('aria-label',expand?'Show all four panels':'Enlarge '+name)
    draw()
    filmPlayer.modeUI()
  }
  panel.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();panel.click()}
  }
  return {panel,canvas:panel.querySelector('canvas'),fields:panel.querySelectorAll('span')}
})
function loadGroup(group){
  if(!cache.has(group)){
    cache.set(group,new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='/assets/recovery/v58-'+group+'.js'
      script.onload=()=>resolve(window.traces[group])
      script.onerror=()=>{cache.delete(group);reject(Error('Trace unavailable'))}
      document.head.append(script)
    }))
  }
  return cache.get(group)
}
function filterList(initial){
  const include={all:()=>true,split:b=>b.includes('0')&&b.includes('1'),
    save:b=>b[0]==='0'&&b.includes('1'),lost:b=>b==='0000',win:b=>b==='1111'}
  trials=[...data.keys()].filter(k=>include[$('filter').value](data.get(k)))
  $('trial').replaceChildren(...trials.map(k=>new Option(label(k),k)))
  $('filter').setAttribute('aria-description',trials.length+' trials')
  select(initial||trials[0])
}
async function select(k){
  pause();key=k;choice=null;view.angle=.78
  $('watch').disabled=true
  $('task').textContent=goals[k.split('_')[0]]
  $('trial').value=k;$('stage').hidden=true;$('status').hidden=false
  $('status').textContent='Loading recorded trajectories…'
  const [task,,r]=key.split('_')
  try{
    const group=await loadGroup(task+r)
    if(k!==key)return
    arms=group[key].map(decodeTrace)
    $('status').hidden=true;$('stage').hidden=false
    $('target').textContent=targets[task]
    $('task').textContent=goals[task]
    $('model').textContent=label(k)
    filmPlayer.load(k)
    showQuestion()
  }catch(e){
    if(k!==key)return
    $('stage').hidden=true;$('status').hidden=false
    $('status').textContent='Could not load this trial. Choose another trial or reload to try again.'
    console.error(e)
  }
}
function bounds(n){
  const min=[-55,-55,-35],max=[55,55,90]
  for(const arm of arms){
    for(const f of arm.frames.slice(0,n+1)){
      for(const p of [f.tip,f.obj])p.forEach((v,j)=>{
        min[j]=Math.min(min[j],v);max[j]=Math.max(max[j],v+(j===2?65:0))
      })
    }
  }
  view.center=max.map((v,i)=>(v+min[i])/2)
  view.span=Math.hypot(...max.map((v,i)=>v-min[i]))
}
function showQuestion(){
  pause();choice=null;tick=3
  cards.forEach(({panel},i)=>{
    panel.hidden=false;panel.classList.remove('expanded')
    panel.setAttribute('aria-label','Enlarge '+strategies[i][0])
  })
  $('ask').hidden=false;$('results').hidden=true
  filmPlayer.modeUI()
  if(filmPlayer.active())filmPlayer.sync(3)
  const hit=arms[0].frames[3].hit
  $('touch').textContent=hit?'● In contact':'○ No contact'
  $('touch').className=hit?'on':''
  bounds(3);draw()
}
function reveal(i){
  choice=i
  filmPlayer.modeUI()
  $('ask').hidden=true;$('results').hidden=false
  const bits=data.get(key),wins=bits.split('1').length-1
  $('verdict').textContent=(i<0?'':strategies[i][0]+(bits[i]==='1'?' succeeded. ':' failed. '))+
    wins+' of 4 actions succeeded.'
  cards.forEach(({panel,fields},j)=>{
    const ok=bits[j]==='1'
    panel.classList.toggle('picked',i===j)
    fields[0].textContent=(i===j?'Your pick · ':'')+(ok?'Success':'Failure')
    fields[0].className=ok?'pass':'fail'
  })
  short=false;windowSize()
  $('results').scrollIntoView({block:'start'})
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play()
}
function windowSize(){
  const n=Math.max(...arms.map(a=>a.frames.length-1))
  $('time').max=short?Math.min(25,n):n
  $('range').textContent=short?'Full trial':'First 25 steps'
  $('range').disabled=n<=25
  bounds(+$('time').max);seek(3)
}
function draw(){
  if(!arms||$('stage').hidden)return
  if(choice===null){
    if(filmPlayer.active())filmPlayer.paint($('single'),0)
    else drawScene($('single'),arms[0].frames,3,view)
    return
  }
  $('clock').textContent='Step '+tick+' · '+(tick/20).toFixed(2)+'s'
  $('time').value=tick
  cards.forEach(({canvas,fields},i)=>{
    const {frames,ready}=arms[i],at=Math.min(tick,frames.length-1),f=frames[at]
    fields[1].textContent=(f.hit?'● Contact':'○ No contact')+' · '+Math.round(Math.hypot(...f.tip))+' mm'
    fields[1].className=f.hit?'on':''
    fields[2].textContent=at===frames.length-1?'Ended · '+at:'Next plan @ '+ready
    if(filmPlayer.active())filmPlayer.paint(canvas,i)
    else drawScene(canvas,frames,tick,view)
  })
}
function pause(){
  filmPlayer.stop()
  playing=false;cancelAnimationFrame(frameId);$('play').textContent='Play'
}
function seek(n){
  pause();tick=Math.max(0,Math.min(+$('time').max,n))
  if(filmPlayer.active())filmPlayer.sync(tick)
  draw()
}
function play(){
  if(playing){pause();return}
  if(tick>=+$('time').max)tick=0
  let prev=performance.now(),step=tick
  playing=true;$('play').textContent='Pause'
  if(filmPlayer.active()){filmPlayer.start();return}
  function loop(now){
    step+=(now-prev)*.02*Number($('speed').value);prev=now
    const n=Math.min(Math.floor(step),+$('time').max)
    if(n!==tick){tick=n;draw()}
    if(n>=+$('time').max)pause()
    else frameId=requestAnimationFrame(loop)
  }
  frameId=requestAnimationFrame(loop)
}
$('filter').onchange=()=>filterList()
$('trial').onchange=e=>select(e.target.value)
function advance(n){select(trials[(trials.indexOf(key)+n+trials.length)%trials.length])}
$('prev').onclick=()=>advance(-1)
$('next').onclick=()=>advance(1)
$('shuffle').onclick=()=>advance(1+Math.floor(Math.random()*(trials.length-1)))
$('time').oninput=e=>seek(+e.target.value)
$('back').onclick=()=>seek(tick-1)
$('forward').onclick=()=>seek(tick+1)
$('play').onclick=play
$('range').onclick=()=>{short=!short;windowSize()}
$('reset').onclick=()=>{showQuestion();$('ask').scrollIntoView({block:'nearest'})}
$('skip').onclick=()=>reveal(-1)
$('watch').onclick=()=>{
  if($('stage').hidden)return
  if(choice===null)reveal(-1)
  $('results').scrollIntoView({block:'start'})
  if(!playing)play()
}
if(!document.fullscreenEnabled)$('expand').hidden=true
$('expand').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange',()=>{
  $('expand').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen')
  draw()
})
$('rotate').onclick=()=>{view.angle+=Math.PI/4;draw()}
$('home').onclick=()=>{view.angle=.78;draw()}
for(const c of document.querySelectorAll('canvas')){
  let pos
  c.onpointerdown=e=>{if(!filmPlayer.active()){c.setPointerCapture(e.pointerId);pos=e.clientX}}
  c.onpointermove=e=>{
    if(!c.hasPointerCapture(e.pointerId))return
    view.angle+=(e.clientX-pos)*.012;pos=e.clientX;draw()
  }
}
window.addEventListener('resize',draw)
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')document.querySelector('.expanded')?.click()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
for(const button of document.querySelectorAll('[data-trial]')){
  button.onclick=()=>{
    $('filter').value='all'
    filterList(button.dataset.trial)
    document.querySelector('.trialbar').scrollIntoView({block:'start'})
  }
}
filterList('46_36_M')
