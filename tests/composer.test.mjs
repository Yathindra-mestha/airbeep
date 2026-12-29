import test from 'node:test'
import assert from 'node:assert/strict'
import {composer,identify,inspectDraft} from '../dist/composer.mjs'
import {prepare,duration,maxBytes} from '../dist/packet.mjs'

test('classify locally and keep URL details limited to hostname',()=>{
  const examples=[
    ['https://name:secret@EXAMPLE.org:8443/path?q=z','Website link','example.org'],
    ['  github.com/yathindra  ','Website link','github.com'],
    ['www.example.org','Website link','www.example.org'],
    ['https://','Text'],['javascript:alert(1)','Text'],['not a link','Text'],
    ['person+work@example.org','Email'],['+91 90000 12345','Phone number'],
    ['00123456789','Number'],['2026-12-29','Text'],['-2.71','Number'],
    [' 12.97, 77.59 ','Coordinates'],['94, 35','Text'],['👨‍👩‍👧‍👧 🌱','Emoji'],
    ['Hello ಕನ್ನಡ 🌱','Text'],['{"a":1}','Code'],['const x = 1','Code'],
    ['BEGIN:VEVENT\nEND:VEVENT','Calendar event']
  ]
  for(const [value,kind,domain] of examples){
    const result=identify(value)
    assert.equal(result.kind,kind,value)
    assert.equal(result.domain,domain)
  }
})

test('only send when the actual packed message fits',()=>{
  const sample=Array.from({length:180},(_,i)=>String.fromCharCode(i+33)).join('')
  for(const text of ['a'.repeat(400),sample,'👨‍👩‍👧‍👧','  A\nB  ','ಕನ್ನಡ','https://example.com/a?b=1']){
    const n=prepare(text).content.length
    for(const tone of ['bloom','fast','bankai']){
      const d=inspectDraft(text,tone)
      assert.equal(d.valid,n<=maxBytes)
      assert.equal(d.seconds,d.valid?Number(duration(n,tone).toFixed(3))+' s':'')
      assert.ok(d.fill<=100)
    }
  }
  assert.equal(inspectDraft(sample,'fast').valid,false)
  assert.equal(inspectDraft('👨‍👩‍👧‍👧','bloom').count,1)
  assert.match(inspectDraft('a'.repeat(400),'fast').detail,/compressed/)
  for(const text of ['','  \n','\ud800','x'.repeat(8062),'🌱'.repeat(3000)])assert.equal(inspectDraft(text,'fast').valid,false)
})

function fixture(t){
  const nodes={}
  const $=id=>nodes[id]??={
    value:'',selectionStart:0,selectionEnd:0,style:{setProperty(){}},classList:{toggle(){}},
    setAttribute(){},focus(){},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b},
    setRangeText(s,a,b){this.value=this.value.slice(0,a)+s+this.value.slice(b);this.setSelectionRange(a+s.length,a+s.length)}
  }
  let tone='bloom'
  const draft=composer($,()=>tone,()=>{})
  const clipboard={readText:t.mock.fn(async()=>'  hello\n🌱  ')}
  const old=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{value:{clipboard},configurable:true})
  t.after(()=>old?Object.defineProperty(globalThis,'navigator',old):delete globalThis.navigator)
  const send={click:t.mock.fn()}
  draft.open(send)
  return {$,draft,clipboard,send,input:$('text'),setTone:name=>{tone=name;draft.refresh()}}
}

test('explicit paste respects selection, clear and undo preserve exact text',async t=>{
  const {$,input,clipboard,send,setTone}=fixture(t)
  assert.equal(send.disabled,true)
  $('sample').onclick()
  assert.equal(clipboard.readText.mock.callCount(),0)
  assert.equal(send.disabled,false)
  input.setSelectionRange(0,5)
  await $('pasteDraft').onclick()
  assert.equal(input.value,'  hello\n🌱   World')
  $('undoDraft').onclick()
  assert.equal(input.value,'Hello World')
  assert.equal(input.selectionEnd,5)
  $('clearDraft').onclick()
  assert.equal(send.disabled,true)
  $('undoDraft').onclick()
  assert.equal(input.value,'Hello World')
  setTone('fast')
  assert.equal($('soundTime').textContent,inspectDraft(input.value,'fast').seconds)
})

test('clipboard denial and delayed reads never overwrite newer work',async t=>{
  const {$,clipboard,input,draft}=fixture(t)
  clipboard.readText=async()=>{throw Error('denied')}
  await $('pasteDraft').onclick()
  assert.match($('draftFeedback').textContent,/keyboard/)
  let resolve
  clipboard.readText=()=>new Promise(r=>{resolve=r})
  for(const action of [()=>input.oninput(),()=>draft.close()]){
    const pending=$('pasteDraft').onclick()
    input.value='draft'
    action()
    resolve('stale')
    await pending
    assert.equal(input.value,'draft')
  }
})

test('keyboard shortcuts ignore ordinary Enter, repeated keys and composing text',t=>{
  const {input,send,$}=fixture(t)
  const key=options=>input.onkeydown({key:'Enter',preventDefault(){},...options})
  key({ctrlKey:true})
  $('sample').onclick()
  key({})
  key({ctrlKey:true,isComposing:true})
  key({ctrlKey:true,repeat:true})
  assert.equal(send.click.mock.callCount(),0)
  key({ctrlKey:true})
  key({metaKey:true})
  assert.equal(send.click.mock.callCount(),2)
})
