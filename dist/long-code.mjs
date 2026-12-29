// Sparse repeat-accumulate code for full-size chimes. Interleave the
// redundancy across the entire sound so a weak band is not a lost byte.
const count=143*8,size=4608,checks=size-count
let seed=701
function permutation(n){
  const order=Array.from({length:n},(_,i)=>i)
  for(let i=n-1;i>0;i--){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const j=Math.floor((i+1)*seed/4294967296)
    ;[order[i],order[j]]=[order[j],order[i]]
  }
  return order
}
const rows=Array.from({length:checks},(_,i)=>i?[count+i,count+i-1]:[count])
for(let pass=0;pass<12;pass++){
  const order=permutation(checks)
  for(let i=0;i<(pass<5?count:count/4);i++){
    let j=i
    while(rows[order[j]].includes(i))j++
    ;[order[i],order[j]]=[order[j],order[i]]
    rows[order[i]].push(i)
  }
}
const offsets=[0],indices=Uint16Array.from(rows.flat())
for(const row of rows)offsets.push(offsets.at(-1)+row.length)
export function longEncode(data,positions){
  const word=new Int8Array(size),out=new Int8Array(size)
  for(let i=0;i<count;i++)word[i]=1-2*((data[i>>3]>>(i%8))&1)
  for(const row of rows){
    let v=1
    for(let i=1;i<row.length;i++)v*=word[row[i]]
    word[row[0]]=v
  }
  for(let i=0;i<size;i++)out[positions[i]]=word[i]
  return out
}
export function longDecode(soft,positions){
  const belief=Float32Array.from(positions,i=>soft[i])
  const messages=new Float32Array(indices.length)
  for(let iteration=0;iteration<28;iteration++){
    let failures=0
    for(let i=0;i<checks;i++){
      let min=Infinity,second=Infinity,least=-1,sign=1,check=1
      const from=offsets[i],to=offsets[i+1]
      for(let j=from;j<to;j++){
        const value=belief[indices[j]],x=value-messages[j],mag=Math.abs(x)
        if(value<0)check=-check
        if(x<0)sign=-sign
        if(mag<min){second=min;min=mag;least=j}
        else if(mag<second)second=mag
      }
      if(check<0)failures++
      for(let j=from;j<to;j++){
        const index=indices[j],x=belief[index]-messages[j]
        messages[j]=.79*(x<0?-sign:sign)*(j===least?second:min)
        belief[index]=x+messages[j]
      }
    }
    if(!failures)break
  }
  const data=new Uint8Array(count/8)
  for(let i=0;i<count;i++)if(belief[i]<0)data[i>>3]|=1<<(i%8)
  return data
}
