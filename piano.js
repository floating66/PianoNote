// Salamander Grand Piano V3 (Yamaha C5), Alexander Holm, CC BY 3.0.
// https://github.com/sfzinstruments/SalamanderGrandPiano • https://creativecommons.org/licenses/by/3.0/
// Derived from kinwie's mapping. Selected, balanced, faded and encoded for PianoNote.
const Piano=(()=>{
 const decoded=new Map(),pending=new Map(),active=new Set()
 const banks=new Map(),loads=new Map()
 const counts={keys:30,touch:231,range:90}
 // Retuned offsets in cents from the SFZ, starting at A0, every minor third.
 const cents=[10,13,11,-3,-9,-9,-11,-7,-4,0,-6,-3,-3,-6,-3,0,-4,-8,-8,-5,-7,-8,-12,-13,-12,-17,-17,-27,-38,-38]
 let output,notice,lastTouch=0,roomIR,decodedBytes=0,upgrade,retryAfter=0

 // The bank is a fixed set of stored (uncompressed) MP3 entries, not user ZIPs.
 // Index the local headers once. Only copy the bytes for a note being decoded.
 function index(bytes,count){
  const view=new DataView(bytes),names=new TextDecoder(),entries=new Map()
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
  let i=0
  while(u32(i)===0x04034b50){
   if(u16(i+8)!==0||u16(i+6)&9)throw Error('Unexpected sample format')
   const size=u32(i+18),start=i+30+u16(i+26)+u16(i+28)
   const name=names.decode(new Uint8Array(bytes,i+30,u16(i+26)))
   if(!/^(?:3|5|7|8|9|11|13|15|s|r)-\d{3}\.mp3$/.test(name)||size<1000||start+size>bytes.byteLength)throw Error('Invalid piano bank')
   entries.set(name.slice(0,-4),{start,size})
   i=start+size
  }
  if(entries.size!==count||u32(i)!==0x02014b50)throw Error('Incomplete piano bank')
  return {bytes,entries}
 }
 async function load(url,count){
  let cache
  try{
   cache=await caches.open('pn-instruments')
   const hit=await cache.match(url)
   if(hit)return index(await hit.arrayBuffer(),count)
  }catch{} // Private browsing may disable persistent storage.
  const response=await fetch(url,{credentials:'same-origin'})
  if(!response.ok)throw Error('Piano bank unavailable')
  const bank=index(await response.arrayBuffer(),count)
  if(cache)await cache.put(url,new Response(bank.bytes)).catch(()=>{})
  return bank
 }
 function bank(name='keys'){
  if(!loads.has(name)){
   const url=new URL('./c5-'+name+'-v1.zip',document.baseURI).href
   loads.set(name,load(url,counts[name]).then(data=>{
    banks.set(name,data)
    return data
   }).catch(err=>{loads.delete(name);throw err}))
  }
  return loads.get(name)
 }
 function dynamics(){
  if(!upgrade&&Date.now()>retryAfter){
   upgrade=bank().then(()=>bank('touch')).then(()=>bank('range')).catch(()=>{
    retryAfter=Date.now()+30000;upgrade=null
   })
  }
  return upgrade
 }
 // Keep the basic keys usable offline even when an optional download fails.
 bank().then(async()=>{
  const cache=await caches.open('pn-instruments')
  if(!await cache.match(new URL('./c5-keys-v1.zip',document.baseURI).href))return
  for(const name of ['steinway-b-v1.zip','steinway-b-dynamics-v1.zip'])
   await cache.delete(new URL(name,document.baseURI).href)
 }).catch(()=>{})
 window.addEventListener('online',()=>{retryAfter=0;bank().catch(()=>{})})
 function unlock(){
  if(!ctx||ctx.state==='closed'){
   const Audio=window.AudioContext||window.webkitAudioContext
   ctx=new Audio({latencyHint:'interactive'})
   output=roomIR=null
  }
  if(ctx.state!=='running')ctx.resume().catch(()=>{})
  if(!output){
   const headroom=ctx.createGain(),limit=ctx.createWaveShaper()
   headroom.gain.value=.25
   limit.curve=Float32Array.from({length:4097},(_,i)=>{
    const x=(i-2048)/512
    return Math.abs(x)<=.6?x:Math.sign(x)*(.6+.19*Math.tanh((Math.abs(x)-.6)/.19))
   })
   headroom.connect(limit).connect(ctx.destination)
   output=headroom
  }
 }
 function idOf(layer,n){return layer+'-'+String(n).padStart(3,'0')}
 function key(n,soft,layer){
  const root=Math.round(n/3)*3
  let v=layer??(soft?5:8)
  if(!banks.has('touch'))v=8
  else if(!banks.has('range'))v=Math.max(5,Math.min(11,v))
  const rate=2**((n-root+cents[(root-21)/3]/100)/12)
  return {id:idOf(v,root),root,rate}
 }
 async function decode(id){
  const {bytes,entries}=[...banks.values()].find(b=>b.entries.has(id))||await bank()
  const {start,size}=entries.get(id)
  const buffer=await ctx.decodeAudioData(bytes.slice(start,start+size))
  // Align the audible attack relative to the local peak, independent of
  // encoder priming and the quieter amplitude of the treble.
  const l=buffer.getChannelData(0),r=buffer.getChannelData(1),sr=buffer.sampleRate
  const end=Math.min(l.length,Math.round(sr*.154))
  let peak=0,i=0
  for(let j=0;j<end;j++)peak=Math.max(peak,Math.abs(l[j]),Math.abs(r[j]))
  while(i<end&&Math.max(Math.abs(l[i]),Math.abs(r[i]))<peak*.047)i++
  const value={buffer,offset:Math.max(0,i/sr-.0025),bytes:buffer.length*buffer.numberOfChannels*4}
  decoded.set(id,value);decodedBytes+=value.bytes
  while(decodedBytes>44*1024*1024&&decoded.size>1){
   const oldest=decoded.keys().next().value
   decodedBytes-=decoded.get(oldest).bytes;decoded.delete(oldest)
  }
  return value
 }
 function sample(id){
  if(decoded.has(id)){
   const value=decoded.get(id)
   decoded.delete(id);decoded.set(id,value)
   return Promise.resolve(value)
  }
  if(!pending.has(id))pending.set(id,decode(id).finally(()=>pending.delete(id)))
  return pending.get(id)
 }
 async function prepare(notes){
  unlock()
  if(notes.some(([,soft,layer])=>soft||layer))dynamics()
  await Promise.all(notes.map(([n,soft,layer])=>sample(key(n,soft,layer).id)))
 }
 function failed(){
  if(notice||document.hidden)return
  notice=document.createElement('div')
  notice.setAttribute('role','status')
  notice.textContent='琴音加载失败，请联网重试'
  notice.style.cssText='position:fixed;z-index:99999;left:50%;top:20%;transform:translateX(-50%);padding:10px 16px;border-radius:16px;background:#242426;color:white;white-space:nowrap;font-size:14px;pointer-events:none'
  document.body.appendChild(notice)
  setTimeout(()=>{notice.remove();notice=null},2500)
 }
 function play(n,seconds,onEnd,soft=false,style){
  if(!Number.isInteger(n)||n<21||n>108)return
  try{unlock()}catch{failed();return}
  dynamics()
  const audio=ctx,{id,root,rate}=key(n,soft,style?.layer)
  const touch=seconds==null?performance.now():null
  if(touch!=null)lastTouch=touch
  let source,gate,envelope,shade,cancelled=false,ended=false
  const sources=new Set()
  function done(){
   if(ended)return
   ended=true;active.delete(stop)
   for(const node of sources)node.disconnect()
   sources.clear();gate?.disconnect();envelope?.disconnect();shade?.disconnect();onEnd?.()
  }
  function track(node){
   sources.add(node)
   node.onended=()=>{
    node.disconnect();sources.delete(node)
    if(!sources.size)done()
   }
  }
  function stop(){
   if(cancelled||ended)return
   cancelled=true
   if(!source||audio.state!=='running'){
    for(const node of sources)node.stop()
    done();return
   }
   const now=audio.currentTime
   gate.gain.setValueAtTime(1,now)
   gate.gain.linearRampToValueAtTime(0,now+.008)
   for(const node of sources)node.stop(now+.009)
  }
  // Only use recorded releases on exposed voices. Never wait for a secondary
  // sample on the attack path, or replay it after stop/seek.
  function tail(kind,pitch,ratio,at,gain,maxSeconds){
   sample(idOf(kind,pitch)).then(({buffer,offset})=>{
    if(ended||cancelled||audio!==ctx||document.hidden||audio.currentTime>at+.012)return
    const d=Math.min(maxSeconds,(buffer.duration-offset)/ratio)
    if(d<.045)return
    const src=audio.createBufferSource(),amp=audio.createGain()
    src.buffer=buffer;src.playbackRate.value=ratio
    amp.gain.setValueAtTime(0,at)
    amp.gain.linearRampToValueAtTime(gain,at+.008)
    amp.gain.exponentialRampToValueAtTime(.00001,at+d)
    src.connect(amp).connect(gate)
    track(src);src.start(at,offset);src.stop(at+d)
   }).catch(()=>{})
  }
  active.add(stop)
  sample(id).then(({buffer,offset})=>{
   // A slow first download must not replay a series of taps as one chord.
   const stale=touch!=null&&lastTouch-touch>65&&performance.now()-touch>100
   if(stale||cancelled||audio!==ctx||document.hidden){done();return}
   const t=Math.max(audio.currentTime,style?.when??0)
   const late=style?t-style.when:0
   if(style&&late>=seconds){done();return}
   const hold=seconds==null?Math.max(.64,1.36-(n-48)*.013):seconds-late
   const length=Math.min((buffer.duration-offset)/rate,Math.max(.04,hold))
   const release=style?Math.min(style.release,length*.78):Math.min(seconds==null?.19:.067,length*.32)
   source=audio.createBufferSource()
   source.buffer=buffer;source.playbackRate.value=rate
   envelope=audio.createGain();gate=audio.createGain()
   const level=style?.level??(soft?.55:.86)
   envelope.gain.setValueAtTime(0,t)
   envelope.gain.linearRampToValueAtTime(level,t+(style?.attack??.001))
   envelope.gain.setValueAtTime(level,t+length-release)
   if(style)envelope.gain.exponentialRampToValueAtTime(level*.16,t+length-release*.45)
   envelope.gain.exponentialRampToValueAtTime(.0001,t+length)
   if(style){
    shade=audio.createBiquadFilter()
    shade.type='highshelf';shade.frequency.value=3200;shade.gain.value=style.treble
    source.connect(shade).connect(envelope)
   }else source.connect(envelope)
   envelope.connect(gate).connect(style?.bus??output)
   track(source)
   source.start(t,offset);source.stop(t+length+.002)
   if(banks.has('touch')&&n<89&&length>.16&&(style?style.resonate:seconds==null)){
    const at=t+length-release
    const strength=level*Math.exp(-.65*(length-release))
    tail('s',root,rate,at,.23*strength,Math.min(.54,style?.tailLimit??.4))
    if(length>.32)tail('r',n,1,at,.054*strength,.20)
   }
  }).catch(()=>{done();if(!cancelled)failed()})
  return stop
 }
 // One short stereo room per performance. Disconnect the return on stop so
 // neither reflections nor scheduled attacks can leak into the next run.
 function room(){
  if(!roomIR){
   const sr=ctx.sampleRate
   roomIR=ctx.createBuffer(2,Math.floor(sr*.48),sr)
   let seed=43
   for(let c=0;c<2;c++){
    const x=roomIR.getChannelData(c)
    let smooth=0,power=0
    for(let i=Math.floor(sr*(.013+.002*c));i<x.length;i++){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0
     smooth=smooth*.72+(seed/2147483648-1)*.28
     x[i]=smooth*Math.exp(-i/(sr*.076))
     power+=x[i]*x[i]
    }
    const scale=.052/Math.sqrt(power)
    for(let i=0;i<x.length;i++)x[i]*=scale
   }
  }
  const bus=ctx.createGain(),reverb=ctx.createConvolver(),master=ctx.createGain()
  reverb.normalize=false;reverb.buffer=roomIR
  bus.connect(master)
  bus.connect(reverb).connect(master)
  master.connect(output)
  return {bus,close(){
   const audio=master.context
   const clear=()=>{master.disconnect();reverb.disconnect();bus.disconnect()}
   if(audio.state!=='running'){clear();return}
   master.gain.setValueAtTime(1,audio.currentTime)
   master.gain.linearRampToValueAtTime(0,audio.currentTime+.009)
   setTimeout(clear,40)
  }}
 }

 // Times are in quarter notes. The visual cursor and metronome always use the
 // original grid. Only this audio queue adds small, bounded offsets.
 function recital(events,duet,endBeat=Infinity,strict=false){
  const plan=pianoPhrasing(events,duet),voices=new Set()
  let space,cursor=0,prefetch=0,closed=false
  function warm(i,end){
   return prepare(plan.slice(i,end).flatMap(e=>e.notes.map(v=>[v.n,false,v.layer])))
  }
  async function ready(i){
   unlock()
   await bank()
   if(closed)return
   if(!banks.has('range'))await Promise.race([dynamics(),new Promise(resolve=>setTimeout(resolve,650))])
   if(closed)return
   await warm(i,i+3)
   if(closed)return
   space=room();seek(i);prefetch=i+3
  }
  function seek(i){cursor=i;prefetch=i}
  function pump(beat,bpm,now,seconds=null){
   if(!space||closed)return
   const unit=60/bpm
   const time=(a,b)=>seconds?seconds(a*480,b*480):(b-a)*unit
   while(cursor<plan.length&&time(beat,plan[cursor].beat)<=.085){
    const ev=plan[cursor++]
    for(const v of ev.notes){
     const noteUnit=seconds&&v.len?time(ev.beat,ev.beat+v.len)/v.len:unit
     const style=pianoArticulation(v,noteUnit)
     if(strict)style.delay=0
     const remaining=time(ev.beat,endBeat)-style.delay
     if(style.length>remaining){
      style.length=Math.max(.035,remaining)
      style.release=Math.min(style.length*.65,.18)
     }
     style.when=now+time(beat,ev.beat)+style.delay
     style.bus=space.bus
     const stop=play(v.n,style.length,()=>voices.delete(stop),false,style)
     if(stop)voices.add(stop)
    }
   }
   // Limit decoding ahead on phones with dense scores.
   let end=prefetch
   while(end<plan.length&&end<cursor+5&&(plan[end].beat-beat)*unit<.68)end++
   if(end>prefetch){warm(prefetch,end).catch(()=>{});prefetch=end}
  }
  function stop(){
   closed=true
   for(const fn of voices)fn()
   voices.clear()
   space?.close();space=null
  }
  return {ready,seek,pump,stop}
 }

 function silence(){for(const stop of active)stop()}
 window.addEventListener('pagehide',silence)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()})
 return {play,prepare,unlock,failed,recital}
})()

function pianoPart(){
 const keys=new Map()
 function play(n,seconds,until=Infinity,soft=false){
  keys.get(n)?.stop()
  const stop=Piano.play(n,seconds,()=>{
   if(keys.get(n)?.stop===stop)keys.delete(n)
  },soft)
  if(stop)keys.set(n,{stop,until})
 }
 function releaseThrough(position=Infinity){
  for(const [n,key] of keys)if(key.until<=position){key.stop();keys.delete(n)}
 }
 return {play,releaseThrough}
}
const audition=pianoPart()
function soundNote(n,seconds){audition.play(n,seconds)}

// Build expression on copies. Durations and ties in the source remain intact.
function pianoPhrasing(events,duet){
 const plan=events.map(e=>({...e,notes:e.notes.map(n=>({...n}))}))
 const byHand=[[],[]],keys=new Map(),damp=[]
 let lastBass,bar
 for(const e of plan){
  const left=e.notes.filter(v=>v.h===1)
  const bass=left.length?Math.min(...left.map(v=>v.n)):null
  // Lift at a new bar or a change of bass. Never carry a full low chord
  // into a new harmony, even if the melodic line continues across it.
  if(e.bar!==bar||bass!=null&&bass!==lastBass)damp.push(e.beat)
  if(bass!=null)lastBass=bass
  bar=e.bar
  for(const h of [0,1]){
   const notes=e.notes.filter(v=>v.h===h).sort((a,b)=>a.n-b.n)
   if(notes.length)byHand[h].push({...e,notes,lead:h?notes[0].n:notes.at(-1).n})
  }
  for(const v of e.notes){
   const prior=keys.get(v.n)
   if(prior)prior.restrike=e.beat-prior.beat
   v.beat=e.beat;keys.set(v.n,v)
  }
 }
 for(const line of byHand){
  let start=0
  while(start<line.length){
   let end=start+1
   while(end<line.length){
    const prev=line[end-1],next=line[end]
    const gap=next.beat-prev.beat-Math.max(...prev.notes.map(v=>v.len))
    if(gap>=.32||next.bar-line[start].bar>=2)break
    end++
   }
   let repeats=0
   // Find a local melodic high point. Shape the approach and release using
   // beat distance, so a flurry of short notes does not shift the whole arc.
   let apex=start
   for(let j=start+1;j<end;j++){
    if(line[j].lead>line[apex].lead||line[j].lead===line[apex].lead&&j<=start+(end-start)*.65)apex=j
   }
   const first=line[start].beat,last=line[end-1].beat
   const high=first+(last-first)*.32+(line[apex].beat-first)*.45
   for(let i=start;i<end;i++){
    const e=line[i],prev=line[i-1],next=line[i+1]
    const nextGap=next?next.beat-e.beat:Infinity
    const phase=e.beat<=high?(e.beat-first)/Math.max(.01,high-first):(last-e.beat)/Math.max(.01,last-high)
    const arc=end-start<3?.48:.5-.5*Math.cos(Math.PI*phase)
    repeats=i>start&&prev.lead===e.lead?repeats+1:0
    const weight=e.local===0?6:e.local%1===0?2:-3
    const contour=i===start?0:Math.max(-4,Math.min(4,e.lead-prev.lead))*.8
    const peak=i>start&&i+1<end&&e.lead>prev.lead&&e.lead>next.lead
    const breath=i+1===end&&end-start>2
    const stress=weight+contour+(peak?5:0)+(breath?-5:0)
    for(const [rank,v] of e.notes.entries()){
     const accomp=duet&&v.h===1,inner=v.n!==e.lead
     const pulse=[0,-6,1,-3,3,-4,0,-2][repeats%8]
     const leap=prev&&Math.abs(e.lead-prev.lead)>=7
     const dense=e.notes.length>=3||v.len<=.28
     const force=(accomp?44:62)+arc*(accomp?10:19)+stress+pulse
       +(leap&&peak?7:0)+(peak&&e.local===0?6:0)
       -(inner?10:0)-(v.grace?18:0)-(v.len<.4?6:0)
     v.velocity=Math.max(30,Math.min(116,force))
     // The adjacent takes are real dynamics, never pitch-shifted substitute keys.
     v.layer=force<40?3:force<49?5:force<57?7:force<65?8:force<76?9:force<93?11:force<102?13:15
     v.level=(.36+(v.velocity-30)*.0098)*(inner?.88:1)/Math.sqrt(1+(e.notes.length-1)*.19)
     v.attack=.0011+Math.max(0,74-force)*.000048
     v.treble=-Math.min(4,.35+Math.max(0,v.n-64)*.06+Math.max(0,70-force)*.027)
     v.delay=Math.min(.011,(accomp?0:.002)+rank*.0013+(breath?.004:0)+[0,.002,.001,.003][i%4])
     v.resonate=!v.grace&&!inner&&!dense&&v.len>=.45
     v.breath=breath&&!v.grace
     v.gap=nextGap-v.len
     v.link=!v.grace&&Math.abs(v.gap)<.04&&next?.lead!==v.n&&i+1<end
     v.dense=dense
     let a=0,b=damp.length
     while(a<b){const m=(a+b)>>1;if(damp[m]<e.beat+v.len-.001)a=m+1;else b=m}
     v.lift=(damp[a]??Infinity)-e.beat
    }
   }
   start=end
  }
 }
 return plan
}

function pianoArticulation(v,unit){
 const written=v.len*unit
 const delay=Math.min(v.delay,written*.12)
 const repeat=(v.restrike??Infinity)*unit
 const connected=v.link&&repeat>written+.01
 const space=Math.max(0,(v.lift-v.len)*unit)
 const pedal=v.grace||v.gap>.05||space<.001?0:
  Math.min(space,v.dense?.028:v.h?.052:.106,unit*.17)
 const hold=connected?Math.min(.028,written*.09):0
 const lift=v.breath&&!connected&&v.len<1.6?Math.min(.035,written*.08):0
 const release=v.grace?.026:v.n>=89?.28:v.dense?.062:connected?.114:v.h?.088:.126
 const bridge=Math.min(release*.41,repeat*.17)
 const length=Math.max(.035,Math.min(written+hold+pedal+release-delay-lift,repeat-delay+bridge))
 const tailLimit=Math.max(0,Math.min(.48,repeat-written,space+.12))
 return {...v,delay,length,tailLimit,resonate:v.resonate&&tailLimit>.08,release:Math.min(release+pedal*.48,length*.60)}
}
