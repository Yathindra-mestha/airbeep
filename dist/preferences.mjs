import {hub} from './hub.mjs'
import {soundStudio} from './sound-studio.mjs'
const colours={Orange:'#ff821f',White:'#ededed',Pink:'#ff70ac',Cyan:'#2ee4d7',Purple:'#b996ff',Green:'#58de8b'}
export function preferences($){
  const status=$('storageState')
  function read(key){
    try{return localStorage.getItem('airbeep.'+key)}catch{return null}
  }
  function write(key,value){
    try{
      if(value===null)localStorage.removeItem('airbeep.'+key)
      else localStorage.setItem('airbeep.'+key,value)
      return true
    }catch{
      status.textContent='This browser could not update local storage.'
      return false
    }
  }
  const enabled=()=>read('remember')==='on'
  function items(){
    if(!enabled())return []
    try{
      const data=JSON.parse(read('entries')||'[]')
      return data.filter(v=>v&&typeof v.text==='string'&&typeof v.date==='number'&&['Sent','Received'].includes(v.kind)).slice(0,20)
    }catch{return []}
  }
  function save(kind,text){
    if(enabled())write('entries',JSON.stringify([{kind,text,date:Date.now()},...items()].slice(0,20)))
  }
  function updateLog(){
    const rows=items()
    $('entries').replaceChildren()
    $('clear').hidden=!rows.length
    if(!rows.length)$('entries').textContent='No saved messages.'
    for(const row of rows){
      const item=document.createElement('article'),label=document.createElement('small'),body=document.createElement('div')
      label.textContent=row.kind+' · '+new Date(row.date).toLocaleString()
      body.dir='auto'
      body.textContent=row.text
      item.append(label,body)
      $('entries').append(item)
    }
  }
  function syncHistory(){
    $('remember').checked=enabled()
    $('history').hidden=!enabled()
    if($('log').open)updateLog()
  }
  syncHistory()
  $('remember').onchange=()=>{
    if(!$('remember').checked && !write('entries',null)){syncHistory();return}
    write('remember',$('remember').checked?'on':null)
    syncHistory()
  }
  window.addEventListener('storage',syncHistory)
  $('history').onclick=()=>{updateLog();$('log').showModal()}
  $('log').onclose=()=>$('entries').replaceChildren()
  $('clear').onclick=()=>{
    if(confirm('Clear all saved Airbeep messages on this device?')){
      if(!write('entries',null))alert('Could not clear history. Check browser storage settings.')
      updateLog()
    }
  }
  function theme(name){
    document.documentElement.style.setProperty('--accent',colours[name])
    for(const button of $('palette').children){
      const selected=button.title===name
      button.setAttribute('aria-pressed',String(selected))
      button.textContent=selected?'✓':''
    }
  }
  for(const [name,colour] of Object.entries(colours)){
    const button=document.createElement('button')
    button.title=name
    button.setAttribute('aria-label',name)
    button.style.setProperty('--chip',colour)
    button.onclick=()=>{theme(name);write('theme',name)}
    $('palette').append(button)
  }
  theme(Object.hasOwn(colours,read('theme'))?read('theme'):'Orange')
  const {style,stop,open}=soundStudio($,name=>write('sound12',name))
  $('preferences').addEventListener('close',stop)
  for(const close of document.querySelectorAll('.close'))close.onclick=()=>close.closest('dialog').close()
  const options=hub($,read,write,open,stop)
  $('guide').onclick=()=>$('help').showModal()
  return {style,save,stop,...options}
}
