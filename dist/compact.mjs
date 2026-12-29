// Select the cheapest sequence of literals, decimal groups and repeated byte runs.
export const limit=8061
const width=n=>Math.ceil(n*Math.log2(10)/8)
// Use a reserved impossible first back-reference for a six-bit URL alphabet.
// Treat the input as bytes, never reserialize a URL or change its spelling.
const alphabet='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'
const marks='./:?&=%+#~@;,$!'
const prefixes=['https://www.','https://','http://www.','http://','ftp://','mailto:','tel:','www.','']
function packAddress(input){
  const str=String.fromCharCode(...input)
  if(!/^(?:[a-z][a-z0-9+.\-]*:|www\.)/i.test(str))return
  const p=prefixes.findIndex(v=>str.startsWith(v))
  const out=[255,0,p],body=str.slice(prefixes[p].length)
  let bits=0,v=0
  function put(x,n){
    v=(v<<n)|x
    bits+=n
    while(bits>=8){bits-=8;out.push((v>>>bits)&255)}
  }
  for(const ch of body){
    const i=alphabet.indexOf(ch)
    if(i>=0&&i<63)put(i,6)
    else{
      const j=(marks+'_').indexOf(ch)
      if(j<0)return
      put(63,6);put(j,4)
    }
  }
  out[2]|=bits<<4
  if(bits)out.push((v<<(8-bits))&255)
  return Uint8Array.from(out)
}
function unpackAddress(x){
  const p=x[2]&15,bits=x[2]>>>4
  if(x.length<3||p>=prefixes.length||bits>7)throw Error('Bad address')
  let result=prefixes[p],pos=24
  const end=x.length*8-(bits?8-bits:0)
  function take(n){
    if(pos+n>end)throw Error('Truncated address')
    let value=0
    while(n--){value=value*2+((x[pos>>3]>>(7-(pos&7)))&1);pos++}
    return value
  }
  while(pos<end){
    const i=take(6)
    result+=i===63?(marks+'_')[take(4)]:alphabet[i]
  }
  return new TextEncoder().encode(result)
}
// A leading one preserves leading zero digits. The high bit of the
// selector is unused by URL packing. Only try inputs that can fit.
const sets=['abcdefghijklmnopqrstuvwxyz ',alphabet+' ',Array.from({length:95},(_,i)=>String.fromCharCode(i+32)).join('')]
function packText(x){
  if(x.length<10||x.length>208)return
  const text=String.fromCharCode(...x)
  const index=sets.findIndex(set=>[...text].every(ch=>set.includes(ch)))
  if(index<0)return
  const set=sets[index],base=BigInt(set.length)
  let value=1n
  for(const ch of text)value=value*base+BigInt(set.indexOf(ch))
  const out=[255,0,128+index]
  while(value){out.push(Number(value&255n));value>>=8n}
  return Uint8Array.from(out)
}
function unpackText(x){
  const set=sets[x[2]-128]
  if(!set||x.length>127||!x.at(-1))throw Error('Invalid alphabet')
  const base=BigInt(set.length),out=[]
  let value=0n
  for(let i=x.length-1;i>=3;i--)value=value*256n+BigInt(x[i])
  while(value>1n){out.push(set.charCodeAt(Number(value%base)));value/=base}
  if(value!==1n||!out.length)throw Error('Invalid text')
  return Uint8Array.from(out.reverse())
}
export function compact(x){
  if(x.length>limit)throw Error('Message too long')
  const cost=new Uint16Array(x.length+1),plan=[]
  for(let i=x.length-1;i>=0;i--){
    cost[i]=65535
    function offer(n,bytes,kind,d=0){
      if(bytes+cost[i+n]<cost[i]){
        cost[i]=bytes+cost[i+n]
        plan[i]={n,kind,d}
      }
    }
    for(let n=1;n<=64&&i+n<=x.length;n++)offer(n,n+1,0)
    for(let n=1;n<=66&&i+n<=x.length;n++){
      if(x[i+n-1]<48||x[i+n-1]>57)break
      if(n>=3)offer(n,1+width(n),1)
    }
    let longest=2
    for(let d=1;d<=Math.min(i,255);d++){
      if(x[i-d]!==x[i])continue
      let n=1
      while(n<130&&i+n<x.length&&x[i+n]===x[i+n-d])n++
      for(let k=longest+1;k<=n;k++)offer(k,2,2,d)
      longest=Math.max(n,longest)
      if(longest===Math.min(130,x.length-i))break
    }
  }
  const out=[]
  for(let i=0;i<x.length;){
    const {n,kind,d}=plan[i]
    if(kind===0)out.push(n-1,...x.subarray(i,i+n))
    else if(kind===2)out.push(128+n-3,d)
    else{
      out.push(64+n-3)
      let v=0n
      for(let k=0;k<n;k++)v=v*10n+BigInt(x[i+k]-48)
      for(let k=0;k<width(n);k++){out.push(Number(v&255n));v>>=8n}
    }
    i+=n
  }
  const url=packAddress(x)
  const best=url&&url.length<out.length?url:Uint8Array.from(out)
  const packed=packText(x)
  return packed&&packed.length<=127&&packed.length<best.length?packed:best
}
export function expand(x){
  if(x[0]===255&&x[1]===0)return x[2]>=128?unpackText(x):unpackAddress(x)
  const out=[]
  let i=0
  function next(){
    if(i>=x.length)throw Error('Incomplete data')
    return x[i++]
  }
  while(i<x.length){
    const tag=next()
    const n=tag<64?tag+1:tag<128?tag-64+3:tag-128+3
    if(out.length+n>limit)throw Error('Too long')
    if(tag<64){
      for(let j=0;j<n;j++)out.push(next())
    }else if(tag<128){
      let v=0n
      for(let j=0;j<width(n);j++)v|=BigInt(next())<<BigInt(j*8)
      const digits=v.toString().padStart(n,'0')
      if(digits.length!==n)throw Error('Invalid digits')
      for(const c of digits)out.push(c.charCodeAt(0))
    }else{
      const d=next()
      if(!d||d>out.length)throw Error('Invalid distance')
      for(let j=0;j<n;j++)out.push(out[out.length-d])
    }
  }
  return Uint8Array.from(out)
}
