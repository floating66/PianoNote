/* Shared controls for the library player and the built-in study reader. */
// Shared practice engraving. Coordinates are attached to musical onsets, never to scan crops.
const Engraving=(()=>{
 const letters='cdefgab',natural=[0,2,4,5,7,9,11]
 const signatures=['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#']
 const durations=[[2880,'w',1],[1920,'w'],[1440,'h',1],[960,'h'],[840,'q',2],[720,'q',1],[640,'h',0,3],[480,'q'],[420,'8',2],[360,'8',1],[320,'q',0,3],[240,'8'],[180,'16',1],[160,'8',0,3],[120,'16'],[90,'32',1],[80,'16',0,3],[60,'32'],[40,'32',0,3],[30,'64']]
 function pitch(n,flat,key,acc){
  const delta=c=>Number('fcgdaeb'.slice(0,Math.max(0,key)).includes(c))-Number('beadgcf'.slice(0,Math.max(0,-key)).includes(c))
  const opts=[n,n+(flat?1:-1),n+(flat?-1:1)].filter(a=>natural.includes(a%12))
  const name=a=>letters[natural.indexOf(a%12)]
  const a=opts.find(a=>a+delta(name(a))===n)??opts[0],c=name(a)
  const id=c+'/'+(Math.floor(a/12)-1),was=acc.get(id)??delta(c)
  acc.set(id,n-a)
  return [id,was===n-a?'':n>a?'#':n<a?'b':'n']
 }
 function staff(b,h,ottava){
  const byTime=new Map(),acc=new Map()
  for(const n of b.notes)if(n.h===h){
   if(!byTime.has(n.t))byTime.set(n.t,new Map())
   const chord=byTime.get(n.t)
   if(!chord.has(n.n)||chord.get(n.n).d<n.d)chord.set(n.n,n)
  }
  const list=[]
  let end=0
  function gap(to){
   while(to-end>=30){
    const d=durations.find(([d,,dots,trip])=>!trip&&!dots&&d<=to-end)[0]
    list.push({t:end,d,rest:true});end+=d
   }
  }
  if(!byTime.size)return [{t:0,d:1920,rest:true}]
  for(const [t,group] of [...byTime].sort((a,b)=>a[0]-b[0])){
   gap(t)
   // Simultaneous voices can release at different times. Never lengthen
   // the shorter voice to the longest note of the chord.
   const parts=new Map()
   for(const v of [...group.values()].sort((a,b)=>a.n-b.n)){
    if(!parts.has(v.d))parts.set(v.d,[])
    parts.get(v.d).push(v)
   }
   let priorPitch
   for(const [d,notes] of parts){
    const keys=notes.map(v=>pitch(v.n-(ottava?12:0),v.flat,b.key||0,acc))
    const stem=parts.size===1?0:priorPitch===undefined?-1:1
    const shift=stem===1&&notes[0].n-priorPitch<=2?11:0
    list.push({t,d,notes,keys,stem,shift})
    end=Math.max(end,t+d);priorPitch=notes.at(-1).n
   }
  }
  gap(b.len)
  return list
 }
 function model(b,j,ottava){
  const hands=[staff(b,0,ottava),staff(b,1,ottava)],slots=new Map()
  for(const a of hands)for(const e of a){
   const signs=e.keys?.filter(k=>k[1]).length||0
   slots.set(e.t,Math.max(slots.get(e.t)||0,signs*10))
  }
  const ts=[...slots.keys()].sort((a,b)=>a-b)
  let size=10
  const points=new Map()
  ts.forEach((t,i)=>{
   size+=slots.get(t);points.set(t,size)
   size+=Math.max(24,Math.min(86,(ts.length>=5?34:43)*Math.sqrt(((ts[i+1]??b.len)-t)/480)))
  })
  return {b,j,hands,size,points,ottava}
 }
 function paper(panel,bars,lo,hi,seek,fingers,hand,octaves=[]){
  const V=window.Vex,width=panel.clientWidth,wide=width>=620||width>=480&&innerHeight<530
  const desired=+localStorage.getItem('pn.line')||0
  const sheet=document.createElement('div'),cursor=document.createElement('em')
  sheet.className='pnManuscript';cursor.className='pnPlayhead';panel.replaceChildren(sheet)
  const lines=new Map(),rows=[]
  let active=null
  const target=Math.min(width,1160)*(wide?1.22:1.34)
  for(let j=lo;j<=hi;j++){
   const ottava=octaves.some(s=>j>=s.from&&j<=s.to&&s.semitones===12)
   const m=model(bars[j],j,ottava),last=rows.at(-1),prev=bars[j-1]
   if(!last||last.items[0].ottava!==ottava||last.items.length>=(desired||4)||!desired&&last.size+m.size>target*(m.b.key?1.25:1)||
      prev.key!==m.b.key||prev.unit!==m.b.unit||prev.beats!==m.b.beats||String(prev.clefs)!==String(m.b.clefs)){
    rows.push({size:94+Math.abs(m.b.key||0)*11,items:[]})
   }
   const row=rows.at(-1)
   row.size+=m.size;row.items.push(m)
  }
  const W=Math.max(target,...rows.filter(r=>r.size<target*1.20).map(r=>r.size))
  // A long PDF can contain hundreds of systems. Mount the current row
  // synchronously and draw nearby rows as they approach the viewport.
  const pending=new Map()
  sheet.style.overflowAnchor='none'
  const observer=rows.length>24&&window.IntersectionObserver?new IntersectionObserver(entries=>{
   if(!sheet.isConnected)return
   const top=panel.getBoundingClientRect().top
   const anchor=[...sheet.children].find(r=>r.getBoundingClientRect().bottom>top)
   const before=anchor?.getBoundingClientRect().top
   for(const item of entries)if(item.isIntersecting)pending.get(item.target)?.()
   if(anchor)panel.scrollTop+=anchor.getBoundingClientRect().top-before
  },{root:panel,rootMargin:'90% 0px'}):null
  for(const row of rows){
   const items=row.items,a=items[0].j,z=items.at(-1).j
   const wrap=document.createElement('div'),el=document.createElement('div')
   wrap.className='fpRow';wrap.style.width='100%'
   el.className='pnSystem ready';el.dataset.first=a;el.dataset.last=z
   el.setAttribute('aria-label','第 '+(a+1)+' 至 '+(z+1)+' 小节')
   sheet.append(wrap);wrap.append(el)
   const w=Math.max(W,row.size)
   for(const m of items)lines.set(m.j,{el})
   if(observer){
    const rails=fingers?[0,1].reduce((n,h)=>n+Math.max(...items.map(m=>fingers.depth(m.j,h))),0):0
    el.style.height=(Math.min(width,1160)*211/w+rails*10.5)+'px'
    pending.set(el,draw);observer.observe(el)
   }else draw()
   function draw(){
    observer?.unobserve(el);pending.delete(el);el.style.height=''
    const renderer=new V.Renderer(el,V.Renderer.Backends.SVG)
    renderer.resize(w,250)
    const ctx=renderer.getContext(),svg=el.querySelector('svg')
    svg.classList.add('pnStaff');svg.style.cssText='width:100%;height:auto;max-height:none;display:block'
    const start=22,head=row.size-items.reduce((s,m)=>s+m.size,0),scale=(w-32-head)/(row.size-head)
    const positions=new Map(),hits=[],prior=[new Map(),new Map()]
    let x=start
    for(const m of items){
     const {b,j,hands}=m,first=j===a
     const length=m.size*scale+(first?head:0)
     const staves=hands.map((_,h)=>{
      const sign=b.clefs?.[h]||(h?'F':'G')
      const clef=sign==='F'?'bass':sign==='C'?'alto':'treble'
      const stave=new V.Stave(x,8+115*h,length)
      if(first){
       stave.addClef(clef)
       if(b.key&&signatures[7+b.key])stave.addKeySignature(signatures[7+b.key])
       if(j===lo||bars[j-1].beats!==b.beats||bars[j-1].unit!==b.unit)stave.addTimeSignature(b.beats+'/'+b.unit)
      }
      if(j===hi)stave.setEndBarType(V.Barline.type.END)
      stave.setContext(ctx).draw()
      return {stave,clef}
     })
     const join=type=>new V.StaveConnector(staves[0].stave,staves[1].stave).setType(type).setContext(ctx).draw()
     if(first){join('brace');join('singleLeft');ctx.setFont('Arial',12,'normal');ctx.fillText(String(j+1),x,23)}
     if(first&&m.ottava){
      ctx.setFont('Arial',14,'italic')
      ctx.fillText('8va',x+48,21)
      ctx.fillText('8va',x+48,136)
     }
     join('singleRight')
     const left=Math.max(...staves.map(o=>o.stave.getNoteStartX()))+(hands.some(a=>a[0]?.notes?.length>1)?21:9)
     const span=x+length-left-5
     const map=new Map([...m.points].map(([t,v])=>[t,left+span*v/m.size]))
     positions.set(b,map)
     for(const [t,px] of map)if(b.notes.some(n=>n.t===t))hits.push({px,j,t})
     hands.forEach((staff,h)=>{
      const {stave,clef}=staves[h],links=[]
      const notes=staff.map(e=>{
       const [,d,dots=0,trip]=durations.find(v=>v[0]===e.d)||durations.reduce((a,v)=>Math.abs(e.d-v[0])<Math.abs(e.d-a[0])?v:a)
       const keys=e.rest?[clef==='bass'?'d/3':'b/4']:e.keys.map(k=>k[0])
       const note=new V.StaveNote({keys,clef,duration:d+(e.rest?'r':''),auto_stem:!e.stem,stem_direction:e.stem||1,dots})
       if(!e.rest)e.keys.forEach((k,i)=>{if(k[1])note.addModifier(new V.Accidental(k[1]),i)})
       for(let k=0;k<dots;k++)V.Dot.buildAndAttach([note],{all:true})
       note.setStave(stave).setContext(ctx)
       const tc=new V.TickContext().addTickable(note).preFormat().setX(0)
       tc.setX(map.get(e.t)+(e.shift||0)-note.getAbsoluteX()-note.getGlyphWidth()/2)
       if(hand!==2&&hand!==h)note.setStyle({fillStyle:'#aba89e',strokeStyle:'#aba89e'})
       return {note,e,trip}
      })
      const beams=[],tuples=[]
      let group=[]
      function beam(){
       if(group.length>1)beams.push(new V.Beam(group.map(g=>g.note),true))
       group=[]
      }
      const unit=b.unit===8&&b.beats%3===0&&b.beats>3?720:480
      for(let i=0;i<notes.length;i++){
       const g=notes[i],prev=notes[i-1]
       if(g.e.stem||g.e.rest||g.note.getTicks().value()>=4096||!prev||Math.floor(g.e.t/unit)!==Math.floor(prev.e.t/unit)||prev.e.t+prev.e.d!==g.e.t)beam()
       if(!g.e.stem&&!g.e.rest&&g.note.getTicks().value()<4096)group.push(g)
      }
      beam()
      for(let i=0;i+1<notes.length;i++){
       const current=notes[i],next=notes[i+1]
       if(!current.trip||!next.trip||current.e.t+current.e.d!==next.e.t)continue
       const small=Math.min(current.e.d,next.e.d)
       const count=current.e.d+next.e.d===3*small?2:3
       const group=notes.slice(i,i+count)
       if(group.length===count&&group.every((g,k)=>g.trip&&(count===2||
           g.e.d===small&&g.e.t===current.e.t+k*small))){
        tuples.push(new V.Tuplet(group.map(g=>g.note),{num_notes:3,notes_occupied:2,bracketed:true}))
        i+=count-1
       }
      }
      for(const {note,e} of notes){
       note.draw()
       e.notes?.forEach((n,k)=>{
        const last=prior[h].get(n.n)
        if(n.tie&&last)links.push(new V.StaveTie({first_note:last.note,last_note:note,first_indices:[last.k],last_indices:[k]}))
        if(n.tie&&!last&&j===a&&j>lo&&!n.t&&bars[j-1].notes.some(v=>v.n===n.n&&v.h===h&&v.t+v.d===bars[j-1].len))
         links.push(new V.StaveTie({last_note:note,last_indices:[k],first_indices:[k]}))
        if(j===z&&j<hi&&n.t+n.d===b.len&&bars[j+1].notes.some(v=>v.tie&&v.n===n.n&&v.h===h&&!v.t))
         links.push(new V.StaveTie({first_note:note,first_indices:[k],last_indices:[k]}))
        prior[h].set(n.n,{note,k})
       })
      }
      for(const shape of [...beams,...tuples,...links])shape.setContext(ctx).draw()
     })
     x+=length
    }
    for(const path of svg.querySelectorAll('.vf-stave path'))path.setAttribute('stroke-width','1.3')
    const bounds=svg.getBBox(),y=Math.min(14,bounds.y-5),height=Math.max(219,bounds.y+bounds.height+6)-y
    svg.setAttribute('height',height)
    svg.setAttribute('viewBox',[0,y,w,height].join(' '))
    const fraction=(b,t)=>positions.get(b).get(t)/w
    const indices=items.map(m=>m.j)
    fingers?.rails(wrap,indices,fraction)
    if(wide){
     const margins=[...wrap.querySelectorAll('.fpRail')].reduce((sum,r)=>sum+parseFloat(r.style.height),0)
     el.fitHeight=()=>{
      const max=(panel.clientHeight-margins-10)*w/height
      wrap.style.maxWidth=Math.max(width*.62,max)+'px'
     }
     el.fitHeight()
    }
    for(const j of indices)lines.set(j,{el,fraction})
    el.fingerAt=clientX=>{
     const r=el.getBoundingClientRect(),at=(clientX-r.left)*w/r.width
     const nearest=hits.reduce((a,b)=>!a||Math.abs(b.px-at)<Math.abs(a.px-at)?b:a,null)
     return nearest&&[nearest.j,nearest.t]
    }
    el.onclick=e=>{const pair=el.fingerAt(e.clientX);if(pair)seek(...pair)}
   }
  }
  return {width,wide,move(ev,bad,force){
   pending.get(lines.get(ev.bar).el)?.()
   const {el,fraction}=lines.get(ev.bar)
   cursor.classList.toggle('miss',bad>=0)
   cursor.style.cssText='top:4%;bottom:4%;left:'+100*fraction(bars[ev.bar],ev.t)+'%'
   if(el!==active||force){
    el.fitHeight?.()
    active=el;el.append(cursor)
    const r=el.parentElement.getBoundingClientRect(),p=panel.getBoundingClientRect()
    if(force||r.top<p.top||r.bottom>p.bottom)panel.scrollTop+=r.top-p.top-5
   }
  },destroy(){observer?.disconnect();pending.clear();sheet.remove()}}
 }
 return {paper}
})()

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
  num.onblur=()=>{if(num.value&&Number(num.value)!==control.get())change(Number(num.value));else sync()}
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
  sync();sw.focus({preventScroll:true});return sync
 }
 const mapped=b=>b.box?.length===4&&b.box.every(Number.isFinite)&&b.box[2]>b.box[0]&&b.box[3]>b.box[1]
 // The PDF image and the note anchors use the same normalized page coordinates.
 // Split only at engraved bar lines. The original ink never moves relative to the cursor.
 function paper(panel,bars,lo,hi,fetchPage,onSeek,fingers,printed=false){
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
   const top=printed&&!samePrev?0:Math.max(0,samePrev?(row.t+prev.bt)/2:row.t-.011)
   const bottom=printed&&!sameNext?1:Math.min(1,sameNext?(row.bt+next.t)/2:row.bt+.007)
   if(row.idx.at(-1)<lo||row.idx[0]>hi)continue
   const idx=row.idx.filter(j=>j>=lo&&j<=hi)
   const desired=[1,2,3,4].find(n=>n===+localStorage.getItem('pn.line'))||0
   const count=printed?idx.length:desired|| (wide?idx.length:idx.length>4?3:2)
   for(let j=0;j<idx.length;j+=count){
    const slice=idx.slice(j,j+count),a=slice[0],z=slice.at(-1)
    const left=printed?0:Math.max(0,bars[a].box[0]-(a===row.idx[0] ? .019:.001))
    const right=printed?1:Math.min(1,bars[z].box[2]+(z===row.idx.at(-1) ? .005:.001))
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
