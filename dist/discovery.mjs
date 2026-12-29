import {message,pack} from './packet.mjs'
export const code=()=>crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').toUpperCase()
export function frame(kind,id,text){
  if(!/^[A-F0-9]{8}$/.test(id)||!text.trim()||!['A','M'].includes(kind))throw Error('Check the message.')
  const packet=kind==='A'?{id:parseInt(id,16),text:'~AB:'+text}:message('~AB1:M'+id+':'+text)
  packet.nearby=true
  pack(packet)
  return packet
}
export function parse(packet){
  const s=packet?.text
  if(!packet?.nearby||typeof s!=='string'||!Number.isInteger(packet.id))return
  if(/^~AB:[\p{L}\p{N} _-]{1,22}$/u.test(s)&&s.slice(4).trim())return {kind:'A',id:packet.id.toString(16).padStart(8,'0').toUpperCase(),text:s.slice(4)}
  if(/^~AB1:M[A-F0-9]{8}:/.test(s)&&s.slice(15).trim())return {kind:'M',id:s.slice(6,14),text:s.slice(15)}
}
export function discover(list,packet,now){
  for(const [id,item] of list)if(now>=item.until)list.delete(id)
  const entry=parse(packet)
  if(entry?.kind!=='A'||list.size>=12&&!list.has(entry.id))return
  const old=list.get(entry.id)
  list.set(entry.id,{...entry,conflict:!!old&&(old.conflict||old.text!==entry.text),until:now+55000})
}
