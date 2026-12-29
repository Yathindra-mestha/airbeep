import test from 'node:test'
import assert from 'node:assert/strict'
import {soundLength,previewPlayer,waveform} from '../dist/sound-studio.mjs'
import {tones,savedTone} from '../dist/tones.mjs'

test('all six sounds have distinct preview plots and accurate send durations',()=>{
  const names=Object.keys(tones)
  assert.deepEqual(names.sort(),['bankai','bloom','dew','drift','fast','gentle'])
  assert.equal(new Set(names.map(waveform)).size,6)
  for(const name of names){
    assert.equal(soundLength(name),['fast','gentle'].includes(name)?'0.279–0.669 s':'0.75 s')
    assert.match(waveform(name),/^(M\d+ \d+v\d+){54}$/)
  }
})

test('existing saved choices are preserved and absent choices default to Bloom',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  t.after(()=>previous?Object.defineProperty(globalThis,'localStorage',previous):delete globalThis.localStorage)
  let choice
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem(key){assert.equal(key,'airbeep.sound12');return choice}
  }})
  for(choice of Object.keys(tones))assert.equal(savedTone(),choice)
  choice='unknown'
  assert.equal(savedTone(),'bloom')
})

test('switching cancels earlier audio and ignores its late clock or end signal',()=>{
  let playing
  const starts=[],released=[],painted=[],cancelled=[]
  const player=previewPlayer(name=>playing=name,(payload,done,fail,name,clock)=>{
    assert.equal(payload,null)
    starts.push({done,fail,clock})
    return ()=>released.push(name)
  })
  const paint=name=>{painted.push(name);return ()=>cancelled.push(name)}
  player.toggle('bankai',paint)
  starts[0].clock('bankai')
  player.toggle('dew',paint)
  starts[0].done()
  starts[0].clock('bankai')
  starts[0].fail()
  assert.equal(playing,'dew')
  starts[1].clock('dew')
  player.toggle('dew',paint)
  assert.equal(playing,null)
  assert.deepEqual(released,['bankai','dew'])
  assert.deepEqual(painted,released)
  assert.deepEqual(cancelled,released)
  assert.equal(starts.length,2)
})

test('failed, finished and dismissed previews reset and release exactly once',()=>{
  let errors=0,released=0
  const player=previewPlayer((_,failed)=>{if(failed)errors++},(_,done,fail,name)=>{
    if(name==='fast')throw Error('Audio unavailable')
    if(name==='bloom')done()
    if(name==='drift')fail()
    return ()=>released++
  })
  for(const name of ['fast','bloom','drift','gentle'])player.toggle(name,()=>{})
  player.stop()
  player.stop()
  assert.equal(released,3)
  assert.equal(errors,2)
})
