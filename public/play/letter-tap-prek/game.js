import {createHost} from './host.js'
import {Deck} from './rounds.js'
const meta=await fetch('./game.json').then(res=>res.json())

const host=createHost(meta.id,meta.version)
const get=id=>document.getElementById(id)
const prompt=get('prompt'), choices=get('choices'), card=get('card')
const play=get('play'), finish=get('finish'), sound=get('sound')
const stamps=['☀️','🍃','🐚','🪁','🍐','🌙']
let keyboard=false
document.addEventListener('keydown',()=>keyboard=true)
document.addEventListener('pointerdown',()=>keyboard=false)
let deck, round, record, audio, busy=false, errors=0, paused=false
let timer, speechId=0

function speak(text,after){
  const id=++speechId
  clearTimeout(timer)
  window.speechSynthesis?.cancel()
  function done(){
    if(id!==speechId)return
    speechId++
    clearTimeout(timer)
    after?.()
  }
  if(!audio || paused || !window.speechSynthesis){ done(); return }
  const line=new SpeechSynthesisUtterance(text)
  line.lang='en-US'
  line.rate=.84
  line.onend=line.onerror=done
  timer=setTimeout(done,2400)
  window.speechSynthesis.speak(line)
}
function settings(s){
  audio=s.audio
  sound.setAttribute('aria-pressed',String(audio))
  document.body.classList.toggle('reduce',s.reducedMotion)
  if(!audio) window.speechSynthesis?.cancel()
}
function postcard(count){
  if(count && card.childElementCount===6){
    const earned=card.children[count-1]
    earned.textContent=stamps[count-1]
    earned.classList.add('filled')
    card.setAttribute('aria-label',count+' of six stamps')
    return
  }
  card.replaceChildren()
  card.setAttribute('aria-label',count+' of six stamps')
  stamps.forEach(()=>{
    const stamp=document.createElement('span')

    card.append(stamp)
  })
}
function repeat(){
  if(!busy && round && !paused) speak('Find the letter '+round.target+'!')
}
function next(){
  resetMotion()
  round=deck.next()
  busy=false
  errors=0
  prompt.classList.remove('hint')
  const sample=prompt.querySelector('strong')
  sample.textContent=round.target
  sample.dataset.letter=round.target
  prompt.setAttribute('aria-label','Repeat: Find '+round.target)
  get('status').textContent='Find '+round.target
  choices.replaceChildren()
  for(const letter of round.choices){
    const button=document.createElement('button')
    button.textContent=letter
    button.onclick=()=>choose(letter,button)
    choices.append(button)
  }
  if(keyboard) choices.firstChild.focus({preventScroll:true})
  repeat()
}
// Use real layout coordinates so rewards travel to the correct slot in portrait too.
function celebrate(button){
  const slot=card.children[deck.completed].getBoundingClientRect()
  const from=button.getBoundingClientRect()
  const dx=slot.x+slot.width/2-from.x-from.width/2
  const dy=slot.y+slot.height/2-from.y-from.height/2
  const flight=button.cloneNode(true)
  flight.removeAttribute('class')
  flight.className='flight'
  flight.disabled=true
  flight.setAttribute('aria-hidden','true')
  Object.assign(flight.style,{left:from.x+'px',top:from.y+'px',width:from.width+'px',height:from.height+'px'})
  flight.style.setProperty('--dx',dx+'px')
  flight.style.setProperty('--dy',dy+'px')
  flight.textContent=button.textContent
  document.body.append(flight)
  setTimeout(()=>flight.remove(),750)
  document.body.classList.add('cheering')
}
function resetMotion(){
  document.body.classList.remove('cheering','thinking')
  document.querySelector('.flight')?.remove()
}
function choose(letter,button){
  if(busy || paused || !record)return
  if(letter!==round.target){
    if(!errors++){
      if(!record.missed.includes(round.target)) record.missed.push(round.target)
      const kind=['PR','EF'].some(pair=>pair.includes(letter)&&pair.includes(round.target))?'look-alike':'wrong-letter'
      record.mistakes[kind]=(record.mistakes[kind]||0)+1
    }
    document.body.classList.add('thinking')
    button.classList.add('miss')
    setTimeout(()=>button.classList.remove('miss'),550)
    if(errors>=2)prompt.classList.add('hint')
    get('status').textContent='Try again. Find '+round.target
    repeat()
    return
  }
  document.body.classList.remove('thinking')
  celebrate(button)
  busy=true
  button.classList.add('sent')
  deck.solve(errors===0)
  record.questions++
  if(!errors)record.firstTry++
  record.levelEnd=deck.level
  record.maxDifficulty=Math.max(record.maxDifficulty,round.level)
  const active=record
  const start=performance.now()
  speak('Letter '+letter+'!',()=>{
    setTimeout(()=>{
      if(record!==active)return
      postcard(deck.completed)
      get('status').textContent='Delivered! '+deck.completed+' stamps.'
      setTimeout(()=>{
        if(record!==active)return
        if(deck.completed===6)end(true)
        else next()
      },380)
    },Math.max(0,650-(performance.now()-start)))
  })
}
function end(completed){
  resetMotion()
  if(record && record.questions){
    record.completed=completed
    record.durationSec=Math.round((Date.now()-Date.parse(record.startedAt))/1000)
    host.send({type:'GameCompleted',session:record})
  }
  record=round=null
  choices.replaceChildren()
  prompt.hidden=true
  play.hidden=false
  finish.hidden=!completed
  play.textContent=completed?'Another card':'Play'
  document.body.classList.toggle('done',completed)
  document.querySelector('h1').textContent=completed?'Postcard complete!':meta.title
  play.focus()
  if(completed)speak('Six stamps! Your postcard is ready.')
}
function exit(){
  end(false)
  speechId++
  clearTimeout(timer)
  window.speechSynthesis?.cancel()
  postcard(0)
  host.send({type:'GameExit',reason:'home'})
}
get('home').onclick=finish.onclick=exit
prompt.onclick=repeat
sound.onclick=()=>{
  settings({audio:!audio,reducedMotion:document.body.classList.contains('reduce')})
  if(audio)repeat()
}
host.onSettings(settings)
host.onPause(()=>{document.body.classList.add('paused');paused=true;window.speechSynthesis?.cancel()})
host.onResume(()=>{document.body.classList.remove('paused');paused=false;repeat()})
const init=await host.ready()
settings(init.settings)
postcard(0)
play.disabled=false
play.onclick=()=>{
  if(record)return
  deck=new Deck({startLevel:init.startLevel,practiceItems:init.practiceItems})
  record={game:meta.id,gameVersion:meta.version,skill:meta.skill,id:crypto.randomUUID?.() ?? 's_'+Date.now()+'_'+Math.random().toString(36).slice(2),
    startedAt:new Date().toISOString(),questions:0,firstTry:0,levelStart:deck.level,
    levelEnd:deck.level,maxDifficulty:deck.level,missed:[],mistakes:{}}
  host.send({type:'GameStarted',sessionId:record.id,startedAt:record.startedAt})
  play.hidden=finish.hidden=true
  prompt.hidden=false
  document.body.classList.remove('done')
  document.querySelector('h1').textContent=meta.title
  postcard(0)
  next()
}
