const $ = id => document.getElementById(id)
const target = {tabId:Number(new URLSearchParams(location.search).get('tab'))}
const api = chrome.debugger
const command = (name,args={}) => api.sendCommand(target,'Network.'+name,args)
let rows=[], selected=[], comparing=false, active=false, mode='Réponse', timer
function notice(msg) {
  $('notice').hidden=!msg
  $('notice').textContent=msg
}
function setRecordingStatus(on) {
  active=on
  $('state').textContent=on?'● En direct':'○ Arrêté'
  $('record').textContent=on?'Arrêter':'Démarrer'
}
async function toggle() {
  $('record').disabled=true
  notice('')
  try {
    if(active) {
      await api.detach(target)
      stop()
    } else {
      await api.attach(target,'1.3')
      try { await command('enable',{maxPostDataSize:1048576}) }
      catch(e) { await api.detach(target); throw e }
      setRecordingStatus(true)
    }
  } catch(e) {setRecordingStatus(false); notice('Capture impossible. Vérifie que la page est ouverte et ferme DevTools. '+e.message)}
  finally { $('record').disabled=false }
}
function stop(){
  setRecordingStatus(false)
  for(const r of rows) if(!r.done) {r.done=true;r.error='Capture interrompue'}
  render()
}
api.onDetach.addListener(source=>{if(source.tabId===target.tabId) stop()})
window.addEventListener('pagehide',()=>{if(active) api.detach(target).catch(()=>{})})
$('record').onclick=toggle
api.onEvent.addListener(async (source,event,p)=>{
  if(source.tabId!==target.tabId || !event.startsWith('Network.')) return
  const {requestId:id,timestamp:t}=p
  if(event==='Network.requestWillBeSent'){
    if(!['XHR','Fetch'].includes(p.type)) return
    const q=p.request
    const prev=rows.find(r=>r.id===id&&!r.done)
    if(prev) {prev.done=true;prev.status=p.redirectResponse?.status;prev.ms=Math.round((t-prev.start)*1000);prev.body='Redirection'}
    const r={id,start:t,url:q.url,method:q.method,headers:q.headers,payload:q.postData}
    rows.unshift(r)
    if(rows.length>150) rows.pop()
    selected=selected.filter(x=>rows.includes(x))
    if(!selected.length&&!comparing) selected=[r]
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
})
function schedule(){timer??=setTimeout(()=>{timer=null;render()},100)}
function add(parent,tag,value,cls=''){
  const el=document.createElement(tag)
  el.textContent=value
  el.className=cls
  parent.append(el)
  return el
}
const failed=r=>r.error||r.status>=400
const duration=r=>r.ms==null?'…':r.ms+' ms'
function render(){
  const list=$('list'), detail=$('detail')
  const scroll=detail.scrollTop
  const filtered=rows.filter(r=>($('errors').ariaPressed!=='true'||failed(r)) &&
    [r.method,r.url,r.status,r.error].join(' ').toLowerCase().includes($('search').value.toLowerCase()))
  $('count').textContent=filtered.length+' / '+rows.length+' appels'
  $('compare').textContent=comparing?'Quitter le diff':'Comparer'
  list.replaceChildren()
  if(!filtered.length) add(list,'p',rows.length?'Aucun résultat':'En attente de requêtes…')
  for(const r of filtered){
    const idx=selected.indexOf(r)
    const btn=add(list,'button','','row'+(idx>=0?' chosen':''))
    btn.title=r.url
    add(btn,'strong',r.method,r.method)
    add(btn,'span',r.url.split('?')[0].split('/').filter(Boolean).pop()||'/', 'name')
    add(btn,'strong',r.error?'Échec':r.status||'…',failed(r)?'bad':'ok')
    add(btn,'small',duration(r))
    add(btn,'div',(comparing&&idx>=0?(idx?'B · ':'A · '):'')+r.url)
    btn.onclick=()=>{
      if(!comparing) selected=[r]
      else if(idx>=0) selected.splice(idx,1)
      else selected=[...selected.slice(0,1),r]
      detail.scrollTop=0
      render()
    }
  }
  detail.replaceChildren()
  const [r,b]=selected
  if(comparing){
    add(detail,'h2','Comparer deux appels')
    for(const [label,x] of [['A',r],['B',b]]) add(detail,'p',label+'  ·  '+(x?x.method+' '+x.url:'Sélectionne un appel dans la liste'))
    if(b){
      add(detail,'strong','− A   /   + B')
      const lines=diff(r,b)
      const block=add(detail,'pre','')
      if(lines.length>3000) block.textContent=lines.join('\n')
      else for(const line of lines) add(block,'div',line,line.startsWith('-')?'bad':line.startsWith('+')?'ok':'')
      if(!lines.length) block.textContent='Aucune différence'
    }
  }else if(!r){
    add(detail,'h2','Inspecter les appels API')
    add(detail,'p','Interagis avec la page ou recharge-la pour capturer les appels XHR et Fetch. Les 150 derniers restent en mémoire jusqu’à la fermeture de cette fenêtre.')
  }else{
    const top=add(detail,'section','')
    add(top,'b',r.method+'   '+(r.status||r.error||'…')+'   ·   '+duration(r),failed(r)?'bad':'ok')
    const copy=add(top,'button','Copier pour Postman','primary')
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(curl(r));notice('cURL copié. Colle-le dans Import de Postman. Attention aux jetons et données sensibles.')}
      catch{notice('Copie impossible. Sélectionne le texte dans cURL.')}
    }
    add(detail,'h3',r.url)
    if(r.error) add(detail,'p',r.error,'bad')
    if(r.missing) add(detail,'p','Payload indisponible, export incomplet.','bad')
    const tabs=add(detail,'nav','')
    for(const name of ['Réponse','Payload','Headers','cURL']){
      add(tabs,'button',name,name===mode?'chosen':'').onclick=()=>{mode=name;render()}
    }
    const value=mode==='Réponse'?pretty(r.body??(r.done?'': 'En attente…')) :
      mode==='Payload'?pretty(r.payload):mode==='Headers'?
      'REQUÊTE\n'+pretty(r.headers)+'\n\nRÉPONSE\n'+pretty(r.responseHeaders||{}):curl(r)
    add(detail,'pre',value||'Corps vide')
  }
  detail.scrollTop=scroll
}
$('search').oninput=render
$('errors').onclick=()=>{$('errors').ariaPressed=String($('errors').ariaPressed!=='true');render()}
$('clear').onclick=()=>{rows=[];selected=[];notice('');render()}
$('compare').onclick=()=>{comparing=!comparing;selected=selected.slice(0,1);render()}
render()
toggle()
