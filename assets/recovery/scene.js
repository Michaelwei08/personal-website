// All distances in mm. Frames contain the measured tool pose, target origin and contact.
function decodeTrace([ready, encoded]){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
  const v=new DataView(bytes.buffer), frames=[]
  for(let i=0;i<v.byteLength;i+=24){
    const xyz=Array.from({length:6},(_,j)=>v.getInt16(i+2*j,true)/10)
    frames.push({tip:xyz.slice(0,3),obj:xyz.slice(3),hit:!!bytes[i+12],
      r:Array.from({length:9},(_,j)=>v.getInt8(i+13+j)/127),
      left:bytes[i+22]/4,right:bytes[i+23]/4})
  }
  return {ready,frames}
}

function drawScene(canvas,frames,tick,view){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const dpr=Math.min(window.devicePixelRatio||1,2)
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  }
  const ctx=canvas.getContext('2d')
  ctx.setTransform(dpr,0,0,dpr,0,0)
  const step=Math.min(frames.length-1,tick), f=frames[step]
  const ca=Math.cos(view.angle),sa=Math.sin(view.angle)
  const scale=Math.min(w*.85,h*.72)/view.span
  function project([x,y,z]){
    const [a,b,c]=view.center
    const u=x-a,v=y-b,depth=sa*u+ca*v
    return [w/2+scale*(ca*u-sa*v),h*.54+scale*(depth*.48-(z-c)*.877),depth*.877+(z-c)*.48]
  }
  function line(points,color,width=1){
    ctx.beginPath()
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
  }
  function poly(points,color){
    ctx.beginPath()
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    ctx.closePath();ctx.fillStyle=color;ctx.fill()
    ctx.lineWidth=.55;ctx.strokeStyle='#102934';ctx.stroke()
  }
  const bg=ctx.createRadialGradient(w*.48,h*.45,0,w*.48,h*.45,Math.max(w,h)*.68)
  bg.addColorStop(0,'#244753');bg.addColorStop(1,'#091b25')
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
  const grid=view.span>360?50:20, wide=grid*60
  const plane=view.center[2]-view.span*.21
  for(let i=-34;i<=34;i++){
    const col=i%5?'#ffffff0c':'#ffffff20'
    line([project([i*grid,-wide,plane]),project([i*grid,wide,plane])],col)
    line([project([-wide,i*grid,plane]),project([wide,i*grid,plane])],col)
  }
  const pos=project(f.tip),goal=project(f.obj),floor=project([...f.tip.slice(0,2),plane])
  ctx.setLineDash([4,4]);line([pos,floor],'#8bd9e680');line([pos,goal],'#ffc37699');ctx.setLineDash([])
  ctx.lineCap='round'
  const trail=frames.slice(0,step+1)
  line(trail.map(a=>project(a.obj)),'#eeb56799',1.6)
  line(trail.map(a=>project(a.tip)),'#68ecff',2.6)
  // Project a schematic parallel-jaw gripper through the recorded site rotation.
  const faces=[],size=Math.min(2.5,Math.max(1,0.50/scale))
  function transform(x,y,z){
    return project(f.tip.map((p,j)=>p+size*(x*f.r[j*3]+y*f.r[j*3+1]+z*f.r[j*3+2])))
  }
  function block(x,y,z,a,b,c,material){
    const corners=Array.from({length:8},(_,i)=>transform(x+(i&1?a:-a),y+(i&2?b:-b),z+(i&4?c:-c)))
    const sides=[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]]
    for(const [j,ids] of sides.entries()){
      const pts=ids.map(i=>corners[i])
      faces.push([pts.reduce((s,p)=>s+p[2],0),pts,material[j]])
    }
  }
  const metal=['#e8f2f4','#617f92','#b7cbd5','#a7c6d0','#839faa','#d4e4ec']
  const dark=['#537281','#1a343f','#2d5061','#416575','#173542','#385a66']
  const blue=['#7fe8ff','#0e7395','#46c7db','#36b5d0','#06a3c8','#37d5ed']
  block(0,0,-78,15,16,13,dark)
  block(0,0,-63,16,19,3,blue)
  block(0,0,-49,18,52,11,metal)
  block(0,0,-36,12,46,3,dark)
  for(const y of [f.left+4,-f.right-4]){
    block(0,y,-20,9,5,14,metal)
    block(0,y,-2,9,5,6,f.hit?blue:dark)
  }
  faces.sort((a,b)=>a[0]-b[0]).forEach(([,pts,c])=>poly(pts,c))
  function dot([x,y],r,c){
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=c;ctx.fill()
  }
  if(f.hit){dot(pos,14,'#70ffb933');dot(pos,7,'#78f6ad')}
  dot(pos,3.5,'#67edff')
  const [x,y]=goal
  poly([[x-6,y],[x,y-6],[x+6,y],[x,y+6]],'#ffb351')
}
