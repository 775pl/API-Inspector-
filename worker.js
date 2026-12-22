const sessions=new Map()
const api=chrome.debugger
chrome.runtime.onConnect.addListener(port=>{
  const tabId=Number(port.name)
  if(!Number.isInteger(tabId)) return
  let session=sessions.get(tabId)
  if(!session){
    session=createSession(tabId)
    sessions.set(tabId,session)
    session.toggle()
  }
  session.connect(port)
})
api.onEvent.addListener((source,event,p)=>sessions.get(source.tabId)?.receive(source,event,p))
api.onDetach.addListener(source=>sessions.get(source.tabId)?.stop())
chrome.tabs.onRemoved.addListener(id=>sessions.delete(id))

function createSession(tabId){
const target={tabId}
const ports=new Set()
let active=false,busy=false,rows=[],serial=0,timer,error=''
const command=(name,args)=>api.sendCommand(target,'Network.'+name,args)
function publish(){
  for(const port of ports){
    try{port.postMessage({rows,active,busy,error})}catch{ports.delete(port)}
  }
}
function schedule(){
  if(ports.size) timer??=setTimeout(()=>{timer=null;publish()},120)
}
function connect(port){
  ports.add(port)
  port.onDisconnect.addListener(()=>ports.delete(port))
  port.onMessage.addListener(action=>{
    if(action==='toggle') toggle()
    if(action==='clear'){rows=[];publish()}
  })
  publish()
}
function badge(){
  chrome.action.setBadgeText({tabId,text:active?'ON':''}).catch(()=>{})
}
function stop(){
  active=false
  for(const r of rows) if(!r.done){r.done=true;r.error='Capture interrompue'}
  badge()
  publish()
}
async function toggle(){
  if(busy)return
  busy=true
  error=''
  publish()
  try{
    if(active){await api.detach(target);stop()}
    else{
      await api.attach(target,'1.3')
      try{await command('enable',{maxPostDataSize:1048576})}
      catch(e){await api.detach(target);throw e}
      active=true
    }
  }catch(e){error='Capture impossible sur cet onglet. '+e.message}
  finally{busy=false;badge();publish()}
}
async function receive(source,event,p){
  if(source.tabId!==target.tabId || !event.startsWith('Network.')) return
  const {requestId:id,timestamp:t}=p
  if(event==='Network.requestWillBeSent'){
    if(!['XHR','Fetch'].includes(p.type)) return
    const q=p.request
    const prev=rows.find(r=>r.id===id&&!r.done)
    if(prev) {prev.done=true;prev.status=p.redirectResponse?.status;prev.ms=Math.round((t-prev.start)*1000);prev.body='Redirection'}
    const r={key:++serial,id,start:t,url:q.url,method:q.method,headers:q.headers,payload:q.postData}
    rows.unshift(r)
    if(rows.length>150) rows.pop()
    schedule()
    if(q.hasPostData && q.postData==null) {
      try {r.payload=(await command('getRequestPostData',{requestId:id})).postData}
      catch {r.missing=true}
      schedule()
    }
    return
  }
  if(!['Network.responseReceived','Network.loadingFinished','Network.loadingFailed'].includes(event)) return
  const r=rows.find(x=>x.id===id&&!x.done)
  if(!r) return
  if(p.response){
    r.status=p.response.status
    r.responseHeaders=p.response.headers
    if(p.response.requestHeaders) r.headers=p.response.requestHeaders
  }else{
    r.ms=Math.round((t-r.start)*1000)
    r.done=true
    if(p.errorText) r.error=p.errorText
    else try {
      const result=await command('getResponseBody',{requestId:id})
      r.body=result.base64Encoded?'Contenu encodé en base64 : '+result.body:result.body
    } catch {r.body='Corps de réponse indisponible'}
  }
  schedule()
}
return {connect,toggle,receive,stop}
}
