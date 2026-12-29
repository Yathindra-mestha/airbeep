// One random key per receiving session. Never persist or transmit it by sound.
import {expand} from './compact.mjs'
const utf8=new TextEncoder()
const decode=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
const label=utf8.encode('Airbeep-pair-1')
export function createCode(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('').match(/.{4}/g).join(' ')
}
export async function importCode(input){
  const code=input.replace(/\s/g,'')
  if(!/^[0-9a-f]{32}$/i.test(code))throw Error('Invalid code')
  const key=Uint8Array.from(code.match(/../g),v=>parseInt(v,16))
  return crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt','decrypt'])
}
function algorithm(iv,context){
  return {name:'AES-GCM',iv,additionalData:new Uint8Array([...label,...context]),tagLength:128}
}
export async function seal(key,type,challenge,text='',context=[]){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const bytes=type===5?text:utf8.encode(text)
  if(bytes.length>32||(type!==5&&decode.decode(bytes)!==text)||challenge.length!==8)throw Error('Invalid content')
  const plain=new Uint8Array([type,...challenge,...bytes])
  const result=await crypto.subtle.encrypt(algorithm(iv,context),key,plain)
  return {sealed:new Uint8Array([...iv,...new Uint8Array(result)])}
}
export async function openPacket(key,packet,context=[]){
  const {sealed}=packet
  const data=await crypto.subtle.decrypt(algorithm(sealed.slice(0,12),context),key,sealed.slice(12))
  const bytes=new Uint8Array(data)
  if(bytes.length<9||bytes.length>41)throw Error('Bad length')
  const content=bytes.slice(9)
  return {type:bytes[0],challenge:bytes.slice(1,9),text:decode.decode(bytes[0]===5?expand(content):content)}
}
