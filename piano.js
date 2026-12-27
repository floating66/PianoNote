// Steinway B, NoSus Close, Versilian Community Sample Library, CC0.
// https://github.com/sgossner/VCSL  •  Stereo, 44.1 kHz. No remote sample service.
const Piano=(()=>{
 const url=new URL('./steinway-b-v1.zip',document.baseURI).href
 const decoded=new Map(),pending=new Map(),active=new Set()
 let pack,output,notice,lastTouch=0

 // The bank is a fixed set of stored (uncompressed) MP3 entries, not user ZIPs.
 // Index the local headers once. Only copy the bytes for a note being decoded.
 function index(bytes){
  const view=new DataView(bytes),names=new TextDecoder(),entries=new Map()
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
  let i=0
  while(u32(i)===0x04034b50){
   if(u16(i+8)!==0||u16(i+6)&9)throw Error('Unexpected sample format')
   const size=u32(i+18),start=i+30+u16(i+26)+u16(i+28)
   const name=names.decode(new Uint8Array(bytes,i+30,u16(i+26)))
   if(!/^[23]-\d{3}\.mp3$/.test(name)||size<1000||start+size>bytes.byteLength)throw Error('Invalid piano bank')
   entries.set(name.slice(0,5),{start,size})
   i=start+size
  }
  if(entries.size!==58||u32(i)!==0x02014b50)throw Error('Incomplete piano bank')
  return {bytes,entries}
 }
 async function load(){
  let cache
  try{
   cache=await caches.open('pn-instruments')
   const hit=await cache.match(url)
   if(hit)return index(await hit.arrayBuffer())
  }catch{} // Private browsing may disable persistent storage.
  const response=await fetch(url,{credentials:'same-origin'})
  if(!response.ok)throw Error('Piano bank unavailable')
  const bank=index(await response.arrayBuffer())
  if(cache)cache.put(url,new Response(bank.bytes)).catch(()=>{})
  return bank
 }
 function bank(){
  if(!pack)pack=load().catch(err=>{pack=null;throw err})
  return pack
 }
 function unlock(){
  if(!ctx||ctx.state==='closed'){
   const Audio=window.AudioContext||window.webkitAudioContext
   ctx=new Audio({latencyHint:'interactive'})
   output=null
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
 function key(n,soft){
  const quiet=soft&&n>=22&&n<=86,step=quiet?4:2
  const root=Math.max(quiet?24:22,Math.min(quiet?84:104,Math.round(n/step)*step))
  return {id:(quiet?'2-':'3-')+String(root).padStart(3,'0'),rate:2**((n-root)/12)}
 }
 async function decode(id){
  const {bytes,entries}=await bank()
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
  await Promise.all(notes.map(([n,soft])=>sample(key(n,soft).id)))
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
 function play(n,seconds,onEnd,soft=false){
  if(!Number.isInteger(n)||n<21||n>108)return
  try{unlock()}catch{failed();return}
  const audio=ctx,{id,rate}=key(n,soft)
  const touch=seconds==null?performance.now():null
  if(touch!=null)lastTouch=touch
  let source,gate,envelope,cancelled=false,ended=false
  function done(){
   if(ended)return
   ended=true;active.delete(stop)
   source?.disconnect();gate?.disconnect();envelope?.disconnect();onEnd?.()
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
   const t=audio.currentTime
   const hold=seconds??Math.max(.64,1.36-(n-48)*.013)
   const length=Math.min((buffer.duration-offset)/rate,Math.max(.04,hold))
   const release=Math.min(seconds==null?.19:.067,length*.32)
   source=audio.createBufferSource()
   source.buffer=buffer;source.playbackRate.value=rate
   envelope=audio.createGain();gate=audio.createGain()
   const level=soft?.55:.86
   envelope.gain.setValueAtTime(0,t)
   envelope.gain.linearRampToValueAtTime(level,t+.001)
   envelope.gain.setValueAtTime(level,t+length-release)
   envelope.gain.exponentialRampToValueAtTime(.0001,t+length)
   source.connect(envelope).connect(gate).connect(output)
   source.onended=done
   source.start(t,offset);source.stop(t+length+.002)
  }).catch(()=>{done();if(!cancelled)failed()})
  return stop
 }
 function silence(){for(const stop of active)stop()}
 window.addEventListener('pagehide',silence)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()})
 bank().catch(()=>{})
 return {play,prepare,unlock,failed}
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
