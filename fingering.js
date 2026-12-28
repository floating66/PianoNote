// Fingering lives in the existing revisioned progress record. Never write
// generated suggestions into the user's score or replace the progress object.
const Fingers=(()=>{
 const modes={off:'关闭',key:'关键指法',all:'全部指法'}
 const field='@fingering.v1'
 const step=12
 const finger=n=>Number.isInteger(+n)&&+n>=1&&+n<=5?+n:0
 const isBlack=n=>[1,3,6,8,10].includes(n%12)
 const slot=(j,t,h)=>[j,t,h].join(':')
 function read(){
  const records=JSON.parse(localStorage.getItem('pn.progress')||'null')||{}
  records[field]??={}
  return records
 }
 const choices=[[]]
 for(let mask=1;mask<32;mask++){
  const f=[1,2,3,4,5].filter(n=>mask&(1<<(n-1)))
  ;(choices[f.length]??=[]).push(f)
 }
 // Both hands use thumb-to-pinky order. In that orientation the same
 // motion and crossing costs work for ascending and descending left hand.
 function shapes(g){
  const a=g.notes
  const variants=(choices[a.length]||[]).filter(f=>a.every((v,i)=>!v.fixed||v.fixed===f[i]))
  if(!variants.length||Math.abs(a.at(-1).n-a[0].n)>14)return []
  return variants.map(f=>{
   let cost=0
   for(let i=0;i<f.length;i++){
    const k=f[i],v=a[i]
    if(isBlack(v.n))cost+=k===1?2.1:k===5?1.05:0
    if(k===5)cost+=.15
    if(k===4)cost+=.07
    for(let j=0;j<i;j++){
     const semis=Math.abs(v.n-a[j].n),span=k-f[j]
     const ideal=span*1.75+(f[j]===1?1.1:0)
     const max=f[j]===1?[0,6,9,11,12][span]:[0,3,5,8][span]
     cost+=.21*(semis-ideal)**2+4*Math.max(0,semis-max)**2
     if(semis<=2&&span>1)cost+=3
    }
   }
   if(f.length>1)cost+=(f[0]!==1?.7:0)+(f.at(-1)!==5?.4:0)
   return {f,cost,total:Infinity}
  })
 }
 function transition(a,p,b,q){
  const dir=b.h?-1:1,solo=a.notes.length===1&&b.notes.length===1
  if(solo){
   const d=(b.notes[0].n-a.notes[0].n)*dir
   const x=p[0],y=q[0],s=y-x,dist=Math.abs(d)
   if(d===0)return s===0?0:3.6
   if(dist>=10)return .35*Math.abs(y-3)
   if(!s)return dist<6?7:3
   if(d*s<0){
    const thumb=d>0?y===1:x===1,other=d>0?x:y
    return thumb&&dist<=4?1.9+Math.abs(3-other)*.6+(other===5?3:0):6
   }
   const gap=Math.abs(s)
   const target=gap*1.85+(Math.min(x,y)===1&&dist>=3?.8:0)
   return Math.min(5,.32*(dist-target)**2)+(dist<=2&&gap>1?1.2:0)
  }
  let best=Infinity,common=0
  a.notes.forEach((u,i)=>b.notes.forEach((v,j)=>{
   if(u.n===v.n&&p[i]!==q[j])common+=1.7
   best=Math.min(best,Math.abs(u.n-v.n-dir*(p[i]-q[j])*2))
  }))
  return common+Math.min(best*.45,3)
 }
 function solve(line){
  // Find a low-cost path across the whole phrase instead of assigning
  // the fingers independently. Written and user fingerings constrain it.
  let prev
  function finish(){
   if(!prev)return
   let state=prev.options.reduce((a,b)=>a.total<=b.total?a:b)
   for(let g=prev;g;g=g.prev){
    g.notes.forEach((v,i)=>v.value=state.f[i])
    state=state.back
   }
   prev=null
  }
  for(const g of line){
   const options=shapes(g)
   if(!options.length||prev&&g.beat-prev.end>=.75)finish()
   if(!options.length)continue
   g.options=options;g.prev=prev
   for(const s of options){
    if(!prev){s.total=s.cost;continue}
    for(const last of prev.options){
     const value=last.total+transition(prev,last.f,g,s.f)+s.cost
     if(value<s.total){s.total=value;s.back=last}
    }
   }
   prev=g
  }
  finish()
  for(const g of line){
   const a=g.prev?.notes[0],b=g.notes[0],delta=a?(b.n-a.n)*(g.h?-1:1):0
   const shift=a&&delta!==0&&((b.value-a.value)*delta<=0||Math.abs(delta)>=7)
   const shape=g.notes.length>1&&g.notes.map(v=>v.n).join()!==g.prev?.notes.map(v=>v.n).join()
   g.key=!a||!!shift||shape||g.notes.some(v=>v.fixed)
   delete g.options
  }
 }
 function plan(bars,edits){
  const groups=new Map(),lines=[[],[]]
  let base=0
  bars.forEach((bar,j)=>{
   for(const v of bar.notes){
    if(v.tie)continue
    const id=slot(j,v.t,v.h),beat=base+v.t/480
    if(!groups.has(id))groups.set(id,{id,beat,j,h:v.h,t:v.t,end:beat,notes:[]})
    const g=groups.get(id),key=slot(j,v.sourceT??v.t,v.h)+':'+v.n
    if(g.notes.some(x=>x.n===v.n))continue
    const manual=finger(edits[key]),written=finger(v.finger)||finger(v.fingering)
    g.notes.push({key,n:v.n,manual,written,fixed:manual||written,value:manual||written})
    g.end=Math.max(g.end,beat+v.d/480)
   }
   base+=bar.len/480
  })
  for(const g of groups.values()){
   g.notes.sort((a,b)=>g.h?b.n-a.n:a.n-b.n)
   lines[g.h].push(g)
  }
  for(const line of lines)solve(line.sort((a,b)=>a.beat-b.beat))
  return groups
 }
 function mount({score,bars,panel,button,hand,current,pause,redraw,caption}){
  const prefs=read()[field]
  let mode=Object.hasOwn(modes,prefs.mode)?prefs.mode:'key'
  let edits=prefs[score]||{},groups=plan(bars,edits)
  const listeners=new AbortController(),signal=listeners.signal
  let dialog,hold,press,suppress=0
  const control=document.createElement('span'),toggle=document.createElement('button')
  control.className='fpControl'
  toggle.type='button'
  toggle.className='fpSwitch'
  toggle.setAttribute('role','switch')
  toggle.setAttribute('aria-label','显示指法')
  button.replaceWith(control)
  control.append(button,toggle)
  const used=h=>hand()===2||hand()===h
  function label(){
   button.textContent='指法'
   toggle.setAttribute('aria-checked',String(mode!=='off'))
   button.dataset.mode=mode
   button.setAttribute('aria-label','指法，'+modes[mode])
   button.setAttribute('aria-haspopup','dialog')
  }
  function store(change){
   const records=read(),data=records[field]
   change(data)
   localStorage.setItem('pn.progress',JSON.stringify(records))
   window.dispatchEvent(new Event('pn-record'))
   mode=data.mode||'key'
   const next=data[score]||{}
   if(JSON.stringify(next)!==JSON.stringify(edits))groups=plan(bars,next)
   edits=next
   label();redraw()
  }
  function changeMode(next){
   store(d=>{
    if(next==='off'&&mode!=='off')d.lastMode=mode
    d.mode=next
   })
  }
  toggle.onclick=()=>changeMode(mode==='off'?(read()[field].lastMode==='all'?'all':'key'):'off')
  function shown(g){
   return g&&used(g.h)&&mode!=='off'&&(mode==='all'||g.key)
  }
  const ordered=g=>g.h?g.notes:[...g.notes].reverse()
  function mark(id,x,y){
   const g=groups.get(id)
   if(!shown(g))return ''
   const notes=ordered(g).filter(v=>v.value)
   if(!notes.length)return ''
   if(!g.h)y-=(notes.length-1)*step
   return '<g class="fpMark" data-fp="'+id+'" transform="translate('+x+' '+y+')"><rect x="-9" y="-8" width="18" height="'+(notes.length*step+4)+'" fill="transparent"/>'+
    notes.map((v,i)=>'<text x="0" y="'+(i*step)+'" class="'+(v.manual?'fpMine':'')+'">'+v.value+'</text>').join('')+'</g>'
  }
  // Only inspect the visible PDF slice. The outermost ink in each column
  // includes slurs, tuplets and lyrics as well as the staff.
  function clearances(img,crop,w){
   const [x,y,width,height]=crop,canvas=document.createElement('canvas')
   const W=canvas.width=Math.ceil(w*2),H=canvas.height=Math.ceil(W*height*img.naturalHeight/(width*img.naturalWidth))
   const ctx=canvas.getContext('2d')
   if(!ctx)return
   ctx.drawImage(img,x*img.naturalWidth,y*img.naturalHeight,width*img.naturalWidth,height*img.naturalHeight,0,0,W,H)
   const data=ctx.getImageData(0,0,W,H).data,edges=[[],[]]
   for(let i=0;i<W;i++)for(let h=0;h<2;h++){
    let d=0
    while(d<H*.27&&data[4*((h?H-1-d:d)*W+i)]>207)d++
    edges[h][i]=d*w/W
   }
   return (h,x)=>Math.min(...edges[h].slice(Math.max(0,Math.floor((x-10)*W/w)),Math.ceil((x+10)*W/w)))-5
  }
  function rails(row,indices,fraction){
   if(mode==='off')return
   const bands=[]
   for(const h of [0,1]){
    if(!used(h))continue
    const positions=new Map()
    for(const j of indices)for(const v of bars[j].notes){
     const id=slot(j,v.t,h),g=groups.get(id)
     if(v.h===h&&shown(g)&&!positions.has(id))positions.set(id,fraction(bars[j],v.t))
    }
    const rail=document.createElement('div')
    rail.className='fpRail '+(h?'fpBass':'fpTreble')
    for(const [id,f] of [...positions].sort((a,b)=>a[1]-b[1])){
     const notes=ordered(groups.get(id)).filter(v=>v.value)
     if(!notes.length)continue
     const pin=document.createElement('button')
     pin.type='button';pin.dataset.fp=id
     pin.setAttribute('aria-label',(h?'左手':'右手')+'指法 '+notes.map(v=>v.value).join('、'))
     pin.style.left='clamp(7px,'+f*100+'%,calc(100% - 7px))'
     pin.anchor=f
     pin.innerHTML=notes.map(v=>'<b class="'+(v.manual?'fpMine':'')+'">'+v.value+'</b>').join('')
     rail.append(pin)
    }
    if(rail.childElementCount){
     bands.push({rail,h})
     h?row.append(rail):row.prepend(rail)
    }
   }
   if(!bands.length)return
   function layout(w,space){
    for(const {rail,h} of bands){
     let height=0
     const recent=[]
     for(const pin of rail.children){
      const x=Math.max(7,Math.min(w-7,pin.anchor*w))
      let offset=space?-space(h,x):2
      while(recent.length&&x-recent[0].x>=10)recent.shift()
      for(const other of recent)offset=Math.max(offset,other.end)
      const end=offset+pin.childElementCount*10.5
      recent.push({x,end})
      pin.style[h?'top':'bottom']=offset+'px'
      height=Math.max(height,end)
     }
     rail.style.height=Math.ceil(height)+'px'
    }
   }
   layout(panel.clientWidth*parseFloat(row.style.width)/100)
   return (img,crop)=>{
    const w=row.getBoundingClientRect().width
    if(!w)return
    let space
    try{space=clearances(img,crop,w)}catch{return}
    if(space)layout(w,space)
   }
  }
  function open(ids){
   if(dialog?.open)return
   pause()
   const selected=ids.filter(id=>groups.has(id)&&used(groups.get(id).h))
   dialog=document.createElement('dialog')
   dialog.className='fpDialog'
   dialog.setAttribute('aria-label','指法设置')
   document.body.append(dialog)
   function draw(){
    const j=groups.get(selected[0])?.j
    let html='<header><strong>指法</strong><button data-close>完成</button></header><div class="fpModes">'+
     Object.entries(modes).map(([k,v])=>'<button data-mode-choice="'+k+'" aria-pressed="'+(mode===k)+'">'+v+'</button>').join('')+'</div>'
    if(selected.length){
     const title=caption?caption(groups.get(selected[0])):'第 '+(j+1)+' 小节'
     html+='<div class="fpCaption">'+title+'<small>长按音符可修改</small></div>'
     for(const id of selected){
      const g=groups.get(id)
      for(const v of ordered(g)){
       html+='<div class="fpEdit" data-key-id="'+v.key+'"><strong>'+(g.h?'左':'右')+' · '+nameOf(v.n)+'</strong>'+
        [1,2,3,4,5].map(k=>'<button data-value="'+k+'" aria-pressed="'+(v.value===k)+'" class="'+(v.manual?'fpManual':'')+'">'+k+'</button>').join('')+
        '<button class="fpAuto" data-value="0" '+(v.manual?'':'disabled')+'>'+(v.written?'原谱':'自动')+'</button></div>'
      }
     }
    }
    html+='<footer role="status"></footer>'
    dialog.innerHTML=html
    syncLabel()
   }
   function syncLabel(){
    if(dialog?.open)dialog.querySelector('footer').textContent=Library.status().split(' · 上次')[0]
   }
   dialog.onclick=e=>{
    const el=e.target.closest('button')
    if(!el){if(e.target===dialog&&e.clientY<dialog.getBoundingClientRect().top)dialog.close();return}
    if(el.hasAttribute('data-close'))return dialog.close()
    try{
     if(el.dataset.modeChoice)changeMode(el.dataset.modeChoice)
     else{
      const key=el.closest('.fpEdit').dataset.keyId,k=+el.dataset.value
      const g=groups.get(key.slice(0,key.lastIndexOf(':')))
      const i=g.notes.findIndex(v=>v.key===key)
      if(k&&g.notes.some((v,j)=>v.manual&&j!==i&&(j-i)*(v.manual-k)<=0)){
       dialog.querySelector('footer').textContent='请先把冲突的指法恢复为自动'
       return
      }
      store(d=>{
       const map=d[score]??={}
       if(k)map[key]=k;else delete map[key]
       if(!Object.keys(map).length)delete d[score]
      })
     }
     draw()
    }catch{dialog.querySelector('footer').textContent='保存失败，请检查本机存储空间'}
   }
   dialog.onclose=()=>{window.removeEventListener('pn-finger-sync',syncLabel);dialog.remove();dialog=null}
   window.addEventListener('pn-finger-sync',syncLabel)
   draw();dialog.showModal();syncLabel()
  }
  function clearHold(){clearTimeout(hold);press=null}
  function identify(e){
   const target=e.target.closest('[data-fp]')
   if(target)return [target.dataset.fp]
   const pdf=e.target.closest('.pnSystem')
   if(pdf?.fingerAt){
    const pair=pdf.fingerAt(e.clientX)
    return pair?[0,1].map(h=>slot(...pair,h)):[]
   }
   const svg=e.target.closest('svg')
   let best=Infinity,id
   if(svg)for(const el of svg.querySelectorAll('[data-fp-note]')){
    if(!groups.has(el.dataset.fpNote)||!used(groups.get(el.dataset.fpNote).h))continue
    const r=el.getBoundingClientRect()
    const d=Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)
    if(d<best){best=d;id=el.dataset.fpNote}
   }
   return id?[id]:[]
  }
  panel.addEventListener('pointerdown',e=>{
   clearHold();suppress=0
   if(e.button!==0||!e.isPrimary)return
   press={x:e.clientX,y:e.clientY}
   hold=setTimeout(()=>{
    const ids=identify(e)
    if(ids.length){suppress=performance.now()+1100;open(ids)}
   },460)
  },{signal})
  panel.addEventListener('pointermove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)clearHold()},{signal})
  for(const name of ['pointerup','pointercancel'])window.addEventListener(name,clearHold,{signal})
  panel.addEventListener('contextmenu',e=>e.preventDefault(),{signal})
  panel.addEventListener('click',e=>{
   const target=e.target.closest('[data-fp]')
   if(!target&&performance.now()>suppress)return
   e.preventDefault();e.stopImmediatePropagation()
   if(target&&performance.now()>suppress)open([target.dataset.fp])
  },{capture:true,signal})
  button.onclick=()=>{const [j,t]=current();open([0,1].map(h=>slot(j,t,h)))}
  label()
  return {mark,rails,slot,step,depth(j,h){
   if(mode==='off'||!used(h))return 0
   let max=0
   for(const v of bars[j].notes){
    const g=groups.get(slot(j,v.t,h))
    if(shown(g))max=Math.max(max,g.notes.filter(n=>n.value).length)
   }
   return max
  },destroy(){clearHold();listeners.abort();dialog?.close();button.onclick=null;control.replaceWith(button)}}
 }
 return {mount,slot,plan,step}
})()
