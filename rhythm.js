// Untuned rhythm exercises. One unit is a quarter in simple time and a dotted quarter in 6/8.
const Rhythm=(()=>{
 const levels=['基础','进阶','提高','挑战']
 const meters=['2/4','3/4','4/4','6/8']
 const all={
  Q:['四分','q'],H:['二分','h'],E:['双八分','8 8'],R:['四分休止','qr'],
  O:['后半拍','8r 8'],D:['大附点','q. 8'],S:['切分','8 q 8'],
  A:['前八后十六','8 16 16'],B:['前十六后八','16 16 8'],J:['小附点','8. 16'],V:['四个十六分','16 16 16 16'],T:['三连音','8 8 8'],
  l:['附点四分','q.'],e:['三个八分','8 8 8'],u:['四分＋八分','q 8'],v:['八分＋四分','8 q'],
  o:['八分休止','8r 8 8'],j:['附点组合','8. 16 8'],s:['连续十六分','16 16 16 16 16 16'],
  k:['中间细分','8 16 16 8']
 }
 const simple=['QHE','QHERODS','QERODSABJV','ERODSABJVT']
 const compound=['leu','leuvo','euvojk','euvojks']
 const beats=m=>m==='6/8'?2:Number(m[0])
 const options=m=>m==='6/8'?compound:simple
 const codes=m=>[...new Set(options(m).join(''))]
 const preset=(level=1,meter='4/4',bars=2)=>({level,meter,bars,types:options(meter)[level]})
 const span=c=>'HDS'.includes(c)?2:1
 function valid(p){
  if(!p||!meters.includes(p.meter)||!Number.isInteger(p.level)||!levels[p.level]||
     ![2,3,4].includes(p.bars)||typeof p.types!=='string'||!p.types.length||new Set(p.types).size!==p.types.length)return false
  if(![...p.types].every(c=>codes(p.meter).includes(c)))return false
  // Every selected cell must fit in at least one non-silent bar.
  const canFill=(n,sounding)=>n===0?sounding:[...p.types].some(c=>span(c)<=n&&canFill(n-span(c),sounding||c!=='R'))
  return [...p.types].every(c=>canFill(beats(p.meter)-span(c),c!=='R'))
 }
 const meterOf=x=>meters.includes(x.meter)?x.meter:'4/4'
 const parts=x=>x.pattern.split('|')
 function notes(x){
  const meter=meterOf(x),out=[],num=beats(meter)
  let index=0
  parts(x).forEach((part,bar)=>{
   let at=0
   for(const code of part){
    const tokens=all[code][1].split(' '),trip=code==='T'
    const beam=code!=='S'&&tokens.length>1&&tokens.every(t=>!t.includes('r')&&!t.includes('q'))
    const start=at
    tokens.forEach((token,i)=>{
     const duration=token.replace(/[r.]/g,''),dot=token.includes('.'),rest=token.includes('r')
     const len=trip?1/3:({q:1,h:2,8:.5,16:.25}[duration])*(dot?1.5:1)/(meter==='6/8'?1.5:1)
     out.push({bar,at,t:bar*num+at,code,duration,dot,rest,len,trip,end:beam&&i===tokens.length-1?tokens.length:0,index:rest?-1:index++})
     at+=len
    })
    at=start+span(code)
   }
   if(at!==num)throw Error('Invalid rhythm bar')
  })
  return out
 }
 function candidates(p){
  const pool=[]
  function append(seq,n){
   if(!n){
    if(!/^R+$/.test(seq))pool.push(seq)
    return
   }
   for(const c of p.types)if(span(c)<=n)append(seq+c,n-span(c))
  }
  append('',beats(p.meter))
  return pool
 }
 // Within a fixed user palette, rotate the cells first, then weight the weakest ones.
 function plan(p,recent=[],reviews=[],count=5){
  if(!valid(p))throw Error('Invalid rhythm selection')
  const pool=candidates(p),poolSet=new Set(pool),weight={},uses={},seen=new Set(),out=[]
  for(const c of p.types){
   let total=0,miss=0
   for(const row of recent.slice(-20)){
    const item=row.cells?.[c]
    if(item&&!row.hint){total+=item[0];miss+=item[1]}
   }
   weight[c]=1+2*miss/(total+4)
   uses[c]=0
  }
  const countUse=part=>{seen.add(part);for(const c of part)uses[c]++}
  const due=reviews.find(x=>x.type==='pulse'&&meterOf(x)===p.meter&&parts(x).length===p.bars&&parts(x).every(bar=>poolSet.has(bar)))
  if(count&&due){out.push({...due,level:p.level});parts(due).forEach(countUse)}
  const preferred=[1,2,3,4][p.level]
  const bank=Object.fromEntries([...p.types].map(c=>[c,pool.filter(v=>v.includes(c))]))
  const past=new Set(recent.slice(-12).map(row=>row.skill))
  while(out.length<count){
   const bars=[]
   while(bars.length<p.bars){
    const value=c=>!uses[c]?20+weight[c]+Math.random():weight[c]*(.7+.6*Math.random())/uses[c]
    const focus=[...p.types].map(c=>[c,value(c)]).sort((a,b)=>b[1]-a[1])[0][0]
    const choices=bank[focus]
    let best=-Infinity,chosen
    const choose=part=>{
     const uniq=[...new Set(part)]
     let score=Math.random()*2-Number(seen.has(part))*4-Number(bars.includes(part))*4
     if(bars.length===p.bars-1&&past.has([...bars,part].join('|')))score-=4
     for(const c of uniq)score+=uses[c]?weight[c]/(1+uses[c]):6
     const difficulty=[...part].filter(c=>'ODSABJVTovsjk'.includes(c)).length
     score-=Math.abs(difficulty-Math.min(part.length,preferred-1))*.85
     score-=(part.length-uniq.length)*.5
     if(score>best){chosen=part;best=score}
    }
    if(choices.length<100)choices.forEach(choose)
    else for(let j=0;j<90;j++)choose(choices[Math.floor(Math.random()*choices.length)])
    countUse(chosen);bars.push(chosen)
   }
   out.push({type:'pulse',m:3,meter:p.meter,pattern:bars.join('|'),level:p.level})
  }
  return out
 }
 // Ordered matching prevents a stray tap from stealing a closer, later attack.
 function judge(x,taps,unit){
  const list=notes(x),targets=list.filter(n=>!n.rest),times=targets.map(n=>n.t*unit)
  const total=times.length,m=taps.length
  const near=times.map((t,i)=>Math.min(t-(times[i-1]??-Infinity),(times[i+1]??Infinity)-t))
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
  for(const t of extras)collect((list.find(n=>n.t+n.len>t)||list.at(-1)).code,true)
  const hits=marks.filter(v=>v==='ok').length,extra=extras.length
  return {hits,count:total,offsets,marks,extra,extras,cells,ok:hits===total&&!extra}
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
     if(n.trip)shapes.push(new V.Tuplet(group,{num_notes:3,notes_occupied:2,bracketed:false}))
    }
   }
   drawn.forEach(n=>n.draw())
   shapes.forEach(s=>s.setContext(pen).draw())
 }
 function preview(button){
  const code=button.dataset.code,V=window.Vex
  const parts=notes({meter:code===code.toLowerCase()?'6/8':'2/4',pattern:span(code)===2?code:code+code}).filter(n=>n.at<span(code))
  const wrap=document.createElement('span')
  wrap.setAttribute('aria-hidden','true')
  button.prepend(wrap)
  const renderer=new V.Renderer(wrap,V.Renderer.Backends.SVG)
  const step=parts.length<=3?39:25,w=42+(parts.length-1)*step
  renderer.resize(w,72)
  const svg=wrap.querySelector('svg')
  svg.removeAttribute('style')
  svg.setAttribute('viewBox','0 0 '+w+' 72')
  const pen=renderer.getContext(),stave=new V.Stave(0,-6,w).setContext(pen)
  notation(parts,stave,pen,(_,i)=>18+i*step)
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
   notation(list.filter(n=>n.bar===bar),stave,pen,n=>left+spanX*n.at/num,report,text)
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
 return {levels,meters,all,preset,valid,beats,codes,meterOf,parts,notes,plan,judge,score,cursor,preview}
})()
