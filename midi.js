// One explicit Web MIDI input. No output ports, raw MIDI logs or SysEx.
const PianoMidi=(()=>{
 const sheet=document.createElement('dialog')
 sheet.id='midiSheet'
 sheet.setAttribute('aria-labelledby','midiTitle')
 sheet.innerHTML='<form method="dialog"><b id="midiTitle">连接钢琴</b><button autofocus>完成</button></form>'+
  '<h3>输入设备</h3><div class="midiGroup"><span id="midiStatus" role="status"></span>'+
  '<select id="midiPorts" aria-label="选择 MIDI 输入"></select>'+
  '<button id="midiScan">'+usbGlyph+'检测 USB 设备</button><button id="midiOff">断开连接</button></div>'+
  '<h3>试弹</h3><div class="midiGroup"><span>当前琴键<b id="midiTest">—</b></span></div>'+
  '<p id="midiHint"></p>'
 document.body.append(sheet)
 const el=id=>sheet.querySelector('#'+id)
 const ports=el('midiPorts'),scan=el('midiScan')
 const supported=window.isSecureContext&&typeof navigator.requestMIDIAccess==='function'
 const down=new Map(),observers=new Set()
 let access=null,input=null,opening=null,wanted='',wantedName='',request=0,busy=false,error='',retry=null,attempt=0
 const devices=()=>access?[...access.inputs.values()].filter(p=>p.state==='connected'):[]
 function refresh(){
  document.documentElement.classList.toggle('midiOnline',!!input)
  const list=devices()
  const state=input?'已连接':opening||busy?'连接中…':error||(!supported?'当前浏览器不支持 MIDI':!access?'未连接':wanted?'等待钢琴重新连接':'未检测到钢琴')
  el('midiStatus').textContent=state
  el('midiTest').closest('.midiGroup').hidden=!input
  el('midiTest').closest('.midiGroup').previousElementSibling.hidden=!input
  ports.hidden=!list.length
  ports.replaceChildren(new Option('选择输入设备',''),...list.map((p,i)=>new Option(p.name||'MIDI '+(i+1),p.id)))
  ports.value=input?.id||opening?.id||''
  ports.options[0].disabled=true
  scan.hidden=!supported||!!input
  scan.disabled=busy||!!opening
  el('midiOff').hidden=!(access||busy)
  el('midiHint').textContent=!supported?(window.isSecureContext?'可在电脑上用 Chrome 或 Edge 连接钢琴。':'请通过 HTTPS 打开 PianoNote。'):
   input?'弹几个音试试。跟练时由钢琴发声。':'用数据线连接 FP-30X 的 USB Computer 接口与电脑。'
  for(const t of document.querySelectorAll('[data-midi-open]'))t.title='MIDI · '+state
 }
 function test(){
  el('midiTest').textContent=down.size?[...down.keys()].sort((a,b)=>a-b).map(nameOf).join('  '):'—'
 }
 function emit(n,on,ms){
  if(sheet.open){test();return}
  if(document.hidden||document.querySelector('dialog[open]'))return
  for(const cb of observers)cb(n,on,ms)
 }
 function receive(e){
  if(!input||document.hidden||!e.data||e.data.length<3)return
  const [s,n,v]=e.data,kind=s&240,channel=s&15
  if(kind===176&&(n===120||n===123)){
   for(const pitch of down.keys())release(pitch,channel,e.timeStamp)
   return
  }
  if(n<21||n>108)return
  if(kind===128||kind===144&&!v)return release(n,channel,e.timeStamp)
  if(kind!==144)return
  const channels=down.get(n)||new Set()
  const first=!channels.size
  channels.add(channel);down.set(n,channels)
  if(first)emit(n,true,e.timeStamp)
 }
 function release(n,ch,time){
  const set=down.get(n)
  if(!set?.delete(ch)||set.size)return
  down.delete(n);emit(n,false,time)
 }
 function flush(){
  down.clear();test()
  document.querySelectorAll('.midiDown').forEach(x=>x.classList.remove('midiDown'))
 }
 function pause(){
  flush()
  window.dispatchEvent(new Event('pn-midi-pause'))
 }
 function closePort(p){
  if(!p)return
  p.onmidimessage=null
  p.close().catch(()=>{})
 }
 function detach(){
  clearTimeout(retry)
  const prev=input
  input=opening=null
  if(prev){
   pause();closePort(prev)
   if(access&&prev.state==='disconnected')window.dispatchEvent(new Event('pn-midi-lost'))
  }
 }
 function discover(manual=false){
  if(!access)return
  const list=devices()
  if((input&&list.includes(input)&&input.connection!=='closed')||(opening&&list.includes(opening))){refresh();return}
  detach()
  const sameName=list.filter(v=>v.name&&v.name===wantedName)
  const p=list.find(v=>v.id===wanted)||(sameName.length===1?sameName[0]:null)||
    (list.length===1&&(manual||!wanted)?list[0]:null)
  if(!p){refresh();return}
  wanted=p.id;wantedName=p.name
  opening=p;error='';refresh()
  const ticket=request
  p.open().then(()=>{
   if(opening!==p||ticket!==request){if(input!==p&&opening!==p)closePort(p);return}
   opening=null
   if(p.state!=='connected'){discover();return}
   input=p;attempt=0
   p.onmidimessage=e=>{if(input===p)receive(e)}
   try{localStorage.setItem('pn.midi.port',JSON.stringify([p.id,p.name]))}catch{}
   refresh();window.dispatchEvent(new Event('pn-midi-ready'))
  }).catch(()=>{
   if(opening!==p||ticket!==request)return
   opening=null;error='无法打开设备，请重试';refresh()
   if(++attempt<=3)retry=setTimeout(()=>discover(),1000*attempt)
  })
 }
 async function connect(){
  if(!supported||busy)return
  error='';attempt=0
  if(!access){
   busy=true;refresh()
   const ticket=++request
   try{
    const a=await navigator.requestMIDIAccess({sysex:false})
    if(request!==ticket)return
    access=a
    try{[wanted,wantedName]=JSON.parse(localStorage.getItem('pn.midi.port')||'[]')}catch{}
    a.onstatechange=e=>{
     if(access===a&&e.port.type==='input')discover()
    }
   }catch(e){
    if(request!==ticket)return
    error=['NotAllowedError','SecurityError'].includes(e.name)?'请在网站设置中允许 MIDI':'检测失败，请重试'
   }finally{if(request===ticket){busy=false;refresh()}}
  }
  discover(true)
 }
 function disconnect(){
  request++;busy=false;error='';wanted=wantedName=''
  if(access)access.onstatechange=null
  access=null
  detach();refresh()
  try{localStorage.removeItem('pn.midi.port')}catch{}
 }
 ports.onchange=()=>{
  const id=ports.value
  if(!id||!access)return
  request++;wanted=id;wantedName='';attempt=0
  detach();discover()
 }
 scan.onclick=connect
 el('midiOff').onclick=disconnect
 sheet.onclose=flush
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else discover()})
 window.addEventListener('pageshow',()=>discover())
 window.addEventListener('pagehide',flush)
 // MIDI timestamps are monotonic milliseconds. Convert dispatch latency once.
 const latency=ms=>Number.isFinite(ms)&&ms>0?Math.min(.25,Math.max(0,(performance.now()-ms)/1000)):0
 const tolerance=(bpm,gap)=>Math.max(.035,Math.min(.12,10/bpm,gap*.30))
 function timing(delta,bpm,gap){
  const margin=tolerance(bpm,gap)
  return delta < -margin?'early':delta>margin?'late':'ok'
 }
 function open(){pause();refresh();sheet.showModal()}
 refresh()
 return {open,latency,timing,listen(cb){observers.add(cb)},get connected(){return !!input},active:n=>down.has(n)}
})()
