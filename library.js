/* Private music library. All original documents are fetched with authentication. */
const Library=(()=>{
 let apiBase=localStorage.getItem('pn.api')||new URL('/api/',location.origin).href
 const keys=['piano.practice.v1','piano.insights.1','piano.drills.2','pn.progress','pn.titles']
 const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 const read=(k,d={})=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
 const save=(k,v)=>{localStorage.setItem(k,JSON.stringify(v));if(keys.includes(k))changed()}
 const tag=(s='')=>'<span class="pnSub">'+esc(s)+'</span>'
 const btn=(label,act,cls='',attrs='')=>'<button type="button" class="'+cls+'" '+attrs+' onclick="Library.'+act+'">'+label+'</button>'
 const backBtn=(act,label='返回')=>btn('‹ '+label,act,'pnBack')
 const icons={note:'M10 17V4c2 4 8 4 7 10-1-3-3-3-5-4v7c0 5-8 6-8 2 0-2 3-4 6-3',play:'M5 3L21 12L5 21Z',more:'M5 12h.1M12 12h.1M19 12h.1',add:'M12 5v14M5 12h14',cloud:'M7 18H6a5 5 0 010-10 7 7 0 0113 1 4.5 4.5 0 010 9h-2M12 20V10m-4 4 4-4 4 4',file:'M6 2h8l5 5v15H5V2h1m8 0v6h5m-7 9v-6l4-1m-4 7a2 1.6 0 1 1-4 0 2 1.6 0 1 1 4 0',star:'M12 3l3 6 6 .8-4.6 4.6 1.2 6.3-5.6-3-5.6 3 1.2-6.3L3 9.8 9 9z'}
 const icon=i=>'<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round">'+('<path d="'+icons[i]+'"/>')+'</svg>'
 let token=localStorage.getItem('pn.key')||'',list=[],filter=1,focus=null,poll,dbp,onlineMsg=''
 const progress=()=>read('pn.progress')
 const data=()=>Object.fromEntries(keys.map(k=>[k,read(k,null)]))
 const rev=()=>+localStorage.getItem('pn.rev')||0
 async function api(path,method='GET',body,blob=false,session){
  const key=session?.key||token
  const headers={Authorization:'Bearer '+key}
  if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}
  let r
  try{r=await fetch((session?.base||apiBase)+path,{method,headers,body,signal:session?.signal,redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'})}
  catch{throw Error('暂时连不上云端，已缓存的乐谱仍可练习')}
  if(!r.ok){
   if(r.status===401){
    if(!session&&key&&key===token){
     disconnect()
     onlineMsg='登录已失效，请重新扫码。'
     if($('#pnList'))account()
    }
    throw Object.assign(Error(session?'二维码已失效，请使用最新的私人二维码。':'登录已失效，请重新扫码。'),{status:401})
   }
   let v=await r.json().catch(()=>({}))
   throw Object.assign(Error(typeof v.detail==='string'?v.detail:r.status===413?'文件过大，最多 30 MB':'操作失败，请检查文件和网络'),{status:r.status})
  }
  return blob?r.blob():r.json()
 }
 async function cache(k,v){
  if(!dbp)dbp=new Promise((ok,no)=>{const r=indexedDB.open('pn.music',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
  const db=await dbp
  return new Promise((ok,no)=>{const tx=db.transaction('files',v===undefined?'readonly':'readwrite'),s=tx.objectStore('files')
   const q=v===undefined?s.get(k):v===null?s.delete(k):s.put(v,k)
   tx.oncomplete=()=>ok(q.result);tx.onabort=()=>no(Error('本机空间不足，未能缓存'))})
 }
 function bar(i=0){
  return '<div class="pnBar"><div class="pnSeg">'+['教材','我的曲库','收藏'].map((x,j)=>btn(x,j?'open('+j+')':'shelf()',j===i?'on':'')).join('')+'</div>'+btn(icon('add'),'upload()','pnPlus','aria-label="导入乐谱"')+'</div>'
 }
 function view(html){clearTimeout(poll);show(1,'<div class="pn">'+html+'</div>');shell.classList.add('library')}
 function note(msg){const n=$('#pnMsg');if(n)n.textContent=msg}
 function cover(s){return '<span class="pnCover">'+icon('note')+'</span>'}
 function renderList(){
  if(!$('#pnList'))return
  const keyword=$('#pnSearch').value.trim().toLowerCase()
  const rows=list.filter(s=>(filter!==2||s.favorite)&&(s.title+' '+s.category).toLowerCase().includes(keyword))
  $('#pnList').innerHTML=rows.map(s=>{
   const p=progress()[s.id],state=s.status==='ready'?(s.dirty?'待同步 · ':'')+(s.count||0)+' 小节'+(p?.done?' · 已练完':p?' · 练至 '+(p.bar+1):''):s.info
   return '<div class="pnRow"><button class="pnPiece" onclick="Library.detail(\''+s.id+'\')">'+cover(s)+'<span><b>'+esc(s.title)+'</b>'+tag((s.category?s.category+' · ':'')+s.src.slice(1).toUpperCase()+' · '+state)+'</span></button>'+(s.status==='ready'?btn(icon('star'),"fav('"+s.id+"')",s.favorite?'pnStar filled':'pnStar','aria-label="切换收藏"'):'')+'</div>'
  }).join('')||'<div class="pnEmpty">'+icon(filter===2?'star':'file')+'<b>'+(keyword?'没有找到相关曲目':filter===2?'暂无收藏':'把自己的谱子放在这里')+'</b>'+tag(filter===2?'点乐谱右侧的星标即可收藏':'支持 PDF、照片、截图和 MusicXML')+(filter!==2&&!keyword?btn('导入乐谱','upload()','pnPrimary'):'')+'</div>'
 }
 function meta(s){const {data,...m}=s;return {...m,count:data?.bars.length,checked:data?.checked,favorite:data?.favorite}}
 async function remember(s){
  await cache(s.id,s)
  const titles=read('pn.titles');titles[s.id]=s.title;save('pn.titles',titles)
  list=[meta(s),...list.filter(x=>x.id!==s.id)];save('pn.list',list)
 }
 async function refresh(){
  if(!token)return
  if(!navigator.onLine){note('离线 · 已缓存曲目');renderList();return}
  try{
   let rows=await api('pieces')
   for(const m of rows){
    let prev=await cache(m.id)
    if(prev?.dirty&&prev.revision===m.revision)prev=await persist(prev)
    if(!prev?.dirty&&m.status==='ready'&&prev?.revision!==m.revision){
     prev=await api('pieces/'+m.id);await remember(prev)
    }
    if(prev)Object.assign(m,meta(prev))
   }
   list=rows;save('pn.list',rows)
   note(rows.some(r=>r.dirty)?'有修改待同步':'')
  }catch(e){note(e.message)}
  renderList()
  if($('#pnList')&&list.some(r=>['queued','working'].includes(r.status)))poll=setTimeout(refresh,6000)
 }
 async function open(i=1){
  filter=i
  if(!token)return account()
  view(bar(i)+'<input id="pnSearch" placeholder="搜索曲名或分类" type="search" oninput="Library.renderList()"><div id="pnMsg"></div><div id="pnList"></div>'+btn(icon('cloud')+' 个人同步','account()','pnLink'))
  list=read('pn.list',[]);renderList();await refresh()
 }
 function download(v,name){const a=document.createElement('a');a.href=URL.createObjectURL(v);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
 function backup(){download(new Blob([JSON.stringify({PianoNote:1,data:data()})],{type:'application/json'}),'PianoNote-'+dayKey()+'.json')}
 function disconnect(){
  localStorage.removeItem('pn.key');localStorage.removeItem('pn.api')
  clash=null;token='';apiBase=new URL('/api/',location.origin).href;onlineMsg=''
 }
 function account(){
  view(backBtn('shelf()','教材')+'<div class="pnCard"><h3>'+icon('cloud')+(!token?' 我的曲库':' 个人同步')+'</h3>'+(!token?
   '<div id="pnLogin"><p>首次登录请扫描电脑上的私人二维码。以后在这里打开曲库就能直接练习。</p>'+
   '<div id="pnCamera" hidden><video muted playsinline autoplay></video>'+btn('取消扫码','stopScan()','pnLink')+'</div>'+
   btn('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8V4a1 1 0 0 1 1-1h4m8 0h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4M3 12h18"/></svg> 扫码登录','scan()','pnPrimary')+
   btn('从相册选择','album()','pnLink')+'<input hidden id="pnPhoto" type="file" accept="image/*" onchange="Library.photo(this)">'+
   tag('仅在本机识别。二维码可用于登录，请勿分享。')+'</div>':
   '<p id="pnState" role="status"></p><div id="pnChoice" hidden></div>'+
   btn('查看我的曲库','open()','pnPrimary')+btn('立即同步','sync(true)','pnLink','id="pnManual"')+
   '<details><summary class="pnLink" onclick="Library.historyList()">下载历史备份</summary><div id="pnHistory"></div></details>')+
   '<div id="pnMsg" role="status"></div></div><div class="pnCard"><h3>本机练习记录</h3>'+btn('导出记录备份','backup()','pnLink')+'<label class="pnLink">导入记录备份<input hidden type="file" accept=".json" onchange="Library.importBackup(this)"></label>'+
   (read('pn.previous',null)?btn('还原上一次替换前的记录','undoRestore()','pnLink'):'')+'</div>'+(token?btn('断开此设备','logout()','pnLink'):''))
  note(onlineMsg);displaySync();if(token)sync()
 }
 // Only this server can receive a key or a practice backup. Never follow a scanned URL.
 const serverHash='f572d7591d2cffdfe7c5f69c1aa4155d64f85252ab3ea0e67e1bce8c51e18a10'
 let decoder,reading
 function loadDecoder(){
  if(!decoder)decoder=new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='./jsQR.js'
   script.onload=()=>resolve(window.jsQR)
   script.onerror=()=>{decoder=null;reject(Error('扫码组件加载失败，请联网重新打开。'))}
   document.head.append(script)
  })
  return decoder
 }
 function stopCamera(s){
  clearTimeout(s.timer)
  s.stream?.getTracks().forEach(t=>t.stop())
  s.stream=null
  s.video.srcObject=null
  s.video.parentNode.hidden=true
  s.panel.querySelector('.pnPrimary').hidden=false
 }
 function stopScan(){
  const s=reading
  if(!s)return
  reading=null
  stopCamera(s)
  s.abort.abort()
  s.watch.disconnect()
  if(s.panel.isConnected){
   s.panel.querySelectorAll('button').forEach(b=>b.disabled=false)
   note('')
  }
 }
 function startScan(){
  stopScan()
  const panel=$('#pnLogin')
  if(!panel||token)return
  const s={panel,video:panel.querySelector('video'),abort:new AbortController()}
  s.active=()=>s===reading&&panel.isConnected
  s.watch=new MutationObserver(()=>{if(!panel.isConnected&&s===reading)stopScan()})
  s.watch.observe(panel.parentElement.parentElement.parentElement,{childList:true})
  reading=s
  note('')
  return s
 }
 window.addEventListener('pagehide',stopScan)
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&reading?.camera)stopScan()})
 function detect(s,source,limit){
  const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight
  if(!w||!h)return
  const scale=Math.min(1,limit/Math.max(w,h))
  const canvas=s.canvas??=document.createElement('canvas')
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(source,0,0,canvas.width,canvas.height)
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
  return s.decode(pixels.data,canvas.width,canvas.height,{inversionAttempts:'dontInvert'})?.data
 }
 function failScan(s,msg){
  if(s.active()){stopScan();note(msg)}
 }
 async function scan(){
  const s=startScan()
  if(!s)return
  s.camera=true
  const video=s.video
  video.parentNode.hidden=false
  s.panel.querySelector('.pnPrimary').hidden=true
  note('请允许使用相机，并将二维码对准取景框。')
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}})
   if(!s.active()){stream.getTracks().forEach(t=>t.stop());return}
   s.stream=stream
   video.srcObject=stream
   video.muted=true
   await video.play()
   if(!s.active())return
   s.decode=await loadDecoder()
   function frame(){
    if(!s.active())return
    try{
     const value=video.readyState>=2&&detect(s,video,840)
     if(value){login(s,value);return}
     s.timer=setTimeout(frame,200)
    }catch{failScan(s,'无法读取画面，请从相册选择二维码。')}
   }
   frame()
  }catch{failScan(s,'无法使用相机，请允许相机权限，或从相册选择二维码。')}
 }
 function album(){stopScan();$('#pnPhoto').click()}
 async function photo(input){
  const file=input.files[0];input.value=''
  if(!file)return
  const s=startScan()
  if(!s)return
  const img=new Image(),url=URL.createObjectURL(file)
  note('正在本机识别…')
  try{
   img.src=url
   await img.decode()
   if(!s.active())return
   s.decode=await loadDecoder()
   if(!s.active())return
   const value=detect(s,img,1600)
   if(value)login(s,value)
   else failScan(s,'未识别到二维码，请换一张清晰、完整的图片。')
  }catch{failScan(s,'无法读取图片，请选择清晰的二维码截图。')}
  finally{URL.revokeObjectURL(url)}
 }
 async function login(s,value){
  if(!s?.active())return
  s.camera=false
  stopCamera(s)
  s.panel.querySelectorAll('button').forEach(b=>b.disabled=true)
  note('正在登录…')
  try{
   const match=value.match(/^(https:\/\/\d{1,3}(?:\.\d{1,3}){3})\/#connect=([a-zA-Z0-9_-]{43})$/)
   if(!match)throw Error('请使用 PianoNote 私人登录二维码。')
   const [,origin,key]=match
   const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(origin))
   const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
   if(hash!==serverHash)throw Error('二维码与当前曲库不匹配，请使用自己的私人二维码。')
   if(!s.active())return
   const base=origin+'/api/'
   s.timer=setTimeout(()=>failScan(s,'登录超时，请检查网络后重新扫码。'),15000)
   const snap=await api('records','GET',undefined,false,{base,key,signal:s.abort.signal})
   if(!s.active())return
   localStorage.setItem('pn.api',base)
   localStorage.setItem('pn.key',key)
   token=key;apiBase=base;onlineMsg=''
   stopScan()
   await sync(true,null,snap)
   if(clash||failed){account();return}
   await open()
  }catch(e){
   if(token){account();note('登录成功，记录恢复失败，请手动恢复。')}
   else failScan(s,e.message)
  }
 }

 // Acknowledged content, not just a revision, distinguishes offline edits after a restart.
 const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
   Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
 const signature=d=>canonical(keys.map(k=>d[k]&&Object.keys(d[k]).length?d[k]:null))
 const hasData=d=>keys.some(k=>d[k]&&Object.keys(d[k]).length)
 const valid=d=>d&&keys.every(k=>Object.hasOwn(d,k)&&(d[k]===null||typeof d[k]==='object'&&!Array.isArray(d[k])))
 const stamp=x=>x?new Date(x).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''
 const anchor=()=>read('pn.anchor',null)
 // A record snapshot includes five independently edited stores. Use the
 // acknowledged snapshot as the common ancestor, including after offline use.
 const same=(a,b)=>canonical(a)===canonical(b)
 const union=(...sources)=>[...new Set(sources.flatMap(v=>Object.keys(v||{})))]
 const mapFields=(a,b,fn)=>Object.fromEntries(union(a,b).map(k=>[k,fn(k)]).filter(([,v])=>v!==undefined))
 function reconcile(old,local,cloud,prefer){
  const previous=old?JSON.parse(old):[]
  if(old&&(!Array.isArray(previous)||previous.length!==keys.length))throw new SyntaxError()
  const [logs,stats,drills,positions,titles]=keys
  const base=Object.fromEntries(keys.map((k,i)=>[k,previous[i]]))
  const conflicts=new Set(),details=[]
  function choose(b,l,r,kind){
   if(same(l,r)||same(b,l))return r
   if(same(b,r))return l
   conflicts.add(kind)
   return prefer==='local'?l:r
  }
  function counters(b,l,r,kind){
   if(!l||same(l,r))return r
   if(!r)return l
   const names=union(b,l,r)
   const dominates=(a,z)=>names.every(n=>(a?.[n]??0)>=(z?.[n]??0))&&
    (a?.n??0)-(a?.hit??a?.correct??0)>=(z?.n??0)-(z?.hit??z?.correct??0)
   if(!old||!dominates(l,b)||!dominates(r,b)){
    if(dominates(r,l))return r
    if(dominates(l,r))return l
    conflicts.add(kind)
    return prefer==='local'?l:r
   }
   return Object.fromEntries(names.map(n=>[n,(r[n]??0)+((l[n]??0)-(b?.[n]??0))]))
  }
  const result={}
  for(const key of [logs,stats]){
   const l=local[key],r=cloud[key]
   result[key]=!l||!r?l||r:mapFields(l,r,day=>mapFields(l[day],r[day],name=>
    counters(base[key]?.[day]?.[name],l[day]?.[name],r[day]?.[name],'练习统计')))
  }
  const f='@fingering.v1',l=local[positions],r=cloud[positions]
  result[positions]=mapFields(l,r,id=>{
   const before=base[positions]?.[id],a=l?.[id],b=r?.[id]
   if(id===f)return mapFields(a,b,score=>{
    if(score==='mode'||score==='lastMode')return same(before?.[score],a?.[score])?b?.[score]:a?.[score]
    const notes=mapFields(a?.[score],b?.[score],note=>{
     const prior=before?.[score]?.[note],left=a?.[score]?.[note],right=b?.[score]?.[note]
     if(left!==right&&left!==prior&&right!==prior){
      const [bar,t,hand,pitch]=note.split(':').map(Number)
      if(Number.isInteger(pitch)&&pitch>=21&&pitch<=108){
       const title=local[titles]?.[score.slice(6)]||cloud[titles]?.[score.slice(6)]||''
       const place=score.startsWith('excerpt:')?'第 '+(1+t/480)+' 音':'第 '+(bar+1)+' 小节'
       details.push(title+' '+place+' · '+(hand?'左':'右')+'手 '+nameOf(pitch)+' · 本机 '+(left||'自动')+' / 云端 '+(right||'自动'))
      }
     }
     return choose(prior,left,right,'同一个音的指法')
    })
    return Object.keys(notes).length?notes:undefined
   })
   if(!a||!b)return a||b
   // Keep the playhead as one unit. A more recent run may start earlier.
   const latest=same(before,a)?b:same(before,b)||a.when>b.when?a:b
   const merged={...latest,errors:counters(before?.errors,a.errors,b.errors,'错音次数')||{}}
   if(a.issues||b.issues)merged.issues=counters(before?.issues,a.issues||{},b.issues||{},'跟练错因')||{}
   if(a.passes||b.passes)merged.passes=mapFields(a.passes,b.passes,i=>
    [...new Map([...(a.passes?.[i]||[]),...(b.passes?.[i]||[])].map(v=>[v.id,v])).values()]
     .sort((x,y)=>x.id.localeCompare(y.id)).slice(-6))
   return merged
  })
  result[titles]=mapFields(local[titles],cloud[titles],id=>
   choose(base[titles]?.[id],local[titles]?.[id],cloud[titles]?.[id],'曲名'))
  const a=local[drills],b=cloud[drills],d=base[drills]
  if(!a||!b||same(a,b))result[drills]=a||b
  else{
   // A generated quiz is indivisible: never mix answers into another set.
   const newer=a.date>b.date?a:b
   const review=mapFields(a.review,b.review,k=>choose(d?.review?.[k],a.review?.[k],b.review?.[k],'复习安排'))
   const group=(x,y,z)=>{
    if(!y||!z)return y||z
    if(same(y,x))return z
    if(same(z,x))return y
    const count=g=>(g.i||0)+Number(!!g.graded)
    if(!count(y)&&!count(z)&&!y.values?.length&&!z.values?.length)return z
    if(same(y.items,z.items)&&count(y)!==count(z))return count(y)>count(z)?y:z
    return choose(x,y,z,'答题进度')
   }
   result[drills]={...newer,review}
   if(a.learning||b.learning)result[drills].learning=drill.mergeLearning(a.learning,b.learning)
   if(a.date===b.date){
    const prior=d?.date===a.date?d:null
    const count=Math.max(a.daily?.length||0,b.daily?.length||0)
    result[drills].daily=Array.from({length:count},(_,i)=>group(prior?.daily?.[i],a.daily?.[i],b.daily?.[i]))
    result[drills].extras=mapFields(a.extras,b.extras,i=>group(prior?.extras?.[i],a.extras?.[i],b.extras?.[i]))
    if(a.recap||b.recap)result[drills].recap=group(prior?.recap,a.recap,b.recap)
   }
  }
  for(const k of keys)if(!Object.keys(result[k]||{}).length)result[k]=null
  return {result,conflicts:[...conflicts],details}
 }
 let clash=null,checking=false,again=false,waiting=false,failed='',observed=signature(data()),timerSync
 const pending=()=>!!localStorage.getItem('pn.pending')||!!anchor()&&signature(data())!==anchor().signature
 function status(){
  if(!token)return onlineMsg||'仅保存在本机 · 扫码同步'
  const last=stamp(anchor()?.synced)
  const msg=clash?'有差异 · 在记录页核对':!navigator.onLine?(pending()?'离线 · 待同步':'离线 · 本机记录'):
    failed|| (waiting?'结束练习后同步':checking?'同步中…':pending()?'待同步':last?'已同步':'正在检查云端')
  return msg+(last?(msg==='已同步'?' · ':' · 上次同步 ')+last:'')
 }
 function displaySync(){
  window.dispatchEvent(new Event('pn-finger-sync'))
  const el=$('#pnSync')
  if(el)el.textContent=status()
  const label=$('#pnState')
  if(label)label.textContent=clash?'请核对记录':status()
  const manual=$('#pnManual')
  if(manual)manual.hidden=!!clash
  const options=$('#pnChoice')
  if(options){
   options.hidden=!clash
   if(clash?.fields)options.innerHTML='<p>'+clash.fields.join('、')+'有不同修改。请选择保留哪边的修改，其他记录会合并。</p>'+
    clash.details.map(line=>'<p>'+esc(line)+'</p>').join('')+
    btn('保留本机修改','resolveSync(true)','pnPrimary')+btn('保留云端修改','resolveSync(false)','pnLink')
   else if(clash)options.innerHTML='<p>两份记录不同，已暂停上传。可以先导出本机记录。</p><p>本机 '+summary(data())+'<br>云端 '+summary(clash.data)+' · '+stamp(clash.changed)+'</p>'+
    btn('使用云端记录','resolveSync(false)','pnPrimary')+btn('保留本机并更新云端','resolveSync(true)','pnLink')
  }
 }
 function summary(d){
  const days=Object.values(d[logsKey]||{}).map(v=>Object.values(v).filter(r=>!r.voided)).filter(v=>v.length),rows=days.flat()
  return days.length+' 天 · '+Math.floor(rows.reduce((n,r)=>n+(Number(r.ms)||0),0)/1000)+' 秒 · '+rows.reduce((n,r)=>n+(Number(r.n)||0),0)+' 次作答'
 }
 function activePractice(){return run||!!activity||page.classList.contains('dailyPage')||document.body.classList.contains('studying')}
 function replaceLocal(d){
  if(!valid(d)||!hasData(d))throw Error('记录不完整，未替换本机数据')
  const old=data()
  if(hasData(old))save('pn.previous',old)
  try{
   for(const k of keys)d[k]==null?localStorage.removeItem(k):save(k,d[k])
  }catch(e){
   for(const k of keys)old[k]==null?localStorage.removeItem(k):save(k,old[k])
   throw e
  }
  ledger=d[logsKey]||{}
  practiceStats.reset(d['piano.insights.1'])
  drill.reset()
  observed=signature(d)
  if($('#pnSync')&&!example){if(typeof journal!=='undefined')journal.refresh();else records(currentDay)}
 }
 function restore(d){
  if(checking||activePractice())return note('请在练习结束和同步完成后重试')
  replaceLocal(d)
  localStorage.setItem('pn.pending','1')
  // An import or undo is a deliberate local change, never a silent overwrite.
  localStorage.setItem('pn.review','1')
  clash=null
  sync()
 }
 function ack(snap,raw){
  save('pn.anchor',{revision:snap.revision,changed:snap.changed,synced:new Date().toISOString(),signature:raw})
  localStorage.setItem('pn.rev',snap.revision)
  clash=null;waiting=false;failed=''
  localStorage.removeItem('pn.review')
  localStorage.removeItem('pn.sent')
  observed=signature(data())
  if(observed===raw)localStorage.removeItem('pn.pending')
  else localStorage.setItem('pn.pending','1')
 }
 async function recordApi(path,body){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000)
  try{return await api(path,body?'PUT':'GET',body,false,{signal:controller.signal})}
  finally{clearTimeout(timer)}
 }
 async function sync(force=false,choice=null,initial=null,retry=true){
  if(!token||!navigator.onLine){displaySync();return}
  if(checking){again=true;return}
  if(clash&&!force&&choice===null)return
  const session=token,expected=clash,version=rev()
  let recheck=false
  checking=true;failed='';waiting=false
  displaySync()
  try{
   const snap=initial||await recordApi('records')
   if(token!==session||rev()!==version)return
   if(snap.revision&&(!valid(snap.data)||!hasData(snap.data)))throw Error('云端数据异常')
   if(version>snap.revision)throw Error('云端版本回退')
   for(const k of keys){
    const value=JSON.parse(localStorage.getItem(k)||'null')
    if(value!==null&&(typeof value!=='object'||Array.isArray(value)))throw new SyntaxError()
   }
   const remote=signature(snap.data),base=anchor()
   let old=base?.revision===version?base.signature:null
   async function historical(n){
    if(n===snap.revision)return remote
    try{
     const prior=await recordApi('records/history/'+n)
     if(prior.revision===n&&valid(prior.data))return signature(prior.data)
    }catch(e){if(e.status!==404)throw e}
   }
   if(!old&&version&&version<=snap.revision&&hasData(data()))old=await historical(version)
   // A successful PUT can lose its reply when the phone goes to sleep.
   // Rebase on that exact receipt instead of counting those minutes twice.
   const sent=read('pn.sent',null)
   if(sent?.revision===version&&sent.raw&&snap.revision>version&&sent.raw===await historical(version+1))old=sent.raw
   if(token!==session||rev()!==version)return
   let d=data(),raw=signature(d)
   if(raw===remote){ack(snap,raw);return}
   const explicit=choice!==null&&expected?.revision===snap.revision&&expected.local===raw
   if(!explicit)choice=null
   const review=localStorage.getItem('pn.review')
   const replace=explicit&&!expected.fields
   if((!hasData(d)||(!review&&old===raw)||replace&&choice==='cloud')&&snap.revision){
    if(activePractice()||document.hidden){waiting=true;return}
    replaceLocal(snap.data);ack(snap,remote);return
   }
   if(!replace&&snap.revision){
    if(review){clash={...snap,local:raw};return}
    const {result,conflicts,details}=reconcile(old,d,snap.data,choice)
    if(conflicts.length&&!explicit){clash={...snap,local:raw,fields:conflicts,details};return}
    const merged=signature(result)
    if(merged!==raw){
     // Never reset live counters, an open quiz or the playing score mid-session.
     if(activePractice()||document.hidden){waiting=true;clash=null;return}
     replaceLocal(result)
     raw=merged;d=result
    }
    if(remote===raw){ack(snap,remote);return}
    if(remote!==old||version!==snap.revision)ack(snap,remote)
   }
   if(!hasData(d))return
   localStorage.setItem('pn.pending','1')
   const sending=rev()
   save('pn.sent',{revision:snap.revision,raw})
   const allowDecrease=choice==='local'&&(replace||expected.fields.includes('练习统计'))
   const result=await recordApi('records',{revision:snap.revision,data:d,replace:allowDecrease})
   if(session===token&&sending===rev()){
    ack(result,raw)
    if(observed!==raw)again=true
   }
  }catch(e){
   if(token!==session)return
   if(e.status===401){disconnect();onlineMsg='登录已失效，请重新扫码';account()}
   else if(e.status===409){
    if(retry)recheck=true
    else failed='待同步 · 将自动重试'
   }else failed=e instanceof SyntaxError?'记录格式异常 · 已暂停':e.name==='QuotaExceededError'?'本机空间不足 · 请导出记录':e.status===400?'记录异常 · 请导出备份':e.message==='云端版本回退'?'云端版本回退 · 已暂停':'连接异常 · 待同步'
  }finally{
   checking=false
   if(recheck)return sync(true,null,null,false)
   displaySync()
   if(again){again=false;later(600)}
  }
 }
 function resolveSync(local){
  if(!clash||checking)return
  if(!navigator.onLine)return note('请联网后再处理')
  if(confirm(clash.fields?'仅对有差异的项目采用'+(local?'本机':'云端')+'修改并合并其余记录？':local?'用本机更新云端？云端旧版保留在历史记录中。':'恢复云端版本？本机原记录将留作还原。'))
   sync(true,local?'local':'cloud')
 }
 async function historyList(){
  const el=$('#pnHistory')
  if(!el)return
  try{
   const rows=await recordApi('records/history')
   el.innerHTML=rows.map(r=>btn(stamp(r.changed)+' · 第 '+r.revision+' 版','historyFile('+Number(r.revision)+')','pnLink')).join('')||'<p>暂无备份</p>'
  }catch(e){note(e.message)}
 }
 async function historyFile(i){
  try{
   const snap=await recordApi('records/history/'+i)
   download(new Blob([JSON.stringify({PianoNote:1,data:snap.data})],{type:'application/json'}),'PianoNote-v'+i+'.json')
  }catch(e){note(e.message)}
 }
 async function importBackup(input){
  try{const d=JSON.parse(await input.files[0].text());if(d.PianoNote!==1||!valid(d.data))throw Error()
   if(confirm('导入本机并保留替换前的副本？与云端不同的内容需要再次确认。'))restore(d.data)
  }catch{note('请选择有效的 PianoNote 记录备份，并确认存储空间足够')}
 }
 function later(delay=1400){
  if(timerSync||!token)return
  timerSync=setTimeout(()=>{timerSync=null;sync()},delay)
 }
 function changed(){
  const raw=signature(data())
  if(raw===observed)return
  observed=raw
  localStorage.setItem('pn.pending','1')
  if(clash&&!localStorage.getItem('pn.review'))clash=null
  displaySync();later()
 }
 window.addEventListener('pn-record',changed)
 window.addEventListener('online',()=>{sync(true);if($('#pnList'))refresh()})
 window.addEventListener('offline',displaySync)
 document.addEventListener('visibilitychange',()=>{
  changed()
  if(!document.hidden||pending())sync(!document.hidden)
 })
 window.addEventListener('pageshow',e=>{if(e.persisted)sync(true)})
 setInterval(()=>{if(token&&!document.hidden&&!clash)sync()},30000)

 function upload(){
  if(!token)return account()
  view(backBtn('open()','我的曲库')+'<form id="pnImport" class="pnCard"><h3>导入乐谱</h3><label class="pnDrop">'+icon('file')+'<b id="pnFilename">选择 PDF、图片或电子谱</b>'+tag('最多 12 页 · 30 MB')+'<input type="file" name="files" accept=".pdf,.jpg,.jpeg,.png,.webp,.mxl,.musicxml,.xml" multiple required></label><div class="songGroup"><label>曲名<input name="title" required maxlength="90" placeholder="输入曲名"></label><label>分类<input name="category" maxlength="32" placeholder="可选，如自选曲"></label><label>识别页码<input name="pages" placeholder="默认全部，例 1-3,5"></label></div><p>照片按选择顺序合并</p><div id="pnMsg"></div><button class="pnPrimary">上传并识谱</button></form>')
  const f=$('#pnImport'),file=f.elements.files
  file.onchange=()=>{if(!file.files.length)return
   const name=file.files[0].name
   $('#pnFilename').textContent=file.files.length>1?file.files.length+' 张图片':name
   if(!f.elements.title.value)f.elements.title.value=name.replace(/\.[^.]+$/,'').slice(0,90)}
  f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;note('正在上传…')
   try{await api('pieces','POST',new FormData(f));await open()}
   catch(e){b.disabled=false;note(e.message)}}
 }
 async function persist(s){
  const d=s.data
  try{
   const next=await api('pieces/'+s.id,'PUT',{revision:s.revision,title:s.title,category:s.category,...d})
   await remember(next);return next
  }catch(e){
   if(!e.status||e.status===409){s.dirty=true;await remember(s);if(e.status===409)alert(e.message);return s}
   throw e
  }
 }
 async function fav(id){const s=await cache(id);if(!s)return;s.data.favorite=!s.data.favorite;await persist(s);renderList()}
 function songHeading(s){
  const [name,...credit]=s.title.split(/\s+·\s+/)
  const type=s.src?.replace(/^\./,'').toUpperCase()
  const subtitle=[credit.join(' · ')||s.category,s.data?s.data.bars.length+' 小节':s.status==='ready'?'联网加载乐谱':s.info,type].filter(Boolean).join(' · ')
  return `<div class="pnSong"><span class="songArt">${icon('note')}</span><span><b>${esc(name||s.title)}</b>${tag(subtitle)}</span></div>`
 }
 function weakBars(p,bars){
  const scores=[]
  for(const i of union(p?.passes,p?.errors)){
   if(!bars[i])continue
   const recent=p?.passes?.[i]||[],old=p?.errors?.[i]||0
   if(!recent.length){
    const kinds=Object.keys(descriptions).filter(k=>p.issues?.[i+':'+k]).map(k=>descriptions[k])
    if(old)scores.push([+i,(kinds.join('、')||'错')+' '+Number(old)+' 次',Math.min(.45,old*.06)])
    continue
   }
   // Older attempts stored late hits separately from errors.
   const mistakes=r=>r.fail+(r.early==null?r.late||0:0)
   const missed=r=>mistakes(r)>0
   const count=recent.filter(missed).length
   if(!count||recent.length>=3&&!recent.slice(-3).some(missed))continue
   const weight=recent.slice().reverse().reduce((s,r,j)=>s+(.6**j)*(mistakes(r)/(r.total||1)+.3*Number(missed(r))),0)
   const issue=Object.keys(descriptions).filter(k=>recent.some(r=>r[k])).map(k=>descriptions[k]).join('、')||'错音或漏音'
   scores.push([+i,issue+' · '+count+'/'+recent.length+' 遍',weight])
  }
  return scores.sort((a,b)=>b[2]-a[2]).slice(0,4)
 }
 async function detail(id){
  const s=focus=await cache(id)||list.find(x=>x.id===id)
  if(!s)return open()
  const d=s.data,p=progress()[s.id],a=d?.bars||[],issues=a.map((x,i)=>x.len>x.beats*1920/x.unit?i+1:0).filter(Boolean)
  const trouble=weakBars(p,a)
  const row=(label,act)=>btn(label+chevron,act,'songRow')
  const menu=(d?btn('导出乐谱数据','exportData()','pnLink')+Array.from({length:d.sources},(_,i)=>btn('下载原件'+(d.sources>1?' '+(i+1):''),'source('+i+')','pnLink')).join(''):'')+
    (s.status!=='working'?btn('删除乐谱','remove()','pnLink pnRed'):'')
  const rangeField=(label,id,value)=>`<label>${label}<input id="${id}" type="number" inputmode="numeric" min="1" max="${a.length}" value="${value}"></label>`
  view(`<div class="songView">
   <div class="songTop">${backBtn('open('+filter+')','曲库')}
    ${menu?`<button class="songMore" aria-label="更多乐谱操作" aria-haspopup="dialog" onclick="document.getElementById('songMenu').showModal()">${icon('more')}</button>
    <dialog class="pnSheetMenu" id="songMenu" aria-label="乐谱操作">${menu}<button class="pnLink" onclick="this.closest('dialog').close()">取消</button></dialog>`:''}
   </div>
   ${songHeading(s)}
   ${s.dirty?'<p class="pnWarn">修改待同步</p>':''}
   ${a.length?btn(icon('play')+(p&&!p.done&&a[p.bar]?'继续练习 · 第 '+(+p.bar+1)+' 小节':'开始跟练'),'play()','pnPrimary songPlay'):''}
   ${trouble.length?`<h3>易错小节</h3><div class="songGroup">${trouble.map(([i,label])=>row('第 '+(i+1)+' 小节<span>'+label+'</span>','drillBar('+i+')')).join('')}</div>`:''}
   ${a.length?`<h3>选段跟练</h3><div class="songGroup">
    ${rangeField('起始小节','fromBar',1)}${rangeField('结束小节','toBar',a.length)}
    <label>循环选段<input id="pnRepeat" type="checkbox" role="switch"></label>
    <div class="songActions">${btn('试听','play(true,true)')}${btn('练习选段','play(true)')}</div>
   </div>`:''}
   <div id="pnMsg" role="status"></div>
   ${d?`<h3>乐谱</h3><div class="songGroup">${a.length?row('原谱与校对','edit(0)'):''}${row('曲名与分类','rename()')}</div>
   ${d.missed?.length?'<p class="pnWarn">第 '+esc(d.missed.join('、'))+' 页未识别，跟练时跳过</p>':''}
   ${issues.length?'<p class="pnWarn">'+issues.length+' 个小节超拍 · '+btn('查看第 '+issues[0]+' 小节','edit('+(issues[0]-1)+')')+'</p>':''}`:''}
  </div>`)
  $('.songGroup #fromBar')?.closest('.songGroup').addEventListener('input',()=>note(''))
  const dialog=$('#songMenu')
  dialog?.addEventListener('click',e=>{if(e.target===dialog||e.target.closest('button'))dialog.close()})
 }
 async function remove(){let s=focus;if(!confirm('从个人曲库删除《'+s.title+'》和原文件？'))return
  try{await api('pieces/'+s.id+'?revision='+s.revision,'DELETE');await cache(s.id,null)
   for(const i of s.data?.pages||[])await cache(s.id+'/'+i,null)
   list=list.filter(x=>x.id!==s.id);save('pn.list',list);open()
  }catch(e){note(e.message)}}
 async function rename(){
  const title=prompt('曲名',focus.title)?.trim();if(!title)return
  const category=prompt('分类',focus.category);if(category==null)return
  focus.title=title.slice(0,90);focus.category=category.slice(0,32);focus=await persist(focus);detail(focus.id)
 }
 async function source(i){try{const b=await api('pieces/'+focus.id+'/source/'+i,'GET',null,true);download(b,focus.title+'-'+(i+1)+focus.src)}catch(e){note(e.message)}}
 function exportData(){download(new Blob([JSON.stringify(focus)],{type:'application/json'}),focus.title+'.json')}
 const whites=[0,2,4,5,7,9,11]
 const tones=Array.from({length:88},(_,i)=>i+21)
 const keyOptions=n=>tones.map(k=>'<option value="'+k+'" '+(k===n?'selected':'')+'>'+nameOf(k)+'</option>').join('')
 let barNo=0,selected=0,originalURL,editHistory=[]
 const section=()=>focus.data.bars[barNo]
 function notation(b,j,active=-1,done=new Set(),bad=-1,hand=2,editing=false){
  const beats=[...new Set(b.notes.map(v=>v.t))].sort((a,b)=>a-b)
  const sig=Math.min(7,Math.abs(b.key||0)),left=76+sig*7
  const W=Math.max(310,beats.length*34+left), x=t=>left+(beats.indexOf(t)+.2)*(W-left-8)/Math.max(1,beats.length)
  const changed=new Map()
  const extra=editing?0:Math.max(0,(fingers?.depth(j,0)||0)-1)*Fingers.step,lower=editing?0:Math.max(0,(fingers?.depth(j,1)||0)-1)*Fingers.step
  let g='<svg class="pnStaff" viewBox="0 '+(-extra)+' '+W+' '+(211+extra+lower)+'" style="min-width:'+W+'px" xmlns="http://www.w3.org/2000/svg">'
  for(let h=0;h<2;h++){
   const y=36+100*h
   for(let z=0;z<5;z++)g+='<path stroke="#8892a5" stroke-width=".8" d="M7 '+(y+8*z)+'H'+(W-6)+'"/>'
   const bass=b.clefs[h]==='F'
   g+='<g fill="#15161c" transform="translate(23 '+(y+(bass?8:24))+') scale(.8)">'+(bass?
    '<path d="M-13 25Q11 12 6 -3C2 -13 -12 -10 -12 1C-12 -5 -3 -5 -3 1C-3 9 -15 7 -15 0C-15 -16 10 -16 12 -3Q14 13 -13 25"/><circle cx="17" cy="-5" r="2"/><circle cx="17" cy="5" r="2"/>':
    '<path fill-rule="evenodd" d="M2 9C-13 10 -20 -3 -13 -15C-9 -22 -1 -27 4 -34C8 -39 10 -44 8 -48C2 -46 -1 -38 0 -30L7 10C10 26 3 30 -5 27C-11 25 -12 16 -6 15A4.4 4.4 0 1 1 -6 24C-1 29 7 25 5 11L-2 -28C-5 -43 1 -52 7 -55C17 -43 11 -28 1 -20C-8 -12 -15 -6 -11 2C-7 10 8 11 10 1C12 -10 -3 -11 -4 -2Q-4.5 2 -1 4Q-9 2 -7 -6C-4 -17 13 -15 14 -3C15 4 9 9 2 9Z"/>')+'</g>'
   for(let q=0;q<sig;q++){
    const offset=(b.key>0?[0,3,-1,2,5,1,4]:[4,1,5,2,6,3,7])[q]+(bass?2:0)
    g+='<text x="'+(39+q*7)+'" y="'+(y+offset*4+5)+'" font-size="15">'+(b.key>0?'♯':'♭')+'</text>'
   }
   for(const [k,v] of [b.beats,b.unit].entries())g+='<text x="'+(44+sig*7)+'" font-family="Georgia,serif" font-size="20" font-weight="bold" y="'+(y+15+k*16)+'">'+v+'</text>'
  }
  g+='<path d="M7 36v132 M'+(W-6)+' 36v132" stroke="#384353"/>'
  if(active>=0)g+='<rect class="pnCursor" x="'+(x(active)-2)+'" width="4" y="8" height="189" fill="#ff8732" opacity=".74" rx="5"/>'
  const marked=new Set()
  let digits=''
  b.notes.forEach((v,i)=>{
   const degree='CDEFGAB'
   const keyDiff=n=>Number('FCGDAEB'.slice(0,Math.max(0,b.key||0)).includes(n))-Number('BEADGCF'.slice(0,Math.max(0,-b.key||0)).includes(n))
   const options=[v.n,v.n+(v.flat?1:-1),v.n+(v.flat?-1:1)].filter(n=>whites.includes(n%12))
   const nat=options.find(n=>n+keyDiff(degree[whites.indexOf(n%12)])===v.n)??options[0]
   const key=v.h+':'+nat,prior=changed.get(key)??keyDiff(degree[whites.indexOf(nat%12)])
   const sign=prior===v.n-nat?'':v.n>nat?'♯':v.n<nat?'♭':'♮'
   changed.set(key,v.n-nat)
   const pos=Math.floor(nat/12)*7+whites.indexOf(nat%12)-(b.clefs[v.h]==='F'?25:37)
   const y=68+100*v.h-pos*4,X=x(v.t)
   const color=editing?(selected===i?'#007aff':'#172033'):hand!==2&&hand!==v.h?'#b8c2d2':v.t<active||v.t===active&&done.has(v.n)?'#129868':v.t===active?(bad>=0?'#e64247':'#007aff'):'#182032'
   const dir=pos>=4?1:-1
   const sid=Fingers.slot(j,v.t,v.h)
   if(!editing&&fingers&&!marked.has(sid)){
    digits+=fingers.mark(sid,X,v.h?201:10)
    marked.add(sid)
   }
   g+='<g data-fp-note="'+sid+'" '+(editing?'data-edit="'+i+'"':'data-jump="'+j+','+v.t+'"')+' transform="translate('+X+' '+y+')" fill="'+color+'" stroke="'+color+'">'
   for(let q=pos<0?-2:10;pos<0?q>=pos:q<=pos;q+=pos<0?-2:2)g+='<path d="M-9 '+((pos-q)*4)+'h18"/>'
   if(sign)g+='<text stroke="none" font-size="15" x="-16" y="5">'+sign+'</text>'
   if(v.tie)g+='<path d="M-19 4q8 9 15 2" fill="none"/>'
   if(v.d<1920){
    g+='<path d="M'+(-dir*5)+' 0v'+(dir*23)+'" stroke-width="1.2"/>'
    for(let a=0;v.d<480/(2**a)&&a<3;a++)g+='<path d="M'+(-dir*5)+' '+(dir*(23-4*a))+'q9 '+(-dir*4)+' 6 '+(-dir*11)+'" fill="none" stroke-width="1.7"/>'
   }
   g+='<ellipse rx="5.3" ry="3.5" transform="rotate(-18)" '+(v.d>=960?'fill="white" stroke-width="1.9"':'')+'/>'
   if([180,360,720,1440].includes(v.d))g+='<circle cx="9" cy="-2" r="1"/>'
   g+='<rect x="-10" y="-4" width="20" height="8" fill="transparent" stroke="none"/></g>'
  })
  if(!b.notes.length)g+='<text x="130" y="92">休止</text>'
  return g+digits+'</svg>'
 }
 async function preview(i){
  if(!focus.data.pages.length)return
  let el=$('#pnPhoto'),k=focus.id+'/'+i
  if(!el)return
  try{let blob=await cache(k)
   if(!blob){blob=await api('pieces/'+focus.id+'/preview/'+i,'GET',null,true);await cache(k,blob)}
   if(el!==$('#pnPhoto'))return
   if(originalURL)URL.revokeObjectURL(originalURL)
   el.src=originalURL=URL.createObjectURL(blob)
  }catch{note('原谱尚未缓存，联网后再查看')}
 }
 function edit(i){
  barNo=i;selected=0;editHistory=[]
  view('<div class="pnSpread">'+backBtn("cancel()","取消")+btn('保存修改','commit()','pnBack')+'</div><div id="pnMsg"></div>'+
  (focus.data.pages.length?'<details open class="pnOriginal"><summary>原谱对照</summary><div><img id="pnPhoto" alt="乐谱原件" onclick="this.classList.toggle(\'zoom\')"></div></details>':'')+
  '<div id="pnEditor"></div><label class="pnCheck"><input id="pnReviewed" type="checkbox" '+(focus.data.checked?'checked':'')+'> 已校对</label>')
  changeBar(i)
 }
 function changeBar(i){stop();barNo=Math.max(0,Math.min(focus.data.bars.length-1,i));selected=0;editor();preview(section().page)}
 function editor(){
  const b=section(),v=b.notes[selected]
  $('#pnEditor').innerHTML='<div class="pnSpread">'+btn('‹ 上一节','changeBar('+(barNo-1)+')')+'<select aria-label="选择小节" onchange="Library.changeBar(+this.value)">'+focus.data.bars.map((bar,i)=>'<option value="'+i+'" '+(i===barNo?'selected':'')+'>第 '+(i+1)+' 小节 · P'+bar.page+'</option>').join('')+'</select>'+btn('下一节 ›','changeBar('+(barNo+1)+')')+'</div>'+
  (b.len>b.beats*1920/b.unit?tag('本小节超拍'):'')+'<div class="pnSheet">'+notation(b,barNo,-1,new Set(),-1,2,true)+'</div><div class="pnNoteList">'+b.notes.map((a,i)=>btn((a.h?'左 ':'右 ')+nameOf(a.n),'choose('+i+')',i===selected?'current':'')).join('')+'</div>'+
  (v?'<div class="pnPair"><label>音高<select onchange="Library.adjust(\'n\',+this.value)">'+keyOptions(v.n)+'</select></label><label>声部<select onchange="Library.adjust(\'h\',+this.value)"><option value="0">右手</option><option value="1" '+(v.h?'selected':'')+'>左手</option></select></label></div><div class="pnPair">'+['t','d'].map((k,i)=>'<label>'+(i?'时长':'起拍（从 1 开始）')+'<input type="number" step="any" value="'+Number((v[k]/480+1-i).toFixed(4))+'" onchange="Library.adjust(\''+k+'\',Math.round((+this.value-'+(1-i)+')*480))"></label>').join('')+'</div><label class="pnCheck"><input type="checkbox" '+(v.tie?'checked':'')+' onchange="Library.adjust(\'tie\',this.checked)"> 延续前音，不重复按键</label>':'')+
  '<div class="pnSpread">'+btn('＋ 加音','addNote()')+btn('删音','delNote()','pnRed')+btn('撤销','undo()')+btn('听本节','hear()')+'</div>'+tag('时值单位为四分音符，三连音可输入 0.3333。')
  $('#pnEditor .pnSheet').onclick=e=>{const el=e.target.closest('[data-edit]');if(el)choose(+el.dataset.edit)}
  const c=$('#pnEditor .current');if(c)c.parentNode.scrollLeft=c.offsetLeft-c.parentNode.offsetLeft-70
  const node=$('[data-edit="'+selected+'"]');if(node)node.closest('.pnSheet').scrollLeft=node.transform.baseVal[0].matrix.e-165
 }
 function choose(i){stop();selected=i;partAudio.play(section().notes[i].n);editor()}
 function stash(){stop();editHistory.push([barNo,selected,JSON.stringify(section())]);if(editHistory.length>80)editHistory.shift()}
 function undo(){if(!editHistory.length)return;const [n,i,b]=editHistory.pop();focus.data.bars[n]=JSON.parse(b);changeBar(n);selected=i;editor()}
 function adjust(k,x){if(!Number.isFinite(+x)||x<0||x>100000||(k==='d'&&!x))return editor();stash();const v=section().notes[selected];v[k]=x;choose(selected)}
 function addNote(){stash();const b=section();selected=b.notes.push({...b.notes[selected]||{n:60,h:0,t:0,d:480},tie:false})-1;editor()}
 function delNote(){if(!section().notes.length)return;stash();section().notes.splice(selected,1);selected=Math.max(0,selected-1);editor()}
 async function commit(){
  stop();focus.data.checked=$('#pnReviewed').checked
  for(const b of focus.data.bars){b.notes.sort((a,b)=>a.t-b.t||a.n-b.n);b.len=Math.max(b.beats*1920/b.unit,...b.notes.map(x=>x.t+x.d))}
  try{focus=await persist(focus);detail(focus.id)}catch(e){note(e.message)}
 }
 let timers=[],hand=2,low=0,high=0,speed=80,mode='wait',loop=false,events=[],at=0,held=new Set(),fails=0,total=0,running=false,complete=false
 let paper=null,original=false,linked=false,showKeys=true,clickOn=false,waitTimer,clock=0,position=0,beatIndex=0,stepTimer
 const partAudio=pianoPart(),clicks=new Set()
 let playRun=0,loadingPiano=false,recital,fingers
 // The score uses 480 ticks per quarter. Only browser timers take milliseconds.
 const tickSeconds=(ticks,bpm)=>ticks/480*60/bpm
 let pageRequest=0
 const root=document.createElement('div');root.id='pnStage';root.className='pn';document.body.appendChild(root);root.hidden=true
 // A speed saved by an older player can be its default, not a manual choice.
 let marks=[],follow=false,syncTempo
 const songSpeed=()=> 'pn.tempo.'+focus.id+(marks.length?'.score.'+marks.map(m=>m.bar+'-'+m.bpm).join('.'):'')
 function scoreMarks(){
  return (Array.isArray(focus.data.tempoMap)?focus.data.tempoMap:[])
   .filter(m=>Number.isInteger(m?.bar)&&m.bar>=0&&m.bar<focus.data.bars.length&&Number.isFinite(m.bpm)&&m.bpm>=30&&m.bpm<=240)
   .sort((a,b)=>a.bar-b.bar)
 }
 function markedSpeed(bar,list=marks){
  for(let i=list.length-1;i>=0;i--)if(list[i].bar<=bar)return list[i].bpm
  return focus.data.tempo
 }
 function displaySpeed(v){
  speed=v;$('#pnBPM').textContent=v
  if($('.pnTempoSheet')){
   $('.pnTempoSheet [aria-label="按原谱速度"]')?.setAttribute('aria-checked',String(follow))
   syncTempo?.()
  }
 }
 function fixedSpeed(v){
  follow=false;localStorage.setItem(songSpeed(),v);displaySpeed(v)
 }
 function speedAt(tick){
  for(let i=events.tempos.length-1;i>=0;i--)if(events.tempos[i].tick<=tick)return events.tempos[i].bpm
  return events.tempos[0].bpm
 }
 // Integrate the same quarter-note clock for attacks, sustained notes and clicks.
 function secondsBetween(from,to){
  if(!follow)return tickSeconds(to-from,speed)
  if(to<from)return -secondsBetween(to,from)
  let bpm=speedAt(from),s=0
  for(const m of events.tempos){
   if(m.tick<=from)continue
   if(m.tick>=to)break
   s+=tickSeconds(m.tick-from,bpm);from=m.tick;bpm=m.bpm
  }
  return s+tickSeconds(to-from,bpm)
 }
 let autoSpeed=false,steady=0,struggles=0,whole=false,clean=true,pass=null
 function restartAttempt(){
  steady=struggles=0;whole=at===0;clean=true;pass=null
 }
 function finishBar(){
  if(mode==='demo'||!pass)return
  const obj=progress(),piece=obj[focus.id]
  if(piece&&!pass.partial){
   const history=piece.passes??={}
   history[pass.bar]=[...(history[pass.bar]||[]),pass].slice(-6)
   save('pn.progress',obj)
  }
  pass=null
 }
 function finishLoop(){
  if(mode==='tempo'&&autoSpeed&&whole){
   steady=clean?steady+1:0
   struggles=clean?0:struggles+1
   if(steady>=3||struggles>=2){
    speed=Math.max(30,Math.min(240,speed+(steady>=3?4:-4)))
    steady=struggles=0
    fixedSpeed(speed)
   }
  }
  whole=true;clean=true
 }
 function stop(){
  restartAttempt()
  cancelChord();playRun++;loadingPiano=false
  readyAt=prep=0
  $('#pnStart')?.classList.remove('preparing')
  const badge=$('#pnFeedback')
  if(badge)badge.hidden=true
  recital?.stop();recital=null
  timers.forEach(clearTimeout);timers=[];running=false
  clearTimeout(stepTimer);clearInterval(waitTimer)
  partAudio.releaseThrough()
  for(const cancel of clicks)cancel()
 }
 async function hear(){
  stop()
  const runId=playRun,bpm=markedSpeed(barNo,scoreMarks()),notes=section().notes.filter(v=>!v.tie)
  try{await Piano.prepare(notes.slice(0,10).map(v=>[v.n,v.h===1]))}
  catch{if(runId===playRun)Piano.failed();return}
  if(runId!==playRun)return
  for(const v of notes){
   timers.push(setTimeout(()=>partAudio.play(v.n,tickSeconds(v.d,bpm),Infinity,v.h===1),tickSeconds(v.t,bpm)*1000))
  }
 }
 function unlock(){try{Piano.unlock()}catch{}}
 function clickBeat(first,when){
  if(!clickOn||!ctx||ctx.state!=='running')return
  const t=Math.max(ctx.currentTime,when??0),o=ctx.createOscillator(),gain=ctx.createGain(),i=tone.selectedIndex
  o.type=i===1?'triangle':'sine'
  o.frequency.value=[820,600,1350][i]*(accent.checked&&first?1.55:1)
  gain.gain.setValueAtTime(i===2?.10:.20,t);gain.gain.exponentialRampToValueAtTime(.0001,t+[.095,.16,.055][i])
  playClick(o,gain,t,clicks)
 }
 function waitClick(){
  clearInterval(waitTimer)
  if(mode!=='wait'||!clickOn||root.hidden||complete||document.hidden)return
  let n=0
  const playBeat=()=>clickBeat(n++%focus.data.bars[events[at].bar].beats===0)
  playBeat()
  waitTimer=setInterval(playBeat,60000*4/(speed*focus.data.bars[events[at].bar].unit))
 }
 function tempoPanel(){
  if(running&&mode==='tempo'){stop();paint()}
  syncTempo=PracticeUI.tempo($('#pnTempo'),{
   get:()=>speed,enabled:()=>clickOn,
   set:v=>{
    if(running&&!loadingPiano)updateClock()
    restartAttempt();fixedSpeed(v)
    waitClick()
   },
   toggle:()=>{
    unlock();clickOn=!clickOn;$('#pnTempo').classList.toggle('ticking',clickOn)
    if(!clickOn)for(const cancel of clicks)cancel()
    waitClick()
   }
  })
  const done=$('.pnTempoSheet .ptDone')
  if(marks.length&&done){
   const option=document.createElement('div')
   option.className='ptTop pnAuto'
   option.innerHTML='<span>按原谱速度</span><button type="button" role="switch" class="ptSwitch" aria-label="按原谱速度"></button>'
   const sw=option.querySelector('button')
   sw.setAttribute('aria-checked',String(follow))
   sw.onclick=()=>{
    if(running&&!loadingPiano)updateClock()
    if(follow)fixedSpeed(speed)
    else{
     follow=true;autoSpeed=false;localStorage.removeItem(songSpeed())
     $('.pnTempoSheet [aria-label="循环自动调速"]')?.setAttribute('aria-checked','false')
     displaySpeed(running&&!loadingPiano?speedAt(position):markedSpeed(events[at]?.bar??low))
    }
    restartAttempt();waitClick()
   }
   done.before(option)
  }
  if(mode!=='demo'&&done){
   const option=document.createElement('div')
   option.className='ptTop pnAuto'
   option.innerHTML='<span>循环自动调速<small>节奏模式 · 连对三遍 +4，连错两遍 −4</small></span><button type="button" role="switch" class="ptSwitch" aria-label="循环自动调速"></button>'
   const sw=option.querySelector('button')
   sw.setAttribute('aria-checked',String(autoSpeed))
   sw.onclick=()=>{
    autoSpeed=!autoSpeed;restartAttempt()
    if(autoSpeed&&follow)fixedSpeed(speed)
    if(autoSpeed&&!loop)repeat()
    sw.setAttribute('aria-checked',String(autoSpeed))
   }
   done.before(option)
  }
 }
 function build(){
  events=[];let base=0
  const last=new Map()
  events.beats=[];events.tempos=[]
  for(let j=low;j<=high;j++){
   const b=focus.data.bars[j],map=new Map()
   const bpm=markedSpeed(j)
   if(bpm!==events.tempos.at(-1)?.bpm)events.tempos.push({tick:base,bpm})
   for(let i=0;i<b.beats;i++){
    const t=i*1920/b.unit
    if(t<b.len)events.beats.push({tick:base+t,first:i===0})
   }
   for(const v of b.notes){
    if(hand!==2&&hand!==v.h)continue
    const id=v.h+':'+v.n,prev=last.get(id),tick=base+v.t
    if(v.tie&&prev&&prev.tick+prev.duration[v.n]===tick){
     prev.duration[v.n]=Math.max(prev.duration[v.n],tick+v.d-prev.tick)
     continue
    }
    if(!map.has(v.t))map.set(v.t,{bar:j,t:v.t,tick,duration:{},hands:{},grace:{}})
    const e=map.get(v.t)
    e.hands[v.n]=Math.min(e.hands[v.n]??1,v.h)
    e.grace[v.n]=!!v.grace
    e.duration[v.n]=Math.max(v.d,e.duration[v.n]||0)
    last.set(id,e)
   }
   for(const e of [...map.values()].sort((a,b)=>a.t-b.t)){
    e.ns=Object.keys(e.duration).map(Number).sort((a,b)=>a-b)
    events.push(e)
   }
   base+=b.len
  }
  events.end=base
 }
 function rememberPosition(done=false){
  if(mode==='demo')return
  const obj=progress(),ev=events[at]||events[events.length-1];if(!ev)return
  obj[focus.id]={...obj[focus.id],bar:ev.bar,t:ev.t/(focus.factor||1),hand,speed,done,when:Date.now(),errors:obj[focus.id]?.errors||{}}
  save('pn.progress',obj)
 }
 const volumes=new Map()
 async function textbook(k,n){
  const el=$('#selection button')
  if(!el||el.disabled)return
  const file=['beyer.json','czerny.json'][k]
  el.disabled=true;el.textContent='载入中…'
  try{
   if(!volumes.has(file))volumes.set(file,fetch(file).then(r=>{
    if(!r.ok)throw Error(r.status)
    return r.json()
   }))
   const data=(await volumes.get(file)).pieces[n]
   if(!el.isConnected)return
   if(!data?.bars?.length)throw Error('Missing exercise')
   // Four common-time studies were exported with zero divisions. The MXL unit
   // is a half note. Retain the original tick IDs for existing finger edits.
   const factor=data.sourceTickScale||1
   const bars=data.bars.map(b=>({...b,notes:b.notes.map(v=>({...v,sourceT:v.t/factor}))}))
   focus={factor,builtIn:keyFor(k,n),id:'book-'+k+'-'+n,title:books[k]+' · 第 '+n+' 条',data:{...data,bars,pages:[1]}}
   printedPage()
  }catch(e){
   volumes.delete(file)
   if(el.isConnected){el.disabled=false;el.textContent='重新载入'}
   console.error(e)
  }
 }
 function printedPage(){
  const d=focus.data,p=progress()[focus.id]
  const trouble=weakBars(p,d.bars)
  show(1,`<button class="returnLink" onclick="directory()">${arrowIcon}曲目目录</button>
   <h2>${esc(focus.title)}</h2>
   ${trouble.length?'<div class="pnWeak"><b>易错小节</b>'+trouble.map(([j,label])=>btn('第 '+(j+1)+' 小节<span>'+label+' ›</span>','drillBar('+j+')')).join('')+'</div>':''}
   <div style="display:flex;gap:10px;margin:14px 0">
    <button class="pnPrimary" style="flex:2;margin:0;background:#0071e3;border-radius:14px;color:white;font-weight:600" onclick="Library.play()">${p&&!p.done?'继续练习 · 第 '+(p.bar+1)+' 小节':'开始练习'}</button>
    <button style="flex:1;background:white;border-radius:15px;min-height:44px" onclick="Library.play(false,true)">示范</button>
   </div>
   ${[d.image,d.second].filter(Boolean).map((src,i)=>`${d.second?'<h3>'+(i?'伴奏':'学生声部')+'</h3>':''}
    <div style="overflow:auto;border-radius:14px;background:white"><img alt="${i?'伴奏':'原谱'}" src="data:image/png;base64,${src}" style="display:block;width:100%;max-width:none" onclick="this.style.width=this.style.width==='100%'?'200%':'100%'"></div>`).join('')}
   <p style="font-size:12px;color:#767680;text-align:center">Edition Peters · Ruthardt 编订 · 原谱识别</p>`)
 }
 async function pageImage(i){
  if(focus.builtIn)return new Blob([Uint8Array.from(atob(focus.data.image),c=>c.charCodeAt(0))],{type:'image/png'})
  const id=focus.id,k=id+'/'+i
  let blob=await cache(k)
  if(!blob){blob=await api('pieces/'+id+'/preview/'+i,'GET',null,true);await cache(k,blob)}
  return blob
 }
 function destroyPaper(){paper?.destroy();paper=null;pageRequest++}
 function seek(j,t){
  let next=events.findIndex(v=>v.bar>j||(v.bar===j&&v.t>=t))
  // A final bar of sustained ties has no new attack. Seek its sounding event.
  if(next===-1)next=events.length-1
  if(next<0)return
  stop();at=next;resetHeld();complete=false;paint(-1,true);waitClick()
 }
 function choices(items,attr,action){
  return items.map(([n,label])=>btn(label,action+'('+JSON.stringify(n).replaceAll('"',"'")+')','','data-'+attr+'="'+n+'"')).join('')
 }
 function refreshChoices(){
  for(const el of root.querySelectorAll('[data-mode]'))el.setAttribute('aria-pressed',String(el.dataset.mode===mode))
  for(const el of root.querySelectorAll('[data-part]'))el.setAttribute('aria-pressed',String(+el.dataset.part===hand))
 }
 function lines(n){
  localStorage.setItem('pn.line',n)
  destroyPaper();paint(-1,true)
 }
 function play(range=false,demo=false,single=null){
  const p=progress()[focus.id],bars=focus.data.bars
  low=single??(range?+$('#fromBar').value-1:0);high=single??(range?+$('#toBar').value-1:bars.length-1)
  if(!Number.isInteger(low)||!Number.isInteger(high)||low<0||high>=bars.length||high<low)return note('请检查起止小节')
  linked=!!focus.data.pages.length&&bars.slice(low,high+1).every(PracticeUI.mapped)
  original=false;mode=demo?'demo':'wait';loop=single!==null||range&&$('#pnRepeat').checked;hand=range?2:p?.hand??2
  autoSpeed=false
  marks=scoreMarks()
  const manual=+localStorage.getItem(songSpeed())
  follow=marks.length>0&&!manual
  speed=Math.max(30,Math.min(240,manual||(follow?markedSpeed(low):p?.speed)||focus.data.tempo))
  build()
  if(!events.length&&hand!==2){hand=2;build()}
  if(!events.length)return note('这段没有可练习的音符')
  stop();destroyPaper();if(run)togglePlay();leaveSession();begin(focus.builtIn||'lib:'+focus.id)
  complete=false;resetHeld();mistakes={};fails=total=at=0;clickOn=false;showKeys=true
  if(!range&&p&&!p.done){
   const t=p.t*(focus.factor||1)
   at=events.findIndex(x=>x.bar===p.bar&&x.t>=t)
   if(at<0)at=Math.max(0,events.findIndex(x=>x.bar>=p.bar))
  }
  document.body.classList.add('studying');root.hidden=false
  const glyph=PracticeUI.icon
  root.innerHTML='<div class="pnTop">'+btn(glyph('back'),'exit()','pnRound',focus.builtIn?'aria-label="返回教材"':'aria-label="返回曲库"')+
    '<div class="pnTitle"><b>'+esc(focus.builtIn?focus.title.replace(' · Op. ',' '):focus.title)+'</b><small id="pnCount"></small></div>'+
    '<div class="pnActions"><button type="button" class="pnRound" data-midi-open aria-label="MIDI 连接钢琴" aria-haspopup="dialog" onclick="PianoMidi.open()">'+usbGlyph+'</button>'+(focus.data.pages.length?btn(glyph('score'),'original()','pnRound','id="pnOriginal"'):'')+
    btn(glyph('keys'),'keys()','pnRound','id="pnKeyToggle" aria-label="收起键盘" aria-pressed="true"')+
    btn(glyph('reset'),'reset()','pnRound','aria-label="重练"')+'</div></div>'+
    '<div class="pnChooser">'+btn('循环','repeat()','','id="pnLoop" aria-label="循环选段" aria-pressed="'+loop+'"')+
    '<div class="pnModes" role="group" aria-label="跟练模式">'+choices([['wait','等待'],['tempo','节奏'],['demo','示范']],'mode','setMode')+'</div>'+
    '<div class="pnHands" role="group" aria-label="声部">'+choices([[2,'双手'],[0,'右手'],[1,'左手']],'part','switchHand')+'</div></div>'+
    '<div class="pnLine"><i id="pnFill"></i></div><div id="pnMusic"></div><span id="pnFeedback" role="status" hidden></span>'+
    '<div class="pnDock"><div class="pnControls">'+
    btn(glyph('tempo')+'<b id="pnBPM"></b><small>BPM</small>'+glyph('down'),'tempoPanel()','','id="pnTempo" aria-haspopup="dialog" aria-expanded="false"')+
    '<select id="pnLayout" aria-label="每行小节数" onchange="Library.lines(+this.value)"><option value="0">自动分行</option>'+[1,2,3,4].map(n=>'<option value="'+n+'">'+n+' 小节/行</option>').join('')+'</select>'+
    '<button class="fpChoice" id="pnFinger" type="button">关键指法</button>'+
    btn('开始','toggle()','','id="pnStart"')+'</div>'+
    '<div id="pnKeys">'+tones.map(n=>'<button data-pitch="'+n+'" class="'+(whites.includes(n%12)?'ivory':'ebony')+'" aria-label="'+nameOf(n)+'"><span>'+nameOf(n)+'</span></button>').join('')+'</div></div>'
  $('#pnLayout').value=localStorage.getItem('pn.line')||'0';refreshChoices();$('#pnBPM').textContent=speed
  fingers?.destroy()
  fingers=Fingers.mount({score:'piece:'+focus.id,bars,panel:$('#pnMusic'),button:$('#pnFinger'),
   hand:()=>hand,current:()=>[events[at]?.bar,events[at]?.t],
   pause(){if(running){stop();paint()}},
   redraw(){destroyPaper();paint(-1,true)}
  })
  const k=$('#pnKeys')
  k.onpointerdown=e=>{const t=e.target.closest('[data-pitch]');if(t&&mode==='tempo'&&running)hit(+t.dataset.pitch)}
  k.onpointerup=e=>{const t=e.target.closest('[data-pitch]');if(t&&mode!=='tempo')hit(+t.dataset.pitch)}
  k.onclick=e=>{const t=e.target.closest('[data-pitch]');if(e.detail===0&&t)hit(+t.dataset.pitch)}
  paint(-1,true);if(demo)toggle()
 }
 function renderScore(panel,ev,bad,force){
  const a=focus.data.bars
  $('#pnLayout').hidden=original&&(!linked||!!focus.builtIn)
  const change=$('#pnOriginal')
  if(change){
   change.setAttribute('aria-label',original?'切换至练习谱':'切换至原谱')
   change.setAttribute('aria-pressed',String(original))
  }
  if(!original){
   if(!paper)paper=Engraving.paper(panel,a,low,high,seek,fingers,hand,focus.data.octaveSpans)
   paper.move(ev,bad,force)
   return
  }
  if(linked){
   if(!paper)paper=PracticeUI.paper(panel,a,low,high,pageImage,seek,focus.builtIn?null:fingers,!!focus.builtIn)
   paper.move(ev,bad,force)
   return
  }
  const page=a[ev.bar].page
  if(panel.dataset.preview===String(page))return
  const req=++pageRequest
  panel.dataset.preview=page
  panel.innerHTML='<div class="pnUnmapped">原谱第 '+page+' 页</div><img class="pnFullPage" alt="原谱">'
  const img=panel.lastElementChild
  pageImage(page).then(file=>{
   if(req!==pageRequest||!img.isConnected)return
   const url=URL.createObjectURL(file)
   img.onload=img.onerror=()=>URL.revokeObjectURL(url)
   img.src=url
  }).catch(()=>{if(img.isConnected)img.replaceWith('请联网加载原谱')})
  panel.scrollTop=0
 }
 function paint(bad=-1,force=false){
  if(root.hidden)return
  const ev=events[at],a=focus.data.bars,k=$('#pnKeys'),panel=$('#pnMusic')
  if(follow&&ev&&!running){
   const bpm=markedSpeed(at?ev.bar:low)
   if(speed!==bpm){displaySpeed(bpm);if(mode==='wait'&&clickOn)waitClick()}
  }
  $('#pnStart').textContent=prep?'预备 '+prep:complete?'再练':mode==='wait'?'听音':loadingPiano?'加载中':running?'暂停':'开始'
  $('#pnFill').style.width=100*(complete?1:at/events.length)+'%'
  $('#pnCount').textContent=(complete?'完成':(ev.bar+1)+' / '+a.length+' 小节')+(total?' · '+pct(total-fails,total):'')
  if(complete){
   destroyPaper();delete panel.dataset.preview
   panel.innerHTML='<div class="pnEmpty"><b>'+(mode==='demo'?'示范结束':'练习完成')+'</b>'+tag(total?'正确 '+(total-fails)+' / '+total+' 次':'已到选段结尾')+btn('再来一次','reset()','pnPrimary')+'</div>'
   if(mode!=='demo'&&fails){
    const breakdown=document.createElement('p')
    breakdown.className='pnBreakdown'
    breakdown.textContent=Object.entries(descriptions).filter(([key])=>mistakes[key]).map(([key,text])=>text+' '+mistakes[key]).join(' · ')
    panel.querySelector('button').before(breakdown)
   }
   k.hidden=true;return
  }
  k.hidden=!showKeys
  k.classList.toggle('overview',mode==='demo'&&root.clientWidth>=620)
  const ns=ev.ns.filter(n=>!held.has(n))
  renderScore(panel,ev,bad,force)
  if(!showKeys)return
  for(const el of k.children){
   const n=+el.dataset.pitch
   el.classList.toggle('midiDown',mode!=='demo'&&PianoMidi.active(n))
   el.classList.toggle('need',ns.includes(n));el.classList.toggle('wrong',n===bad);el.classList.toggle('got',held.has(n))
  }
  if(ns.length){
   const x=n=>k.querySelector('[data-pitch="'+n+'"]').offsetLeft
   const start=x(ns[0]),end=x(ns.at(-1)),w=k.clientWidth
   if(force||start<k.scrollLeft+8||end>k.scrollLeft+w-45)
    k.scrollLeft=end-start>w-45?start-8:(start+end-w+35)/2
  }
 }
 function advance(){
  if(events[at+1]?.bar!==events[at]?.bar)finishBar()
  at++;resetHeld()
  if(at>=events.length){
   if(loop){
    finishLoop()
    at=0;position=running?Math.max(0,position-events.end):0;beatIndex=0
    if(follow&&running)displaySpeed(speedAt(position))
    recital?.seek(0)
   }
   else{stop();complete=true;leaveSession()}
  }
  rememberPosition(complete);paint()
 }
 const descriptions={wrong:'错音',early:'抢拍',late:'拖拍',miss:'漏音'}
 let mistakes={},hintTimer
 const pendingChord=new Set()
 function resetHeld(){held.clear();pendingChord.clear()}
 function flash(reason,n){
  notice(descriptions[reason]+' · '+nameOf(n),750)
 }
 function notice(text,ms){
  const badge=$('#pnFeedback')
  if(!badge)return
  clearTimeout(hintTimer)
  badge.textContent=text
  badge.hidden=false
  hintTimer=setTimeout(()=>{badge.hidden=true},ms)
 }
 window.addEventListener('pn-midi-lost',()=>{
  if(!root.hidden&&!complete&&mode!=='demo')notice('MIDI 已断开',3000)
 })
 window.addEventListener('pn-midi-ready',()=>{
  if(!root.hidden&&$('#pnFeedback')?.textContent==='MIDI 已断开')$('#pnFeedback').hidden=true
 })
 function grade(reason,n){
  const event=events[at],good=reason==='ok'
  if(!pass)pass={id:Date.now()+'-'+Math.random().toString(36).slice(2),bar:event.bar,partial:events[at-1]?.bar===event.bar,total:0,fail:0,late:0,early:0,miss:0,wrong:0}
  total++;pass.total++
  if(!good){
   fails++;clean=false;pass.fail++;pass[reason]++
   mistakes[reason]=(mistakes[reason]||0)+1
   flash(reason,n)
   const obj=progress(),p=obj[focus.id]
   if(p){
    p.errors[event.bar]=(p.errors[event.bar]||0)+1
    const issues=p.issues??={}
    const key=event.bar+':'+reason
    issues[key]=(issues[key]||0)+1
    save('pn.progress',obj)
   }
  }
  logAnswer(good)
 }
 function hit(n){
  if(complete||mode==='demo')return
  checkKey(n)
  partAudio.play(n)
 }
 function closeEvent(){
  const ev=events[at]
  if(held.size<ev.ns.length){
   rememberPosition()
   for(const n of ev.ns)if(!held.has(n))grade('miss',n)
  }
  played=false;advance()
 }
 // Attribute an anticipatory attack to the next event only within its
 // half-interval. Both the visual clock and MIDI use the score tempo map.
 function rhythm(n,ms){
  const lead=Math.max(0,readyAt-ctx.currentTime)
  if(lead>.28)return null
  if(!lead)updateClock()
  const lag=PianoMidi.latency(ms)+lead
  let ev=events[at],next=events[at+1]
  while(running&&next){
   const gap=secondsBetween(ev.tick,next.tick)
   const until=secondsBetween(position,next.tick)+lag
   if(until>0&&(!next.ns.includes(n)||until>Math.min(.28,gap*.5)))break
   closeEvent()
   ev=events[at];next=events[at+1]
  }
  const delta=secondsBetween(ev.tick,position)-lag
  if(delta<-.28||position>=events.end)return null
  const near=Math.min(at?secondsBetween(events[at-1].tick,ev.tick):Infinity,
   secondsBetween(ev.tick,next?.tick??events.end))
  return PianoMidi.timing(delta,follow?speedAt(ev.tick):speed,near)
 }
 function checkKey(n,midi=false,ms){
  if(mode==='tempo'&&!running)return
  const timing=mode==='tempo'?rhythm(n,ms):'ok'
  if(!timing||held.has(n))return
  const ev=events[at]
  if(!ev.ns.includes(n)){
   rememberPosition();grade('wrong',n);paint(n);return
  }
  held.add(n)
  if(mode==='wait'&&midi){
   // Do not award separate taps for a physical chord. A held key can
   // complete it, a pedal or a released key cannot.
   pendingChord.add(n)
   if(held.size<ev.ns.length){paint();return}
  }
  rememberPosition()
  for(const p of pendingChord)grade('ok',p)
  if(!pendingChord.has(n))grade(timing,n)
  pendingChord.clear()
  if(held.size===ev.ns.length&&mode==='wait')advance();else paint()
 }
 function cancelChord(){
  for(const n of pendingChord)held.delete(n)
  pendingChord.clear()
 }
 window.addEventListener('pn-midi-pause',()=>{
  if(root.hidden||complete||mode==='demo')return
  if(running)stop()
  cancelChord();paint()
 })
 PianoMidi.listen((n,on,ms)=>{
  if(root.hidden||complete||mode==='demo'||$('.pnTempoSheet'))return
  const el=$('#pnKeys [data-pitch="'+n+'"]')
  el?.classList.toggle('midiDown',on)
  if(on)checkKey(n,true,ms)
  else if(pendingChord.delete(n)){held.delete(n);paint()}
  else if(el?.classList.contains('wrong'))paint()
  else el?.classList.remove('got')
 })

 // Advance the score and the click from one musical clock, including rests and tempo changes.
 function updateClock(){
  const now=ctx.currentTime
  let elapsed=now-clock
  if(follow)for(const m of events.tempos){
   if(m.tick<=position)continue
   const dt=tickSeconds(m.tick-position,speed)
   if(dt>elapsed)break
   position=m.tick;elapsed-=dt
   if(speed!==m.bpm)displaySpeed(m.bpm)
  }
  position+=elapsed*speed*8;clock=now
 }
 let played=false,readyAt=0,prep=0
 function step(){
  if(!running)return
  if(readyAt){
   const beatsLeft=Math.ceil((readyAt-ctx.currentTime)*speed/60)
   if(beatsLeft>0){
    if(prep!==beatsLeft){
     prep=beatsLeft
     $('#pnStart').classList.add('preparing')
     $('#pnStart').textContent='预备 '+prep
     clickBeat(prep===2)
    }
    stepTimer=setTimeout(step,12);return
   }
   readyAt=prep=0
   $('#pnStart').classList.remove('preparing')
   $('#pnStart').textContent='暂停'
  }
  updateClock()
  recital?.pump(position/480,speed,clock,follow?secondsBetween:null)
  const ev=events[at]
  if(!played&&position>=ev.tick){
   played=true
  }
  while(beatIndex<events.beats.length&&secondsBetween(position,events.beats[beatIndex].tick)<=.05){
   const mark=events.beats[beatIndex++]
   const delta=secondsBetween(position,mark.tick)
   if(delta>-.04)clickBeat(mark.first,clock+delta)
  }
  const end=events[at+1]?.tick??events.end
  if(position>=end){
   if(mode==='tempo')closeEvent()
   else{played=false;advance()}
   if(!running)return
  }
  stepTimer=setTimeout(step,played?10:1)
 }
 function performanceScore(){
  return events.map(e=>({beat:e.tick/480,local:e.t/480,bar:e.bar,
   notes:e.ns.map(n=>({n,h:e.hands[n],len:e.duration[n]/480,grace:e.grace[n]}))}))
 }
 async function toggle(){
  if(complete){reset();if(mode==='wait')return}
  if(running){stop();paint();return}
  unlock()
  partAudio.releaseThrough()
  if(mode==='wait'){events[at].ns.forEach(n=>partAudio.play(n));return}
  if(mode==='demo'){
   const runId=++playRun
   running=loadingPiano=true;paint()
   try{
    recital=Piano.recital(performanceScore(),hand===2,events.end/480,!!focus.builtIn)
    await recital.ready(at)
   }
   catch{if(runId===playRun){stop();paint();Piano.failed()}return}
   if(runId!==playRun)return
   loadingPiano=false
  }
  running=true;clock=ctx.currentTime;position=at?events[at].tick:0;played=false
  if(follow)displaySpeed(speedAt(position))
  beatIndex=events.beats.findIndex(x=>x.tick>=position)
  if(beatIndex<0)beatIndex=events.beats.length
  paint(-1,true)
  readyAt=mode==='tempo'&&PianoMidi.connected?ctx.currentTime+120/speed:0
  clock=readyAt||ctx.currentTime+(mode==='demo'?.025:0)
  step()
 }
 function reset(){
  stop();complete=false;mistakes={};at=fails=total=0;restartAttempt();resetHeld();leaveSession();begin(focus.builtIn||'lib:'+focus.id)
  delete $('#pnMusic').dataset.preview
  paint(-1,true);waitClick()
 }
 function switchHand(n){
  const old=hand,prev=events[at]?.tick??0,bar=events[at]?.bar
  if(n===hand)return
  const wasComplete=complete
  hand=n;build()
  if(!events.length){hand=old;build();alert('这一声部没有音符');return}
  stop();destroyPaper();complete=false;resetHeld()
  at=events.findIndex(x=>x.tick>=prev)
  if(at<0||events[at].bar!==bar){
   const same=events.findIndex(x=>x.bar===bar)
   at=same>=0?same:at>=0?at:events.length-1
  }
  refreshChoices()
  if(wasComplete){reset();return}
  paint(-1,true);waitClick()
 }
 function setMode(v){if(mode===v)return;stop();mode=v;refreshChoices();if(complete){reset();return}resetHeld();paint(-1,true);waitClick()}
 function exit(){
  fingers?.destroy();fingers=null
  PracticeUI.close();stop();destroyPaper();leaveSession();root.hidden=true;root.innerHTML=''
  document.body.classList.remove('studying');if(focus.builtIn)printedPage();else detail(focus.id);sync()
 }
 function originalView(){
  if(complete)return
  original=!original;destroyPaper()
  delete $('#pnMusic').dataset.preview
  paint(-1,true)
 }
 function toggleKeys(){
  showKeys=!showKeys
  $('#pnKeyToggle').setAttribute('aria-pressed',String(showKeys))
  $('#pnKeyToggle').setAttribute('aria-label',showKeys?'收起键盘':'展开键盘')
  paint(-1,true)
 }
 function repeat(){
  loop=!loop
  if(!loop)autoSpeed=false
  restartAttempt()
  $('#pnLoop').setAttribute('aria-pressed',String(loop))
 }
 new ResizeObserver(()=>{
  if(root.hidden||!events.length||complete)return
  const width=$('#pnMusic').clientWidth
  if(paper&&(paper.width!==width||paper.wide!==(width>=620||width>=480&&innerHeight<530)))destroyPaper()
  paint(-1,true)
 }).observe(root)
 function hidePlayer(){
  stop();if(!root.hidden){clickOn=false;$('#pnTempo').classList.remove('ticking');PracticeUI.close();paint()}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)hidePlayer()})
 window.addEventListener('pagehide',hidePlayer)

 const code=location.hash.match(/^#connect=([a-zA-Z0-9_-]{43})$/)?.[1]
 if(code){
  history.replaceState(null,'',location.pathname)
  if(token){sync();open()}
  else{account();login(startScan(),location.origin+'/#connect='+code)}
 }
 else if(token)sync()
 window.addEventListener('pn-screen',()=>{if(waiting||$('#pnSync'))sync()})
 return {textbook,open,account,scan,stopScan,album,photo,refresh,detail,renderList,bar,shelf:()=>shelf(),backup,importBackup,upload,sync,resolveSync,historyList,historyFile,remove,source,rename,fav,exportData,
  journalUI:true,mergeRecords:true,title:uid=>esc(read('pn.titles')[uid]||'我的曲目'),status:()=>esc(status()),
  logout(){if(confirm('断开后仍保留这台设备上的本地数据。')){disconnect();account()}},
  undoRestore(){if(confirm('还原上次替换前的记录？'))restore(read('pn.previous'))},
  choose,edit,adjust,addNote,delNote,commit,changeBar,undo,hear,cancel(){stop();detail(focus.id)},
  drillBar(j){play(true,false,j)},
  original:originalView,keys:toggleKeys,repeat,lines,tempoPanel,play,exit,toggle,switchHand,setMode,reset}
})()
