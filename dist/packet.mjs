import {quickStyle,isChime,chimeSeconds} from './tones.mjs'
// A length code in the preamble lets the receiver wait for exactly one frame.
// Type and length are also checked inside the protected data.
import {limit,compact,expand} from './compact.mjs'
export const capacities=[0,5,11,16,24,32,40,48,56,64,72,102,127]
export const maxBytes=capacities.at(-1)
export const shifts=[2,1,5,4,8,6,7,11,9,10,14,13,15]
export const pairedShifts=capacities.map(c=>c===48?3:c===72?12:-1)
export const interval=.044
const encoder=new TextEncoder()
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
export const byteLength=text=>encoder.encode(text).length
export const capacity=n=>capacities.find(c=>c>=n)
export const fastParity=24
export const slotSeconds=.026
export const leadSeconds=.045
export const duration=(n,style='soft')=>isChime(style)?chimeSeconds:quickStyle(style)
  ?leadSeconds+(4+Math.ceil((capacity(n)+9+fastParity)/8))*slotSeconds
  :(8+2*(capacity(n)+19))*interval
export function prepare(text){
  if(typeof text!=='string'||text.length>limit)throw Error('Too long')
  const raw=encoder.encode(text)
  if(raw.length>limit||decoder.decode(raw)!==text)throw Error('Invalid text')
  const small=compact(raw)
  const use=small.length<raw.length && (raw.length>maxBytes||capacity(small.length)<capacity(raw.length))
  if(use && decoder.decode(expand(small))!==text)throw Error('Encoding mismatch')
  return {content:use?small:raw,compressed:use,raw:raw.length}
}

export function checksum(bytes){
  let v=-1
  for(const b of bytes){
    v^=b
    for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)
  }
  return (~v)>>>0
}
export function message(text){
  return {id:crypto.getRandomValues(new Uint32Array(1))[0],text}
}
export function pack(packet){
  if(packet.sealed instanceof Uint8Array){
    const n=packet.sealed.length
    if(n<37||n>72)throw Error('Invalid paired packet')
    const bytes=new Uint8Array((n<=48?48:72)+5)
    bytes.set([65,66,80,1,n])
    bytes.set(packet.sealed,5)
    return bytes
  }
  if(packet.nearby){
    const {content,compressed}=prepare(packet.text)
    if(content.length>maxBytes-1||!content.length)throw Error('Invalid discovery message')
    const bytes=new Uint8Array(capacity(content.length+1)+5)
    new DataView(bytes.buffer).setUint32(0,packet.id)
    bytes[4]=0
    bytes[5]=content.length+(compressed?128:0)
    bytes.set(content,6)
    return bytes
  }
  const reply=typeof packet.accepted==='boolean'
  const {content,compressed}=reply?{content:new Uint8Array()}:prepare(packet.text)
  if(!Number.isInteger(packet.id)||packet.id<0||packet.id>0xffffffff)throw Error('Invalid transfer ID')
  if(!reply && (!packet.text.trim()||content.length>maxBytes))throw Error('Invalid message')
  const bytes=new Uint8Array(capacity(content.length)+5)
  new DataView(bytes.buffer).setUint32(0,packet.id)
  bytes[4]=reply?(packet.accepted?242:241):content.length+(compressed?128:0)
  bytes.set(content,5)
  return bytes
}
export function unpack(bytes,paired=false,nearby=false){
  const id=new DataView(bytes.buffer,bytes.byteOffset,bytes.length).getUint32(0)
  const code=bytes[4]
  if(paired){
    if(id!==0x41425001||code<37||code>72||(code<=48?48:72)!==bytes.length-5||bytes.slice(code+5).some(Boolean))return
    return {sealed:bytes.slice(5,5+code)}
  }
  if(bytes.length===5){
    if(code===241||code===242)return {id,accepted:code===242}
    return
  }
  if(nearby){
    const n=bytes[5]&127
    if(code!==0||!n||capacity(n+1)!==bytes.length-5||bytes.slice(6+n).some(Boolean))return
    const content=bytes.slice(6,6+n)
    try{return {id,text:decoder.decode(bytes[5]&128?expand(content):content),nearby:true}}catch{return}
  }
  const length=code&127
  if(!length || capacity(length)!==bytes.length-5 || bytes.slice(5+length).some(Boolean))return
  try{
    const payload=bytes.slice(5,5+length)
    const text=decoder.decode(code&128?expand(payload):payload)
    if(text.trim())return {id,text}
  }catch{}
}
