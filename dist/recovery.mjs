// Shortened Reed-Solomon code over GF(256), ten parity bytes by default.
export const parity=10
const exp=[],log=[]
for(let i=0,x=1;i<255;i++){
  exp[i]=x
  log[x]=i
  x<<=1
  if(x&256)x^=0x11d
}
const mul=(a,b)=>a&&b?exp[(log[a]+log[b])%255]:0
const power=(i,j)=>exp[(i*j)%255]

// Solve an overdetermined system, rejecting inconsistent or ambiguous results.
function solve(rows,n){
  for(let col=0;col<n;col++){
    const p=rows.findIndex((r,i)=>i>=col && r[col])
    if(p<0)return
    ;[rows[p],rows[col]]=[rows[col],rows[p]]
    const inv=exp[(255-log[rows[col][col]])%255]
    rows[col]=rows[col].map(v=>mul(v,inv))
    for(let i=0;i<rows.length;i++){
      if(i===col)continue
      const factor=rows[i][col]
      rows[i]=rows[i].map((v,j)=>v^mul(factor,rows[col][j]))
    }
  }
  if(rows.slice(n).some(r=>r[n]))return
  return rows.slice(0,n).map(r=>r[n])
}
function syndromes(bytes,parity){
  return Array.from({length:parity},(_,j)=>
    bytes.reduce((v,b,i)=>v^mul(b,power(i,j)),0))
}
function magnitudes(positions,s){
  return solve(s.map((v,j)=>[...positions.map(i=>power(i,j)),v]),positions.length)
}
export function protect(data,paritySize=parity){
  const positions=Array.from({length:paritySize},(_,i)=>data.length+i)
  return Uint8Array.from([...data,...magnitudes(positions,syndromes(data,paritySize))])
}
export function recover(frame,missing=[],paritySize=parity){
  return repair(frame,missing,paritySize)
}
function repair(frame,missing,parity){
  if(missing.length>parity || new Set(missing).size!==missing.length ||
     missing.some(i=>!Number.isInteger(i)||i<0||i>=frame.length))return
  const s=syndromes(frame,parity)
  if(s.every(v=>!v))return frame.slice(0,-parity)
  // Cancel contributions at known positions before locating the unknown errors.
  let residual=s
  for(const index of missing){
    residual=residual.slice(1).map((v,j)=>v^mul(exp[index],residual[j]))
  }
  for(let count=0;count<=residual.length/2;count++){
    const positions=missing.slice()
    if(count){
      const locator=solve(residual.slice(count).map((v,i)=>[...residual.slice(i,i+count),v]),count)
      if(!locator)continue
      for(let i=0;i<frame.length;i++){
        if(!locator.reduce((v,c,j)=>v^mul(c,power(i,j)),power(i,count)))positions.push(i)
      }
      if(positions.length!==count+missing.length)continue
    }else if(residual.some(Boolean)){
      continue
    }
    const delta=magnitudes(positions,s)
    if(!delta)continue
    const corrected=frame.slice()
    positions.forEach((p,i)=>corrected[p]^=delta[i])
    if(syndromes(corrected,parity).every(v=>!v))return corrected.slice(0,-parity)
  }
}
