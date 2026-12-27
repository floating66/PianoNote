/* Shared controls for the library player and the built-in study reader. */
const PracticeUI=(()=>{
 const paths={
  back:'M15 5l-7 7 7 7',reset:'M4 4v6h6 M4 10a8.5 8.5 0 1 1 1 7',
  keys:'M2 5h20v14H2z M7 5v14M12 5v14M17 5v14M6 5v7h2V5m8 0v7h2V5',
  score:'M3 5h18M3 9h18M3 13h18M3 17h18M16 4v10a2.6 2.2 0 1 1-2.6-2.2h2.5',
  plus:'M12 5v14M5 12h14',done:'M5 12l4 4 10-10',down:'M6 9l6 6 6-6',
  tempo:'M4 20L9 4h6l5 16z M8 15h8M12 15l8-11M16 7l3 2',
  accent:'M5 6l14 6-14 6',speaker:'M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6M19 6q6 6 0 12',
  loop:'M3 11V9a3 3 0 0 1 3-3h14l-3-3m0 6 3-3M21 13v2a3 3 0 0 1-3 3H4l3 3m0-6-3 3'
 }
 const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
 let dismiss=()=>{}
 function tempo(anchor,control){
  dismiss()
  const backdrop=document.createElement('div')
  backdrop.className='pn pnTempoShade'
  backdrop.innerHTML='<section role="dialog" aria-label="节拍器" aria-modal="true" class="pnTempoSheet">'+
    '<div class="ptTop"><b>节拍器</b><button class="ptSwitch" role="switch" aria-label="节拍器开关"></button></div>'+
    '<div class="ptNumber"><button data-step="-2" aria-label="减慢 2 BPM">−2</button><span><input aria-label="输入速度" type="number" inputmode="numeric" pattern="[0-9]*" min="30" max="240"><small>BPM</small></span><button data-step="2" aria-label="加快 2 BPM">+2</button></div>'+
    '<input class="ptRange" type="range" min="30" max="240" step="1" aria-label="滑动调速">'+
    '<div class="ptOptions"><button class="ptTone" aria-label="切换节拍音色">'+icon('speaker')+'<span></span></button><button class="ptAccent">'+icon('accent')+'首拍重音</button></div>'+
    '<button class="ptDone">完成</button></section>'
  document.body.appendChild(backdrop)
  const find=q=>backdrop.querySelector(q),num=find('input[type=number]'),slider=find('.ptRange')
  const sw=find('.ptSwitch'),strong=find('.ptAccent')
  const sync=()=>{
   num.value=slider.value=control.get()
   slider.style.setProperty('--fill',(control.get()-30)/2.1+'%')
   sw.setAttribute('aria-checked',String(control.enabled()))
   strong.setAttribute('aria-pressed',String(accent.checked))
   find('.ptTone span').textContent=tone.value
  }
  const change=v=>{if(Number.isFinite(v))control.set(Math.max(30,Math.min(240,Math.round(v))));sync()}
  let hold,repeat
  function clear(){clearTimeout(hold);clearInterval(repeat)}
  function keys(e){
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss();return}
   if(e.key==='Enter'&&e.target===num){e.preventDefault();e.stopPropagation();num.blur();return}
   if(e.key==='Tab'){
    const items=[...backdrop.querySelectorAll('button,input')],index=items.indexOf(document.activeElement)
    items[(index+(e.shiftKey?-1:1)+items.length)%items.length].focus()
   }else if(e.target===num||e.target===slider){e.stopPropagation();return}
   else if(e.key==='Enter'||e.key===' ') {e.stopPropagation();return}
   e.preventDefault();e.stopPropagation()
  }
  dismiss=()=>{
   if(!backdrop.isConnected)return
   clear();num.blur();backdrop.remove()
   document.removeEventListener('keydown',keys,true)
   anchor?.setAttribute('aria-expanded','false')
   if(anchor?.isConnected)anchor.focus({preventScroll:true})
   dismiss=()=>{}
  }
  document.addEventListener('keydown',keys,true)
  anchor?.setAttribute('aria-expanded','true')
  backdrop.onclick=e=>{if(e.target===backdrop)dismiss()}
  find('.ptDone').onclick=()=>dismiss()
  sw.onclick=()=>{control.toggle();sync()}
  strong.onclick=()=>{accent.checked=!accent.checked;accent.onchange?.();sync()}
  find('.ptTone').onclick=()=>{tone.selectedIndex=(tone.selectedIndex+1)%tone.options.length;tone.onchange?.();sync()}
  num.onfocus=()=>num.select()
  num.onblur=()=>change(num.value?Number(num.value):control.get())
  slider.oninput=()=>change(+slider.value)
  for(const el of backdrop.querySelectorAll('[data-step]')){
   const step=()=>change(control.get()+Number(el.dataset.step))
   let repeated=false
   el.onpointerdown=e=>{
    el.setPointerCapture(e.pointerId);repeated=false;clear()
    hold=setTimeout(()=>{repeated=true;step();repeat=setInterval(step,90)},390)
   }
   el.onpointerup=el.onpointercancel=el.onlostpointercapture=clear
   el.onclick=e=>{if(!repeated||!e.detail)step();repeated=false}
  }
  sync();sw.focus({preventScroll:true})
 }
 const mapped=b=>b.box?.length===4&&b.box.every(Number.isFinite)&&b.box[2]>b.box[0]&&b.box[3]>b.box[1]
 // The PDF image and the note anchors use the same normalized page coordinates.
 // Split only at engraved bar lines. The original ink never moves relative to the cursor.
 function paper(panel,bars,lo,hi,fetchPage,onSeek,fingers){
  const rows=[],lines=new Map(),files=new Map(),urls=new Map()
  let closed=false,active=null,observer
  for(const [i,b] of bars.entries()){
   if(!mapped(b))continue
   const [l,t,r,bt]=b.box
   let row=rows.at(-1)
   if(!row||row.page!==b.page||Math.abs(row.t-t)>.005){
    row={page:b.page,idx:[],t,bt,l,r}
    rows.push(row)
   }
   row.idx.push(i);row.r=r
  }
  const wide=panel.clientWidth>=620||(panel.clientWidth>=480&&innerHeight<530)
  const width=panel.clientWidth
  const sheet=document.createElement('div')
  sheet.className='pnManuscript'
  const cursor=document.createElement('em')
  cursor.className='pnPlayhead'
  panel.replaceChildren(sheet)
  function assign(el){
   if(closed||el.hasAttribute('data-loading'))return
   observer?.unobserve(el)
   el.dataset.loading='1'
   const p=+el.dataset.page
   if(!files.has(p))files.set(p,fetchPage(p).then(file=>{
    if(closed)return
    const url=URL.createObjectURL(file)
    urls.set(p,url)
    return url
   }))
   files.get(p).then(url=>{
    if(closed)return
    const img=el.querySelector('img')
    img.onload=()=>{
     if(closed)return
     const ratio=img.naturalHeight/img.naturalWidth
     if(Math.abs(ratio-1.4142)>.003)el.style.aspectRatio=el.dataset.ratio/ratio
     if(el.fitFingers){
      const before=active?.parentElement.getBoundingClientRect().top
      el.fitFingers(img)
      if(active)panel.scrollTop+=active.parentElement.getBoundingClientRect().top-before
     }
     el.classList.add('ready')
    }
    img.onerror=()=>el.classList.add('unavailable')
    img.src=url
   }).catch(()=>{if(!closed)el.classList.add('unavailable')})
  }
  if(window.IntersectionObserver)observer=new IntersectionObserver(entries=>{
   for(const item of entries)if(item.isIntersecting)assign(item.target)
  },{root:panel,rootMargin:'80% 0px'})
  for(const [i,row] of rows.entries()){
   const prev=rows[i-1],next=rows[i+1],samePrev=prev?.page===row.page,sameNext=next?.page===row.page
   const top=Math.max(0,samePrev?(row.t+prev.bt)/2:row.t-.011)
   const bottom=Math.min(1,sameNext?(row.bt+next.t)/2:row.bt+.007)
   if(row.idx.at(-1)<lo||row.idx[0]>hi)continue
   const idx=row.idx.filter(j=>j>=lo&&j<=hi)
   const desired=[1,2,3,4].find(n=>n===+localStorage.getItem('pn.line'))||0
   const count=desired|| (wide?idx.length:idx.length>4?3:2)
   for(let j=0;j<idx.length;j+=count){
    const slice=idx.slice(j,j+count),a=slice[0],z=slice.at(-1)
    const left=Math.max(0,bars[a].box[0]-(a===row.idx[0] ? .019:.001))
    const right=Math.min(1,bars[z].box[2]+(z===row.idx.at(-1) ? .005:.001))
    const w=right-left,h=bottom-top
    const el=document.createElement('div')
    el.className='pnSystem'
    el.dataset.page=row.page;el.dataset.first=a;el.dataset.last=z;el.dataset.ratio=w/h
    el.setAttribute('aria-label','原谱第 '+(a+1)+' 至 '+(z+1)+' 小节')
    el.style.width=Math.min(100,100*w/(desired?Math.min(.88,.21*desired):wide ? .87:.44))+'%'
    el.style.aspectRatio=w/(h*1.4142)
    el.innerHTML='<img draggable="false" alt="" style="width:'+100/w+'%;height:'+100/h+'%;left:'+(-left*100/w)+'%;top:'+(-top*100/h)+'%"><span>请联网载入原谱，或切换至练习谱</span>'
    const fraction=(b,t)=>{
     const point=b.notes.find(v=>v.t===t&&v.x>=b.box[0]&&v.x<=b.box[2])?.x
     return ((point??(b.box[0]+(.1+.8*t/b.len)*(b.box[2]-b.box[0])))-left)/w
    }
    for(const n of slice)lines.set(n,{el,fraction,top:Math.max(0,(row.t-top+.01)/h),bottom:Math.max(0,(bottom-row.bt+.01)/h)})
    el.fingerAt=clientX=>{
     const rect=el.getBoundingClientRect(),x=(clientX-rect.left)/rect.width
     let chosen=null,distance=Infinity
     for(const n of slice)for(const v of bars[n].notes){
      const d=Math.abs(x-fraction(bars[n],v.t))
      if(d<distance){distance=d;chosen=[n,v.t]}
     }
     return chosen
    }
    el.onclick=e=>{const pos=el.fingerAt(e.clientX);if(pos)onSeek(...pos)}
    const wrap=document.createElement('div')
    wrap.className='fpRow';wrap.style.width=el.style.width;el.style.width='100%'
    wrap.append(el)
    const fit=fingers?.rails(wrap,slice,fraction)
    if(fit)el.fitFingers=img=>fit(img,[left,top,w,h])
    if(wide&&innerHeight<530){
     const margins=[...wrap.querySelectorAll('.fpRail')].reduce((n,r)=>n+parseFloat(r.style.height),0)
     const max=(panel.clientHeight-margins-10)*w/(h*1.4142)
     if(margins)wrap.style.maxWidth=Math.max(panel.clientWidth*.66,max)+'px'
    }
    sheet.appendChild(wrap)
    if(observer)observer.observe(el);else assign(el)
   }
  }
  return {
   wide,width,
   move(ev,bad,force=false){
    const line=lines.get(ev.bar)
    if(!line)return
    const el=line.el
    cursor.classList.toggle('miss',bad>=0)
    cursor.style.left=100*line.fraction(bars[ev.bar],ev.t)+'%'
    const inset=el.fitFingers ? .065 : 0
    cursor.style.top=(line.top+inset)*100+'%';cursor.style.bottom=(line.bottom+inset)*100+'%'
    if(active!==el||force){
     assign(el);el.appendChild(cursor);active=el
     const area=panel.getBoundingClientRect(),r=el.parentElement.getBoundingClientRect()
     if(r.top<area.top||r.bottom>area.bottom||force)
      panel.scrollTop+=r.top-area.top-Math.max(0,Math.min(22,(area.height-r.height)/2))
    }
   },
   destroy(){
    closed=true;observer?.disconnect()
    for(const url of urls.values())URL.revokeObjectURL(url)
    urls.clear();files.clear()
   }
  }
 }
 return {icon,tempo,close:()=>dismiss(),paper,mapped,fingering:true}
})()
