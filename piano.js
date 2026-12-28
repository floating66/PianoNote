// Steinway B, NoSus Close, Versilian Community Sample Library, CC0.
// https://github.com/sgossner/VCSL  •  Stereo, 44.1 kHz. No remote sample service.
const Piano=(()=>{
 const url=new URL('./steinway-b-v1.zip',document.baseURI).href
 const dynamicsUrl=new URL('./steinway-b-dynamics-v1.zip',document.baseURI).href
 const decoded=new Map(),pending=new Map(),active=new Set()
 let pack,extra,extended,output,notice,lastTouch=0,roomIR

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
   if(!/^[234]-\d{3}\.mp3$/.test(name)||size<1000||start+size>bytes.byteLength)throw Error('Invalid piano bank')
   entries.set(name.slice(0,5),{start,size})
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
  if(cache)cache.put(url,new Response(bank.bytes)).catch(()=>{})
  return bank
 }
 function bank(){
  if(!pack)pack=load(url,58).catch(err=>{pack=null;throw err})
  return pack
 }
 // Keep the original instrument available for practice during an upgrade.
 function dynamics(){
  if(!extra)extra=bank().then(()=>load(dynamicsUrl,68)).then(data=>extended=data)
   .catch(()=>{extra=null})
  return extra
 }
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
 function key(n,soft,layer,alternate){
  const quiet=n>=22&&n<=86&&(layer?layer===2&&!extended:soft)
  const step=quiet?4:2
  let root=Math.max(quiet?24:22,Math.min(quiet?84:104,Math.round(n/step)*step))
  // This set has one take per dynamic. Vary repeated strikes with a nearby
  // recorded key, pitched back to the same note (at most two semitones).
  if(alternate&&!quiet&&n>=24&&n<=102)root+=n%2?-2:alternate*2
  const velocity=layer&&extended?layer:quiet?2:3
  return {id:velocity+'-'+String(root).padStart(3,'0'),rate:2**((n-root)/12)}
 }
 async function decode(id){
  const {bytes,entries}=extended?.entries.has(id)?extended:await bank()
  const {start,size}=entries.get(id)
  const buffer=await ctx.decodeAudioData(bytes.slice(start,start+size))
  // MP3 decoders on different devices retain different amounts of encoder delay.
  const l=buffer.getChannelData(0),r=buffer.getChannelData(1)
  let i=0
  while(i<buffer.sampleRate*.06&&Math.max(Math.abs(l[i]),Math.abs(r[i]))<.006)i++
  const value={buffer,offset:Math.max(0,i/buffer.sampleRate-.0007)}
  decoded.set(id,value)
  while(decoded.size>16)decoded.delete(decoded.keys().next().value)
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
  await Promise.all(notes.map(([n,soft,layer,alt])=>sample(key(n,soft,layer,alt).id)))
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
  const audio=ctx,{id,rate}=key(n,soft,style?.layer,style?.alternate)
  const touch=seconds==null?performance.now():null
  if(touch!=null)lastTouch=touch
  let source,gate,envelope,shade,cancelled=false,ended=false
  function done(){
   if(ended)return
   ended=true;active.delete(stop)
   source?.disconnect();gate?.disconnect();envelope?.disconnect();shade?.disconnect();onEnd?.()
  }
  function stop(){
   if(cancelled||ended)return
   cancelled=true
   if(!source||audio.state!=='running'){source?.stop();done();return}
   const now=audio.currentTime
   gate.gain.setValueAtTime(1,now)
   gate.gain.linearRampToValueAtTime(0,now+.008)
   source.stop(now+.009)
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
   source.onended=done
   source.start(t,offset);source.stop(t+length+.002)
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
   return prepare(plan.slice(i,end).flatMap(e=>e.notes.map(v=>[v.n,false,v.layer,v.alternate])))
  }
  async function ready(i){
   unlock()
   await bank()
   if(closed)return
   if(!extended)await Promise.race([dynamics(),new Promise(resolve=>setTimeout(resolve,1400))])
   if(closed)return
   await warm(i,i+3)
   if(closed)return
   space=room();seek(i)
  }
  function seek(i){cursor=i;prefetch=i+3}
  function pump(beat,bpm,now){
   if(!space||closed)return
   const unit=60/bpm
   while(cursor<plan.length&&(plan[cursor].beat-beat)*unit<=.085){
    const ev=plan[cursor++]
    for(const v of ev.notes){
     const style=pianoArticulation(v,unit)
     if(strict)style.delay=0
     const remaining=(endBeat-ev.beat)*unit-style.delay
     if(style.length>remaining){
      style.length=Math.max(.035,remaining)
      style.release=Math.min(style.length*.65,.18)
     }
     style.when=now+(ev.beat-beat)*unit+style.delay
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
 dynamics()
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
   for(let i=start;i<end;i++){
    const e=line[i],prev=line[i-1],next=line[i+1]
    const nextGap=next?next.beat-e.beat:Infinity
    const arc=Math.sin(Math.PI*(i-start+.5)/(end-start))
    repeats=i>start&&prev.lead===e.lead?repeats+1:0
    const weight=e.local===0?6:e.local%1===0?2:-3
    const contour=i===start?0:Math.max(-4,Math.min(4,e.lead-prev.lead))*.8
    const peak=i>start&&i+1<end&&e.lead>prev.lead&&e.lead>next.lead
    const breath=i+1===end&&end-start>2
    const stress=weight+contour+(peak?5:0)+(breath?-5:0)
    for(const [rank,v] of e.notes.entries()){
     const accomp=duet&&v.h===1,inner=v.n!==e.lead
     const pulse=[0,-5,1,-3,2,-4,0,-2][repeats%8]
     // A settling phrase, with the top note voiced above the chord.
     const force=(accomp?45:62)+arc*(accomp?7:12)+stress*.85+pulse
       -(inner?8:0)-(v.grace?16:0)-(v.len<.4?6:0)
     v.velocity=Math.max(31,Math.min(90,force))
     v.layer=force<67?2:force>=78?4:3
     v.alternate=inner?0:[0,1,0,-1][repeats%4]
     v.level=(.39+(v.velocity-31)*.0105)/Math.sqrt(1+(e.notes.length-1)*.22)
     v.attack=.0016+Math.max(0,76-force)*.000065
     v.treble=-Math.min(5.4,.7+Math.max(0,v.n-62)*.082+Math.max(0,74-force)*.05)
     v.delay=Math.min(.013,(accomp?0:.003)+rank*.0016+(breath?.005:0)+[0,.003,.001,.004][i%4])
     v.gap=nextGap-v.len
     v.link=!v.grace&&Math.abs(v.gap)<.04&&next?.lead!==v.n&&i+1<end
     v.dense=e.notes.length>=3||v.len<=.28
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
 const pedal=v.grace||v.gap>.05||v.lift<=v.len+.001?0:
  Math.min((v.lift-v.len)*unit,v.dense?.045:v.h?.080:.115,unit*.20)
 const hold=connected?.018:0
 const release=v.grace?.025:v.dense?.074:connected?.115:.092
 // Let the damped tail bridge a repeated key without stacking full attacks.
 const bridge=Math.min(release*.50,repeat*.21)
 const length=Math.max(.035,Math.min(written+hold+pedal+release-delay,repeat-delay+bridge))
 return {...v,delay,length,release:Math.min(release+pedal*.48,length*.60)}
}
