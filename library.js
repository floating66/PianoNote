/* Private music library. All original documents are fetched with authentication. */
const Library=(()=>{
 let apiBase=localStorage.getItem('pn.api')||new URL('/api/',location.origin).href
 const keys=['piano.practice.v1','piano.insights.1','piano.drills.2','pn.progress','pn.titles']
 const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 const read=(k,d={})=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
 const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v))
 const tag=(s='')=>'<span class="pnSub">'+esc(s)+'</span>'
 const btn=(label,act,cls='',attrs='')=>'<button type="button" class="'+cls+'" '+attrs+' onclick="Library.'+act+'">'+label+'</button>'
 const backBtn=(act,label='返回')=>btn('‹ '+label,act,'pnBack')
 const icons={add:'M12 5v14M5 12h14',cloud:'M7 18H6a5 5 0 010-10 7 7 0 0113 1 4.5 4.5 0 010 9h-2M12 20V10m-4 4 4-4 4 4',file:'M6 2h8l5 5v15H5V2h1m8 0v6h5m-7 9v-6l4-1m-4 7a2 1.6 0 1 1-4 0 2 1.6 0 1 1 4 0',star:'M12 3l3 6 6 .8-4.6 4.6 1.2 6.3-5.6-3-5.6 3 1.2-6.3L3 9.8 9 9z'}
 const icon=i=>'<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round">'+('<path d="'+icons[i]+'"/>')+'</svg>'
 let token=localStorage.getItem('pn.key')||'',list=[],filter=1,focus=null,poll,dbp,onlineMsg='',dirty=false,committing=false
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
 function cover(s){return '<span class="pnCover">'+icon('file')+'<small>'+esc(s.src.slice(1).toUpperCase())+'</small></span>'}
 function renderList(){
  if(!$('#pnList'))return
  const keyword=$('#pnSearch').value.trim().toLowerCase()
  const rows=list.filter(s=>(filter!==2||s.favorite)&&(s.title+' '+s.category).toLowerCase().includes(keyword))
  $('#pnList').innerHTML=rows.map(s=>{
   const p=progress()[s.id],state=s.status==='ready'?(s.dirty?'待同步 · ':s.checked?'已校对 · ':'待校对 · ')+(s.count||0)+' 小节'+(p?.done?' · 已练完':p?' · 练至 '+(p.bar+1):''):s.info
   return '<div class="pnRow"><button class="pnPiece" onclick="Library.detail(\''+s.id+'\')">'+cover(s)+'<span><b>'+esc(s.title)+'</b>'+tag((s.category?s.category+' · ':'')+state)+'</span></button>'+(s.status==='ready'?btn(icon('star'),"fav('"+s.id+"')",s.favorite?'pnStar filled':'pnStar','aria-label="切换收藏"'):'')+'</div>'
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
  if(!navigator.onLine){note('离线练习 · 仅显示已缓存的乐谱');renderList();return}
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
   note(rows.some(r=>r.dirty)?'有离线修改，打开曲目确认同步状态':'')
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
 function restore(d){
  if(!d||!keys.every(k=>k in d&&(!d[k]||typeof d[k]==='object')))throw Error('无法识别这份备份')
  save('pn.previous',data())
  for(const k of keys)if(d[k]!=null)save(k,d[k]);else localStorage.removeItem(k)
  localStorage.removeItem('pn.pending')
  location.reload()
 }
 function disconnect(){
  localStorage.removeItem('pn.key');localStorage.removeItem('pn.api')
  token='';apiBase=new URL('/api/',location.origin).href;onlineMsg=''
 }
 function account(){
  view(backBtn('shelf()','教材')+'<div class="pnCard"><h3>'+icon('cloud')+(!token?' 我的曲库':' 个人同步')+'</h3>'+(!token?
   '<div id="pnLogin"><p>首次登录请扫描电脑上的私人二维码。以后在这里打开曲库就能直接练习。</p>'+
   '<div id="pnCamera" hidden><video muted playsinline autoplay></video>'+btn('取消扫码','stopScan()','pnLink')+'</div>'+
   btn('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8V4a1 1 0 0 1 1-1h4m8 0h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4M3 12h18"/></svg> 扫码登录','scan()','pnPrimary')+
   btn('从相册选择','album()','pnLink')+'<input hidden id="pnPhoto" type="file" accept="image/*" onchange="Library.photo(this)">'+
   tag('仅在本机识别。二维码可用于登录，请勿分享。')+'</div>':
   '<p>已连接私人曲库。练习记录、错题和进度会自动备份。若两台设备都有更新，请手动选择版本。</p>'+btn('查看我的曲库','open()','pnPrimary')+btn('立即备份本机记录','sync(true)','pnLink')+btn('从云端恢复记录','pull()','pnLink'))+
   '<div id="pnMsg" role="status"></div></div><div class="pnCard"><h3>本机练习记录</h3>'+btn('导出记录备份','backup()','pnLink')+'<label class="pnLink">导入记录备份<input hidden type="file" accept=".json" onchange="Library.importBackup(this)"></label>'+
   (read('pn.previous',null)?btn('还原上一次替换前的记录','undoRestore()','pnLink'):'')+'</div>'+(token?btn('断开此设备','logout()','pnLink'):''))
  note(onlineMsg)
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
   const local=Object.values(data()).some(o=>o&&Object.keys(o).length)
   if(snap.revision&&!local){
    localStorage.setItem('pn.rev',snap.revision)
    sessionStorage.setItem('pn.afterLogin','1')
    restore(snap.data);return
   }
   if(snap.revision&&snap.revision!==rev()){onlineMsg='云端已有记录，请选择恢复或备份本机记录';account();return}
   if(!snap.revision&&local)dirty=true
   await open();sync()
  }catch(e){
   if(token){account();note('登录成功，记录恢复失败，请手动恢复。')}
   else failScan(s,e.message)
  }
 }

 async function sync(force=false){
  if(!token||committing||!navigator.onLine)return
  const d=data(),raw=JSON.stringify(d)
  if(!Object.values(d).some(Boolean)||(!force&&!localStorage.getItem('pn.pending')&&!dirty))return
  committing=true
  try{
   let revision=rev()
   if(force){
    const snap=await api('records')
    if(snap.revision!==revision&&!confirm('云端有新记录。用这台设备的记录替换它们？'))return
    revision=snap.revision
   }
   const r=await api('records','PUT',{revision,data:d})
   localStorage.setItem('pn.rev',r.revision)
   if(raw===JSON.stringify(data())){dirty=false;localStorage.removeItem('pn.pending')}
   onlineMsg='已备份 · '+new Date(r.changed).toLocaleString('zh-CN')
  }catch(e){onlineMsg=e.message;if(e.status===409)dirty=false}
  finally{committing=false;if($('#pnMsg')&&!$('#pnList'))note(onlineMsg);const flag=$('#pnSync');if(flag)flag.textContent=onlineMsg}
 }
 async function pull(){
  try{const snap=await api('records')
   if(!snap.revision)return note('还没有云端记录')
   if(confirm('恢复 '+new Date(snap.changed).toLocaleString('zh-CN')+' 的记录？当前记录将保留一份本地副本。')){localStorage.setItem('pn.rev',snap.revision);restore(snap.data)}
  }catch(e){note(e.message)}
 }
 async function importBackup(input){
  try{const d=JSON.parse(await input.files[0].text());if(d.PianoNote!==1)throw Error()
   if(confirm('使用导入的记录替换当前记录？'))restore(d.data)
  }catch{note('请选择 PianoNote 导出的记录备份')}
 }
 let prevState=JSON.stringify(data())
 setInterval(()=>{if(!token)return;let now=JSON.stringify(data())
  if(now!==prevState){prevState=now;dirty=true;localStorage.setItem('pn.pending','1');sync()}
 },9000)
 window.addEventListener('online',()=>{sync();if($('#pnList'))refresh()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&token&&prevState!==JSON.stringify(data())){dirty=true;localStorage.setItem('pn.pending','1');sync()}})
 function upload(){
  if(!token)return account()
  view(backBtn('open()','我的曲库')+'<form id="pnImport" class="pnCard"><h3>导入乐谱</h3><label class="pnDrop">'+icon('file')+'<b id="pnFilename">选择 PDF、图片或电子谱</b>'+tag('可多选照片 · 总计最多 30 MB')+'<input type="file" name="files" accept=".pdf,.jpg,.jpeg,.png,.webp,.mxl,.musicxml,.xml" multiple required></label><label>曲名<input name="title" required maxlength="90" placeholder="输入曲名"></label><label>分类<input name="category" maxlength="32" placeholder="可选，如自选曲"></label><label>识别页码<input name="pages" placeholder="默认全部，例 1-3,5"></label><p>一次最多 12 页。拍照请尽量拍正、留全谱号。照片按选择顺序合并。原件会保存到你的私人曲库。</p><div id="pnMsg"></div><button class="pnPrimary">上传并识谱</button></form>')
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
 async function detail(id){
  const s=focus=await cache(id)||list.find(x=>x.id===id)
  if(!s)return open()
  const d=s.data,p=progress()[s.id],a=d?.bars||[],issues=a.map((x,i)=>x.len>x.beats*1920/x.unit?i+1:0).filter(Boolean)
  view(backBtn('open('+filter+')','曲库')+'<div class="pnCard"><div class="pnHeading">'+cover(s)+'<span><b>'+esc(s.title)+'</b>'+tag(d?a.length+' 小节 · '+(d.checked?'已校对':'识别结果待校对'):s.info)+'</span></div>'+
   (!d?'<p>识别完成后可在曲库中打开。你可以离开此页。</p>':
   (d.missed.length?'<p class="pnWarn">未能识别第 '+d.missed.join('、')+' 页，跟练将跳过这些页。</p>':'')+
   (a.some(x=>x.estimated)&&!d.checked?'<p class="pnWarn">已按原谱定位音符，时值为估算。请核对三连音、延音及左右手。</p>':'')+
   (issues.length?'<p class="pnWarn">有 '+issues.length+' 个小节时值偏长，请对照原谱。'+btn('定位第 '+issues[0]+' 小节','edit('+(issues[0]-1)+')')+'</p>':'')+
   (p?.errors&&Object.keys(p.errors).length?'<p>易错小节 · '+Object.entries(p.errors).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([i,n])=>btn('第 '+(Number(i)+1)+' 节 ('+Number(n)+')','drillBar('+Number(i)+')')).join('　')+'</p>':'')+
   (s.dirty?'<p class="pnWarn">本地修改尚未同步</p>':'')+
   btn(p&&!p.done?'继续练习 · 第 '+(p.bar+1)+' 小节':'开始跟练','play()','pnPrimary')+
   btn('原谱与校对','edit(0)','pnLink')+btn('曲名与分类','rename()','pnLink'))+'</div>'+
   (d?'<div class="pnCard"><h3>跟练设置</h3><div class="pnPair"><label>起始小节<input id="fromBar" type="number" min="1" max="'+a.length+'" value="1"></label><label>结束小节<input id="toBar" type="number" min="1" max="'+a.length+'" value="'+a.length+'"></label></div><label class="pnCheck"><input id="pnRepeat" type="checkbox"> 循环选段</label><div class="pnPair">'+btn('练习选段','play(true)','pnLink')+btn('试听选段','play(true,true)','pnLink')+'</div></div>':'')+
   '<div id="pnMsg"></div>'+(d?btn('导出可编辑乐谱数据','exportData()','pnLink')+Array.from({length:d.sources},(_,i)=>btn('下载原件'+(d.sources>1?' '+(i+1):''),'source('+i+')','pnLink')).join(''):'')+
   (s.status!=='working'?btn('删除乐谱','remove()','pnLink pnRed'):''))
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
  const W=Math.max(340,beats.length*39+78), x=t=>76+(beats.indexOf(t)+.1)*(W-82)/Math.max(1,beats.length)
  let g='<svg class="pnStaff" viewBox="0 0 '+W+' 211" style="min-width:'+W+'px" xmlns="http://www.w3.org/2000/svg">'
  for(let h=0;h<2;h++){
   const y=36+100*h
   for(let z=0;z<5;z++)g+='<path stroke="#8892a5" stroke-width=".8" d="M7 '+(y+8*z)+'H'+(W-6)+'"/>'
   g+='<text font-size="35" x="10" y="'+(y+(b.clefs[h]==='F'?25:31))+'">'+(b.clefs[h]==='F'?'𝄢':'𝄞')+'</text>'
   for(const [k,v] of [b.beats,b.unit].entries())g+='<text x="41" font-size="15" font-weight="600" y="'+(y+14+k*16)+'">'+v+'</text>'
  }
  g+='<path d="M7 36v132 M'+(W-6)+' 36v132" stroke="#384353"/>'
  if(active>=0)g+='<rect class="pnCursor" x="'+(x(active)-16)+'" width="31" y="8" height="189" fill="#e5f1ff" opacity=".74" rx="5"/>'
  b.notes.forEach((v,i)=>{
   const sharp=!whites.includes(v.n%12),nat=v.n+(sharp?(v.flat?1:-1):0)
   const pos=Math.floor(nat/12)*7+whites.indexOf(nat%12)-(b.clefs[v.h]==='F'?25:37)
   const y=68+100*v.h-pos*4,X=x(v.t)
   const color=editing?(selected===i?'#007aff':'#172033'):hand!==2&&hand!==v.h?'#b8c2d2':v.t<active||v.t===active&&done.has(v.n)?'#129868':v.t===active?(bad>=0?'#e64247':'#007aff'):'#182032'
   const dir=pos>=4?1:-1
   g+='<g '+(editing?'data-edit="'+i+'"':'data-jump="'+j+','+v.t+'"')+' transform="translate('+X+' '+y+')" fill="'+color+'" stroke="'+color+'">'
   for(let q=pos<0?-2:10;pos<0?q>=pos:q<=pos;q+=pos<0?-2:2)g+='<path d="M-9 '+((pos-q)*4)+'h18"/>'
   if(sharp)g+='<text stroke="none" font-size="15" x="-16" y="5">'+(v.flat?'♭':'♯')+'</text>'
   if(v.tie)g+='<path d="M-19 4q8 9 15 2" fill="none"/>'
   if(v.d<1920){
    g+='<path d="M'+(-dir*5)+' 0v'+(dir*23)+'" stroke-width="1.2"/>'
    for(let a=0;v.d<=240/(2**a)&&a<3;a++)g+='<path d="M'+(-dir*5)+' '+(dir*(23-4*a))+'q9 '+(-dir*4)+' 6 '+(-dir*11)+'" fill="none" stroke-width="1.7"/>'
   }
   g+='<ellipse rx="5.3" ry="3.5" transform="rotate(-18)" '+(v.d>=960?'fill="white" stroke-width="1.9"':'')+'/>'
   if([180,360,720,1440].includes(v.d))g+='<circle cx="9" cy="-2" r="1"/>'
   g+='<rect x="-10" y="-4" width="20" height="8" fill="transparent" stroke="none"/></g>'
  })
  if(!b.notes.length)g+='<text x="130" y="92">休止</text>'
  return g+'</svg>'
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
  (focus.data.pages.length?'<details open class="pnOriginal"><summary>原谱对照 · 点击图片放大</summary><div><img id="pnPhoto" alt="乐谱原件" onclick="this.classList.toggle(\'zoom\')"></div></details>':'')+
  '<div id="pnEditor"></div><label class="pnCheck"><input id="pnReviewed" type="checkbox" '+(focus.data.checked?'checked':'')+'> 已核对这首曲子的识别结果</label>')
  changeBar(i)
 }
 function changeBar(i){barNo=Math.max(0,Math.min(focus.data.bars.length-1,i));selected=0;editor();preview(section().page)}
 function editor(){
  const b=section(),v=b.notes[selected]
  $('#pnEditor').innerHTML='<div class="pnSpread">'+btn('‹ 上一节','changeBar('+(barNo-1)+')')+'<select aria-label="选择小节" onchange="Library.changeBar(+this.value)">'+focus.data.bars.map((bar,i)=>'<option value="'+i+'" '+(i===barNo?'selected':'')+'>第 '+(i+1)+' 小节 · P'+bar.page+'</option>').join('')+'</select>'+btn('下一节 ›','changeBar('+(barNo+1)+')')+'</div>'+
  (b.len>b.beats*1920/b.unit?tag('时值偏长，请核对起拍和时长'):'')+'<div class="pnSheet">'+notation(b,barNo,-1,new Set(),-1,2,true)+'</div><div class="pnNoteList">'+b.notes.map((a,i)=>btn((a.h?'左 ':'右 ')+nameOf(a.n),'choose('+i+')',i===selected?'current':'')).join('')+'</div>'+
  (v?'<div class="pnPair"><label>音高<select onchange="Library.adjust(\'n\',+this.value)">'+keyOptions(v.n)+'</select></label><label>声部<select onchange="Library.adjust(\'h\',+this.value)"><option value="0">右手</option><option value="1" '+(v.h?'selected':'')+'>左手</option></select></label></div><div class="pnPair">'+['t','d'].map((k,i)=>'<label>'+(i?'时长':'起拍（从 1 开始）')+'<input type="number" step="any" value="'+Number((v[k]/480+1-i).toFixed(4))+'" onchange="Library.adjust(\''+k+'\',Math.round((+this.value-'+(1-i)+')*480))"></label>').join('')+'</div><label class="pnCheck"><input type="checkbox" '+(v.tie?'checked':'')+' onchange="Library.adjust(\'tie\',this.checked)"> 延续前音，不重复按键</label>':'')+
  '<div class="pnSpread">'+btn('＋ 加音','addNote()')+btn('删音','delNote()','pnRed')+btn('撤销','undo()')+btn('听本节','hear()')+'</div>'+tag('时值单位为四分音符，三连音可输入 0.3333。')
  $('#pnEditor .pnSheet').onclick=e=>{const el=e.target.closest('[data-edit]');if(el)choose(+el.dataset.edit)}
  const c=$('#pnEditor .current');if(c)c.parentNode.scrollLeft=c.offsetLeft-c.parentNode.offsetLeft-70
  const node=$('[data-edit="'+selected+'"]');if(node)node.closest('.pnSheet').scrollLeft=node.transform.baseVal[0].matrix.e-165
 }
 function choose(i){selected=i;soundNote(section().notes[i].n);editor()}
 function stash(){editHistory.push([barNo,selected,JSON.stringify(section())]);if(editHistory.length>80)editHistory.shift()}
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
 let original=false,bitmap=null,bitmapKey='',loading=null
 async function drawPage(ev){
  const bar=focus.data.bars[ev.bar],k=focus.id+'/'+bar.page
  const canvas=$('#pnCanvas');if(!canvas)return
  if(k!==bitmapKey){
   bitmapKey=k
   loading=(async()=>{
    let file=await cache(k)
    if(!file){file=await api('pieces/'+focus.id+'/preview/'+bar.page,'GET',null,true);await cache(k,file)}
    const image=new Image(),url=URL.createObjectURL(file)
    try{image.src=url;await image.decode();return image}finally{URL.revokeObjectURL(url)}
   })()
  }
  try{bitmap=await loading}catch{bitmapKey='';if(canvas.isConnected)canvas.replaceWith('请联网加载这一页原谱');return}
  if(!canvas.isConnected)return
  const w=canvas.width=bitmap.naturalWidth,h=canvas.height=bitmap.naturalHeight,c=canvas.getContext('2d')
  c.drawImage(bitmap,0,0)
  if(!bar.box)return
  const [l,t,r,b]=bar.box
  c.fillStyle='rgba(0,122,255,.1)';c.fillRect(l*w,t*h,(r-l)*w,(b-t)*h)
  const cur=bar.notes.find(n=>n.t===ev.t)?.x
  if(cur){c.fillStyle='rgba(0,110,255,.35)';c.fillRect(cur*w-11,t*h,22,(b-t)*h)}
  const s=canvas.parentElement
  s.scrollTop=(t+b)*canvas.clientHeight/2-s.clientHeight/2
  s.scrollLeft=(cur||(l+r)/2)*canvas.clientWidth-s.clientWidth/2
 }
 const root=document.createElement('div');root.id='pnStage';root.className='pn';document.body.appendChild(root);root.hidden=true
 const stop=()=>{timers.forEach(clearTimeout);timers=[];running=false}
 function hear(){stop();unlock();for(const v of section().notes)if(!v.tie)timers.push(setTimeout(()=>soundNote(v.n),v.t*125/focus.data.tempo))}
 function unlock(){try{ctx??=new (window.AudioContext||window.webkitAudioContext)();ctx.resume()}catch{}}
 function build(){
  events=[];let base=0
  for(let j=low;j<=high;j++){
   const b=focus.data.bars[j],map=new Map()
   for(const v of b.notes)if((hand===2||hand===v.h)&&(!v.tie||(j===low&&v.t===0))){
    if(!map.has(v.t))map.set(v.t,new Set())
    map.get(v.t).add(v.n)
   }
   for(const [t,ns] of [...map].sort((a,b)=>a[0]-b[0]))events.push({bar:j,t,ns:[...ns].sort((a,b)=>a-b),tick:base+t})
   base+=b.len
  }
  events.end=base
 }
 function rememberPosition(done=false){
  if(mode==='demo')return
  const obj=progress(),ev=events[at]||events[events.length-1];if(!ev)return
  obj[focus.id]={bar:ev.bar,t:ev.t,hand,speed,done,when:Date.now(),errors:obj[focus.id]?.errors||{}}
  save('pn.progress',obj)
 }
 function play(range=false,demo=false){
  const p=progress()[focus.id]
  low=range?+$('#fromBar').value-1:0;high=range?+$('#toBar').value-1:focus.data.bars.length-1
  if(!Number.isInteger(low)||!Number.isInteger(high)||low<0||high>=focus.data.bars.length||high<low)return note('请检查起止小节')
  original=false;mode=demo?'demo':'wait';loop=range&&$('#pnRepeat').checked;hand=range?2:p?.hand??2
  speed=p?.speed||focus.data.tempo;build()
  if(!events.length)return note('这段没有可练习的音符')
  stop();if(run)togglePlay();leaveSession();begin('lib:'+focus.id)
  complete=false;held.clear();fails=total=at=0
  if(!range&&p&&!p.done)at=Math.max(0,events.findIndex(x=>x.bar===p.bar&&x.t===p.t))
  document.body.classList.add('studying');root.hidden=false
  root.innerHTML='<div class="pnTop"><div class="pnSpread">'+btn('‹ 曲库','exit()','pnBack')+'<b>'+esc(focus.title)+'</b>'+(focus.data.pages.length?btn('原谱','original()','pnBack','id="pnOriginal"'):'')+btn('重练','reset()','pnBack')+'</div>'+
  '<div class="pnControls"><select id="pnHand" aria-label="声部" onchange="Library.switchHand(+this.value)">'+['右手','左手','双手'].map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')+'</select><select id="pnMode" aria-label="模式" onchange="Library.setMode(this.value)"><option value="wait">等待</option><option value="tempo">节奏</option><option value="demo">示范</option></select>'+
  '<span>'+btn('−','bpm(-5)')+'<b id="pnBPM"></b>'+btn('＋','bpm(5)')+'</span>'+btn('播放','toggle()','','id="pnStart"')+'</div><div class="pnLine"><i id="pnFill"></i></div></div>'+
  '<div id="pnMusic"></div><div class="pnDock"><div class="pnSpread"><span id="pnPrompt"></span><small id="pnCount"></small></div><div id="pnKeys">'+tones.map(n=>'<button data-pitch="'+n+'" class="'+(whites.includes(n%12)?'ivory':'ebony')+'" aria-label="'+nameOf(n)+'">'+nameOf(n)+'</button>').join('')+'</div></div>'
  $('#pnHand').value=hand;$('#pnMode').value=mode;$('#pnBPM').textContent=speed
  const k=$('#pnKeys')
  k.onpointerup=e=>{const t=e.target.closest('[data-pitch]');if(t)hit(+t.dataset.pitch)}
  k.onclick=e=>{const t=e.target.closest('[data-pitch]');if(e.detail===0&&t)hit(+t.dataset.pitch)}
  $('#pnMusic').onclick=e=>{
   const target=e.target.closest('[data-jump],[data-bar]');if(!target)return
   const [j,t]=(target.dataset.jump||target.dataset.bar+',0').split(',').map(Number)
   const next=events.findIndex(v=>v.bar>j||(v.bar===j&&v.t>=t))
   if(next!==-1){stop();at=next;held.clear();complete=false;paint()}
  }
  paint();if(demo)toggle()
 }
 function paint(bad=-1){
  const ev=events[at],a=focus.data.bars,k=$('#pnKeys'),prompt=$('#pnPrompt'),panel=$('#pnMusic')
  $('#pnStart').textContent=mode==='wait'?'听音':running?'暂停':'开始'
  $('#pnFill').style.width=100*(complete?1:at/events.length)+'%'
  $('#pnCount').textContent=(complete?'完成':(ev.bar+1)+' / '+a.length+' 节')+(total?' · '+pct(total-fails,total):'')
  if(complete){
   panel.innerHTML='<div class="pnEmpty"><b>'+(mode==='demo'?'示范结束':'练习完成')+'</b>'+tag(total?'正确 '+(total-fails)+' / '+total+' 次':'已到选段结尾')+btn('再来一次','reset()','pnPrimary')+'</div>';prompt.textContent='';k.hidden=true;return
  }
  k.hidden=false
  const ns=ev.ns.filter(n=>!held.has(n))
  prompt.className=bad>=0?'pnRed':''
  prompt.textContent=(bad>=0?'弹了 '+nameOf(bad)+'，还需 ':mode==='demo'?'示范 · ':'请弹 ')+ns.map(nameOf).join(' + ')
  panel.innerHTML=original?'<div class="pnPaper"><canvas id="pnCanvas"></canvas></div>':[ev.bar,ev.bar+1].filter(j=>j<=high).map(j=>'<div class="pnMeasure" data-bar="'+j+'"><div class="pnSpread"><small>'+(j+1)+' · '+(j===ev.bar?'当前小节':'下一小节')+'</small>'+tag('原谱 P'+a[j].page)+'</div><div class="pnSheet">'+notation(a[j],j,j===ev.bar?ev.t:-1,held,bad,hand)+'</div></div>').join('')
  if(original)drawPage(ev);panel.scrollTop=0
  const cursor=$('.pnCursor');if(cursor){const s=cursor.closest('.pnSheet');s.scrollLeft=+cursor.getAttribute('x')-s.clientWidth*.4}
  for(const el of k.children){
   const n=+el.dataset.pitch
   el.classList.toggle('need',ns.includes(n));el.classList.toggle('wrong',n===bad);el.classList.toggle('got',held.has(n))
  }
  if(ns.length){
   const x=n=>k.querySelector('[data-pitch="'+n+'"]').offsetLeft
   const start=x(ns[0]),end=x(ns.at(-1)),w=k.clientWidth
   k.scrollLeft=end-start>w-36?start-8:(start+end-w+35)/2
  }
 }
 function advance(){
  at++;held.clear()
  if(at>=events.length){
   if(loop){at=0;if(running){stop();toggle()}}
   else{stop();complete=true;leaveSession()}
  }
  rememberPosition(complete);paint()
 }
 function grade(good){
  total++;if(!good){fails++;const obj=progress(),ev=events[at];if(obj[focus.id]){const x=obj[focus.id].errors;x[ev.bar]=(x[ev.bar]||0)+1;save('pn.progress',obj)}}
  logAnswer(good)
 }
 function hit(n){
  if(complete||mode==='demo')return
  soundNote(n)
  if(mode==='tempo'&&!running||held.has(n))return
  const correct=events[at].ns.includes(n)
  rememberPosition();grade(correct)
  if(!correct){paint(n);return}
  held.add(n)
  if(held.size===events[at].ns.length&&mode==='wait')advance();else paint()
 }
 function toggle(){
  if(complete)reset()
  if(running){stop();paint();return}
  unlock()
  if(mode==='wait'){events[at].ns.forEach(n=>soundNote(n));return}
  running=true
  function next(){
   if(!running)return
   const e=events[at],time=((events[at+1]?.tick??events.end)-e.tick)*125/speed
   if(mode==='demo')e.ns.forEach(n=>soundNote(n))
   paint()
   timers.push(setTimeout(()=>{
    if(mode==='tempo'){rememberPosition();for(const n of e.ns)if(!held.has(n))grade(false)}
    const restart=loop&&at===events.length-1
    advance();if(!restart&&running)next()
   },Math.max(32,time)))
  }
  next()
 }
 function reset(){stop();complete=false;at=fails=total=0;held.clear();leaveSession();begin('lib:'+focus.id);paint()}
 function switchHand(n){const old=hand;hand=n;build();if(!events.length){hand=old;$('#pnHand').value=old;build();alert('这一声部没有音符')}reset()}
 function setMode(v){stop();mode=v;if(complete)reset();held.clear();paint()}
 function exit(){stop();bitmap=null;loading=null;bitmapKey='';leaveSession();root.hidden=true;root.innerHTML='';document.body.classList.remove('studying');detail(focus.id);dirty=true;sync()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();if(!root.hidden)paint()}})
 const code=location.hash.match(/^#connect=([a-zA-Z0-9_-]{43})$/)?.[1]
 if(code){
  history.replaceState(null,'',location.pathname)
  if(token)open()
  else{account();login(startScan(),location.origin+'/#connect='+code)}
 }
 else if(token&&sessionStorage.getItem('pn.afterLogin')){
  sessionStorage.removeItem('pn.afterLogin')
  open()
 }
 else if(token&&localStorage.getItem('pn.pending'))sync()
 return {open,account,scan,stopScan,album,photo,refresh,detail,renderList,bar,shelf:()=>shelf(),backup,importBackup,upload,sync,pull,remove,source,rename,fav,exportData,
  title:uid=>esc(read('pn.titles')[uid]||'我的曲目'),status:()=>esc(onlineMsg||(token?'已关联私人曲库':'个人同步与备份')),
  logout(){if(confirm('断开后仍保留这台设备上的本地数据。')){disconnect();account()}},
  undoRestore(){if(confirm('还原上次替换前的记录？'))restore(read('pn.previous'))},
  choose,edit,adjust,addNote,delNote,commit,changeBar,undo,hear,cancel(){stop();detail(focus.id)},
  drillBar(j){$('#fromBar').value=$('#toBar').value=j+1;$('#pnRepeat').checked=true;play(true)},
  original(){if(!complete){original=!original;$("#pnOriginal").textContent=original?"跟练谱":"原谱";paint()}},play,exit,toggle,switchHand,setMode,reset,bpm(d){speed=Math.max(30,Math.min(220,speed+d));$('#pnBPM').textContent=speed}}
})()
