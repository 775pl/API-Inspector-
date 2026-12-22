const $ = id => document.getElementById(id)
let rows=[], selected=[], comparing=false, mode='Réponse'
function notice(msg) {
  $('notice').hidden=!msg
  $('notice').textContent=msg
}
function setRecordingStatus(on) {
  $('state').classList.toggle('live',on)
  $('state').textContent=on?'● En direct':'○ Arrêté'
  $('record').textContent=on?'Arrêter':'Démarrer'
}

let port
async function init(){
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  port=chrome.runtime.connect({name:String(tab.id)})
  port.onMessage.addListener(data=>{
    rows=data.rows
    selected=selected.map(x=>rows.find(y=>y.key===x.key)).filter(Boolean)
    if(!selected.length&&!comparing&&rows.length) selected=[rows[0]]
    setRecordingStatus(data.active)
    $('record').disabled=data.busy
    if(data.error) notice(data.error)
    render()
  })
  port.onDisconnect.addListener(()=>notice('Connexion perdue. Rouvre le popup.'))
  $('record').onclick=()=>{notice('');port.postMessage('toggle')}
}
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
    add(detail,'p','Interagis avec la page ou recharge-la pour capturer les appels XHR et Fetch. Les 150 derniers restent en mémoire pendant la session. La capture continue quand tu fermes ce popup.')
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
$('clear').onclick=()=>{selected=[];notice('');port.postMessage('clear')}
$('compare').onclick=()=>{comparing=!comparing;selected=selected.slice(0,1);render()}
render()
init()
