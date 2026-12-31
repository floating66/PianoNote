// Untuned rhythm exercises. One beat is a quarter in simple time and a dotted quarter in 6/8.
const Rhythm=(()=>{
 const levels=['基础','进阶','提高','挑战']
 const meters=['2/4','3/4','4/4','6/8']
 // Codes also identify saved questions and weak spots. Keep their original durations.
 const all={
  Q:['四分','q'],H:['二分','h'],E:['双八分','8 8'],
  A:['前八后十六','8 16 16'],B:['前十六后八','16 16 8'],V:['四个十六分','16 16 16 16'],
  J:['小前附点','8. 16'],F:['小后附点','16 8.'],D:['大前附点','q. 8'],P:['大后附点','8 q.'],
  X:['小切分','16 8 16'],S:['大切分','8 q 8'],G:['切分前细分','16 16 q 8'],Y:['切分后细分','8 q 16 16'],
  R:['四分休止','qr'],O:['后半拍','8r 8'],U:['前半拍','8 8r'],
  K:['前休后十六','8r 16 16'],L:['前十六后休','16 16 8r'],C:['弱起十六分','16r 16 8'],
  T:['三连音','8 8 8'],N:['三连长短','q 8'],W:['三连短长','8 q'],
  l:['附点四分','q.'],e:['三个八分','8 8 8'],u:['四分＋八分','q 8'],v:['八分＋四分','8 q'],
  a:['前部细分','16 16 8 8'],k:['中间细分','8 16 16 8'],b:['后部细分','8 8 16 16'],s:['六个十六分','16 16 16 16 16 16'],
  j:['前附点','8. 16 8'],f:['后附点','16 8. 8'],d:['两个附点','8. 8.'],x:['小切分组合','16 8 16 8'],
  o:['前休止','8r 8 8'],r:['中间休止','8 8r 8'],w:['后休止','8 8 8r']
 }
 const simple=['QHE','QHERODPS','QEROUDPSABJFXV','EOUKLCDPJFXSGYABVTNW']
 const compound=['leu','leuvo','euvojfkaxb','euvorwjfkabsdx']
 const groups=m=>m==='6/8'?
  [['基本节奏','leuv'],['拍内细分','akbs'],['附点与切分','jfdx'],['休止','orw']]:
  [['基本与细分','QHEABV'],['附点','JFDP'],['切分','XSGY'],['休止','ROUKLC'],['三连音','TNW']]
 const beats=m=>m==='6/8'?2:Number(m[0])
 const codes=m=>[...groups(m).map(g=>g[1]).join('')]
 const preset=(level=1,meter='4/4',bars=2)=>({level,meter,bars,types:(meter==='6/8'?compound:simple)[level],ties:['','','beat','both'][level]})
 const span=c=>'HDPSGY'.includes(c)?2:1
 const meterOf=x=>meters.includes(x.meter)?x.meter:'4/4'
 const parts=x=>x.pattern.split('|')
 const skill=x=>x.pattern+(x.ties?.length?'~'+x.ties.join('.'):'')
 const wants=(p,k)=>p.ties==='both'||p.ties===k
 const pick=a=>a[Math.floor(Math.random()*a.length)]
 const starts=c=>!all[c][1].split(' ')[0].endsWith('r')
 const ends=c=>!all[c][1].endsWith('r')

 // Enumerate only the shapes (length and rest boundaries), never the full cartesian
 // product of selected symbols. A beat tie needs a sounding pair on a beat boundary.
 function layouts(p){
  const buckets=new Map(),rows=[]
  for(const c of p.types){
   const key=span(c)*4+2*starts(c)+Number(ends(c))
   if(!buckets.has(key))buckets.set(key,[])
   buckets.get(key).push(c)
  }
  function append(slots,n){
   if(n){
    for(const options of buckets.values())if(span(options[0])<=n)append([...slots,options],n-span(options[0]))
    return
   }
   const codes=slots.map(o=>o[0])
   if(codes.every(c=>c==='R'))return
   const beat=codes.some((c,i)=>i>0&&starts(c)&&ends(codes[i-1]))
   rows.push({slots,beat,first:starts(codes[0]),last:ends(codes.at(-1))})
  }
  append([],beats(p.meter))
  return rows
 }
 function issue(p){
  if(!p||!meters.includes(p.meter)||!Number.isInteger(p.level)||!levels[p.level]||
     ![2,3,4].includes(p.bars)||typeof p.types!=='string'||!['','beat','bar','both'].includes(p.ties??''))return '请选择拍号和难度。'
  if(!p.types)return '请至少选择一种节奏。'
  const allowed=codes(p.meter)
  if(new Set(p.types).size!==p.types.length||![...p.types].every(c=>allowed.includes(c)))return '请重新选择节奏型。'
  const rows=layouts(p)
  if([...p.types].some(c=>!rows.some(r=>r.slots.some(s=>s.includes(c)))))return '无法填满小节，请补选四分或双八分。'
  if(wants(p,'beat')&&!rows.some(r=>r.beat))return '跨拍延音需要相邻两拍都有音，请补选连续八分音符或关闭跨拍。'
  if(wants(p,'bar')&&(!rows.some(r=>r.first)||!rows.some(r=>r.last)||
    (p.bars===2&&wants(p,'beat')&&!rows.some(r=>r.beat&&(r.first||r.last)))))return '小节交界处需要有音，请补选连续八分音符或关闭跨小节。'
  return ''
 }
 const valid=p=>!issue(p)
 function notes(x){
  const meter=meterOf(x),out=[],num=beats(meter),ties=new Set(x.ties)
  let index=0
  parts(x).forEach((part,bar)=>{
   let at=0
   for(const code of part){
    const tokens=all[code][1].split(' '),trip='TNW'.includes(code)
    const start=at
    let run=0
    tokens.forEach((token,i)=>{
     const duration=token.replace(/[r.]/g,''),dot=token.includes('.'),rest=token.includes('r')
     const len=({q:1,h:2,8:.5,16:.25}[duration])*(dot?1.5:1)*(trip?2/3:meter==='6/8'?2/3:1)
     const beamable=t=>/^(8|16)\.?$/.test(t)
     run=beamable(token)?run+1:0
     const end=run>1&&!beamable(tokens[i+1])?run:0
     const prev=out.at(-1),tied=!!(ties.has(out.length)&&prev&&!prev.rest&&!rest)
     if(tied)prev.tieOut=true
     out.push({bar,at,t:bar*num+at,code,duration,dot,rest,len,end,tied,
      tuplet:trip&&i===tokens.length-1?tokens.length:0,index:rest||tied?-1:index++})
     at+=len
    })
    if(Math.abs(at-start-span(code))>1e-6)throw Error('Invalid rhythm cell')
    at=start+span(code)
   }
   if(at!==num)throw Error('Invalid rhythm bar')
  })
  return out
 }
 function attacks(x){
  const out=[]
  for(const n of notes(x)){
   if(n.tied)out.at(-1).hold+=n.len
   else if(!n.rest)out.push({...n,hold:n.len})
  }
  return out
 }
 function matches(x,p){
  if(x.type!=='pulse'||meterOf(x)!==p.meter||parts(x).length!==p.bars)return false
  if(!parts(x).every(bar=>[...bar].every(c=>p.types.includes(c))&&[...bar].reduce((n,c)=>n+span(c),0)===beats(p.meter)))return false
  const list=notes(x)
  return wants(p,'beat')===list.some(n=>n.tied&&n.at>0)&&wants(p,'bar')===list.some(n=>n.tied&&!n.at)
 }
 function link(x,beatBar,across){
  const list=notes(x),indices=[]
  for(let i=1;i<list.length;i++){
   const n=list[i]
   if(!n.rest&&!list[i-1].rest&&Number.isInteger(n.at))indices.push(i)
  }
  const ties=[]
  if(across>=0)ties.push(indices.find(i=>list[i].bar===across&&list[i].at===0))
  if(beatBar>=0){
   const choices=indices.filter(i=>list[i].bar===beatBar&&list[i].at>0)
   const separate=choices.filter(i=>!ties.some(j=>Math.abs(i-j)===1))
   ties.push(pick(separate.length?separate:choices))
  }
  if(ties.length)x.ties=ties.sort((a,b)=>a-b)
 }
 // Rotate the selected cells before weighting weak ones. Constrain just the bars
 // that carry a tie, so rests and long cells can still appear elsewhere.
 function plan(p,recent=[],reviews=[],count=5){
  if(!valid(p))throw Error('Invalid rhythm selection')
  const rows=layouts(p),weight={},uses={},seen=new Set(),out=[]
  for(const c of p.types){
   let total=0,miss=0,prior=0
   for(const row of recent.slice(-20)){
    const item=row.cells?.[c]
    if(item){prior++;if(!row.hint){total+=item[0];miss+=item[1]}}
   }
   weight[c]=1+2*miss/(total+4)+.4/(prior+1)
   uses[c]=0
  }
  const countUse=part=>{seen.add(part);for(const c of part)uses[c]++}
  const due=reviews.find(x=>matches(x,p))
  if(count&&due){out.push({...due,level:p.level});parts(due).forEach(countUse)}
  const past=new Set(recent.slice(-12).map(row=>row.skill))
  const positions=Array.from({length:p.bars},(_,i)=>i)
  while(out.length<count){
   const bars=[]
   const across=wants(p,'bar')?pick(positions.slice(1)):-1
   const choices=positions.map(i=>rows.filter(r=>(i!==across||r.first)&&(i+1!==across||r.last)))
   const beatBar=wants(p,'beat')?pick(positions.filter(i=>choices[i].some(r=>r.beat))):-1
   if(beatBar>=0)choices[beatBar]=choices[beatBar].filter(r=>r.beat)
   for(const options of choices){
    const value=c=>!uses[c]?20+weight[c]+Math.random():weight[c]*(.7+.6*Math.random())/uses[c]
    const available=new Set(options.flatMap(r=>r.slots.flat()))
    const focus=[...available].map(c=>[c,value(c)]).sort((a,b)=>b[1]-a[1])[0][0]
    const possible=options.filter(r=>r.slots.some(s=>s.includes(focus)))
    let best=-Infinity,chosen
    for(let trial=0;trial<52;trial++){
     const {slots}=pick(possible)
     const part=slots.map(s=>pick(s))
     part[pick(slots.map((s,i)=>s.includes(focus)?i:-1).filter(i=>i>=0))]=focus
     const name=part.join(''),uniq=[...new Set(part)]
     let score=Math.random()*2-Number(seen.has(name))*4-Number(bars.includes(name))*4
     if(bars.length===p.bars-1&&past.has([...bars,name].join('|')))score-=4
     for(const c of uniq)score+=uses[c]?weight[c]/(1+uses[c]):6*span(c)
     const difficulty=part.filter(c=>!'QHERleu'.includes(c)).length
     score-=Math.abs(difficulty-Math.min(part.length,p.level))*.85
     const rests=part.filter(c=>all[c][1].includes('r')).length
     score-=Math.max(0,rests-1)*1.5+(part.includes('R')&&uses.R ? .9 : 0)
     score-=(part.length-uniq.length)*.5
     if(score>best){chosen=name;best=score}
    }
    countUse(chosen);bars.push(chosen)
   }
   const x={type:'pulse',m:3,meter:p.meter,pattern:bars.join('|'),level:p.level}
   link(x,beatBar,across)
   out.push(x)
  }
  return out
 }
 // Ordered matching prevents a stray tap from stealing a closer, later attack.
 function judge(x,taps,unit){
  const list=notes(x),targets=list.filter(n=>n.index>=0),times=targets.map(n=>n.t*unit)
  const total=times.length,m=taps.length
  // A tap on a continuation must not get reassigned to a missed neighbouring note.
  const holds=list.filter(n=>n.tied)
  const near=times.map((t,i)=>Math.min(t-(times[i-1]??-Infinity),(times[i+1]??Infinity)-t,...holds.map(n=>Math.abs(n.t*unit-t))))
  const margin=near.map(gap=>Math.min(.12,unit*.14,Math.max(.038,.3*gap)))
  const costs=Array.from({length:total+1},()=>new Float64Array(m+1))
  const ops=costs.map(()=>new Uint8Array(m+1))
  for(let i=0;i<=total;i++)costs[i][0]=i
  for(let j=0;j<=m;j++)costs[0][j]=j
  for(let i=1;i<=total;i++)for(let j=1;j<=m;j++){
   const d=Math.abs(times[i-1]-taps[j-1]),skip=costs[i-1][j]+1,add=costs[i][j-1]+1
   const limit=Math.min(.3,unit*.46,near[i-1]*.75)
   const match=d>limit?Infinity:costs[i-1][j-1]+d/limit
   const best=costs[i][j]=Math.min(skip,add,match)
   ops[i][j]=match===best?1:add===best?2:0
  }
  const offsets=Array(total).fill(null),extras=[]
  let i=total,j=m
  while(i||j){
   if(!i||ops[i][j]===2)extras.push(taps[--j]/unit)
   else if(ops[i][j]===1){i--;j--;offsets[i]=Math.round((taps[j]-times[i])*1000)}
   else i--
  }
  const marks=offsets.map((v,i)=>v===null?'miss':Math.abs(v)<=Math.round(1000*margin[i])?'ok':v<0?'early':'late')
  const cells={}
  function collect(c,bad){
   const acc=cells[c]??=[0,0]
   acc[0]++;acc[1]+=Number(bad)
  }
  targets.forEach((n,k)=>collect(n.code,marks[k]!=='ok'))
  let restrikes=0
  extras.forEach((t,i)=>{
   const tied=holds.find(n=>Math.abs((n.t-t)*unit)<Math.min(.12,unit*.14,...times.map(v=>Math.abs(v-n.t*unit)*.5)))
   // Keep the marker on the correct staff even for a slightly early re-attack.
   if(tied){restrikes++;extras[i]=tied.t}
   collect((tied||list.find(n=>n.t+n.len>t)||list.at(-1)).code,true)
  })
  const hits=marks.filter(v=>v==='ok').length,extra=extras.length
  return {hits,count:total,offsets,marks,extra,extras,restrikes,cells,ok:hits===total&&!extra}
 }
 const colors={ok:'#078554',early:'#bd5800',late:'#086ddc',miss:'#cc263b'}
 const labels={ok:'准',early:'早',late:'晚',miss:'漏'}
 const width=392,left=84,spanX=294
 function notation(list,stave,pen,position,report,text){
   const V=window.Vex
   const drawn=[],shapes=[]
   for(const n of list){
    const note=new V.StaveNote({keys:['b/4'],clef:'treble',duration:n.duration+(n.rest?'r':''),auto_stem:false,stem_direction:1})
    if(n.dot)V.Dot.buildAndAttach([note],{all:true})
    note.setStave(stave).setContext(pen)
    const tick=new V.TickContext().addTickable(note).preFormat().setX(0)
    const px=position(n,drawn.length)
    tick.setX(px-note.getAbsoluteX()-note.getGlyphWidth()/2)
    const mark=report?.marks?.[n.index]
    if(mark){
     const color=colors[mark]
     note.setStyle({fillStyle:color,strokeStyle:color})
     text(px,95,mark==='ok'?'•':labels[mark],color,mark==='ok'?20:15)
    }
    drawn.push(note)
    if(n.end){
     const group=drawn.slice(-n.end)
     shapes.push(new V.Beam(group,false))
    }
    if(n.tuplet)shapes.push(new V.Tuplet(drawn.slice(-n.tuplet),{num_notes:3,notes_occupied:2,bracketed:!n.end}))
   }
   drawn.forEach(n=>n.draw())
   shapes.forEach(s=>s.setContext(pen).draw())
 }
 // The staves have separate SVG viewports. Split a bar-line tie at the two edges.
 function tie(svg,x1,x2,side='beat'){
  const path=document.createElementNS(svg.namespaceURI,'path'),mid=(x1+x2)/2
  const h=Math.min(14,(x2-x1)*.33)
  const a=side==='in'?66:60,b=side==='out'?66:60,depth=side==='beat'?60+h:70
  path.setAttribute('d','M'+x1+' '+a+' Q'+mid+' '+depth+' '+x2+' '+b+' Q'+mid+' '+(depth+4.5)+' '+x1+' '+a+'Z')
  path.setAttribute('fill','#145999')
  path.setAttribute('data-link',side)
  svg.append(path)
 }
 function preview(button){
  const {code,tie:mode}=button.dataset,V=window.Vex
  const parts=mode?notes({meter:'2/4',pattern:'EE'}):notes({meter:code===code.toLowerCase()?'6/8':'2/4',pattern:span(code)===2?code:code+code}).filter(n=>n.at<span(code))
  const wrap=document.createElement('span')
  wrap.setAttribute('aria-hidden','true')
  button.prepend(wrap)
  const renderer=new V.Renderer(wrap,V.Renderer.Backends.SVG)
  const step=mode?36:parts.length<=3?39:25,w=42+(parts.length-1)*step
  renderer.resize(w,78)
  const svg=wrap.querySelector('svg')
  svg.removeAttribute('style')
  svg.setAttribute('viewBox','0 -4 '+w+' 78')
  const pen=renderer.getContext(),stave=new V.Stave(0,-6,w).setContext(pen)
  notation(parts,stave,pen,(_,i)=>18+i*step)
  if(mode){
   if(mode==='bar')pen.setFillStyle('#191921').fillRect(72,12,2.5,49)
   tie(svg,55,89)
  }
 }
 function score(host,x,report){
  const V=window.Vex,num=beats(meterOf(x)),list=notes(x),bars=parts(x)
  for(let bar=0;bar<bars.length;bar++){
   const wrap=document.createElement('span')
   wrap.className='beatBar'
   host.append(wrap)
   const renderer=new V.Renderer(wrap,V.Renderer.Backends.SVG)
   const h=report?103:83
   renderer.resize(width,h)
   const pen=renderer.getContext(),svg=wrap.querySelector('svg')
   svg.setAttribute('viewBox','0 0 '+width+' '+h)
   svg.removeAttribute('style')
   svg.setAttribute('aria-label','第 '+(bar+1)+' 小节')
   const stave=new V.Stave(12,-6,width-18)
   stave.addClef('percussion')
   if(!bar)stave.addTimeSignature(meterOf(x))
   stave.setContext(pen).draw()
   function text(px,y,str,color='#647084',size=14){
    const label=document.createElementNS(svg.namespaceURI,'text')
    label.textContent=str
    label.setAttribute('text-anchor','middle')
    label.setAttribute('x',px);label.setAttribute('y',y)
    label.setAttribute('fill',color)
    label.setAttribute('font-family','system-ui,sans-serif')
    label.setAttribute('font-weight','600')
    label.setAttribute('font-size',size)
    svg.append(label)
   }
   text(14,22,bar+1)
   const row=list.filter(n=>n.bar===bar),px=n=>left+spanX*n.at/num
   notation(row,stave,pen,px,report,text)
   row.forEach((n,i)=>{
    if(n.tied){
     if(i)tie(svg,px(row[i-1])+1,px(n)-1)
     else tie(svg,42,px(n)-1,'in')
    }
    if(n.tieOut&&i===row.length-1)tie(svg,px(n)+1,width-8,'out')
   })
   for(const t of report?.extras||[]){
    const at=Math.max(0,Math.min(bars.length*num-.001,t))
    if(Math.floor(at/num)===bar)text(left+spanX*(at/num-bar),14,'+',colors.miss,18)
   }
   const cursor=document.createElementNS(svg.namespaceURI,'rect')
   cursor.setAttribute('x','0');cursor.setAttribute('y','9');cursor.setAttribute('width','3')
   cursor.setAttribute('height','70');cursor.setAttribute('rx','1.5');cursor.setAttribute('fill','#087aff')
   cursor.setAttribute('class','pulseCursor');cursor.style.display='none'
   svg.append(cursor)
  }
 }
 function cursor(el,x,t){
  const num=beats(meterOf(x)),bar=Math.floor(t/num)
  el.querySelectorAll('.pulseCursor').forEach((line,i)=>{
   line.style.display=i===bar?'':'none'
   if(i===bar)line.setAttribute('x',left+spanX*(t/num-bar)-1.5)
  })
 }
 return {levels,meters,all,preset,valid,issue,groups,wants,skill,beats,codes,meterOf,parts,notes,attacks,plan,judge,score,cursor,preview}
})()
