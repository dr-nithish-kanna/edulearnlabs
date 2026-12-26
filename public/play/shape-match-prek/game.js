import {createHost} from './host.js'
import {Deck} from './rounds.js'
const meta=await fetch('./game.json').then(res=>res.json())

const host=createHost(meta.id,meta.version)
const get=id=>document.getElementById(id)
const prompt=get('prompt'), choices=get('choices'), card=get('card')
const play=get('play'), finish=get('finish'), sound=get('sound')
const fishColors=['#ff9235','#ef6888','#ffd449','#a78bf3','#7dd579','#fd744a']
const shapes={
  circle:'<circle cx="50" cy="50" r="39"/>',
  oval:'<ellipse cx="50" cy="50" rx="44" ry="26"/>',
  square:'<rect x="17" y="17" width="66" height="66"/>',
  rectangle:'<rect x="8" y="26" width="84" height="48"/>',
  triangle:'<path d="M50 10 94 85H6Z"/>'
}
function draw(node,name,angle=0){
  node.dataset.shape=name
  node.innerHTML='<svg class="shape" aria-hidden="true" viewBox="0 0 100 100"><g transform="rotate('+angle+' 50 50)">'+shapes[name]+'</g></svg>'
}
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
function reef(count){
  if(count && card.childElementCount===6){
    const earned=card.children[count-1]
    earned.classList.add('filled')
    card.setAttribute('aria-label',count+' of six fish')
    return
  }
  card.replaceChildren()
  card.setAttribute('aria-label',count+' of six fish')
  fishColors.forEach((color,i)=>{
    const fish=document.createElement('span')
    fish.style.setProperty('--delay',(-i*.32)+'s')
    fish.style.color=color
    fish.innerHTML=`<svg viewBox="0 0 70 56" aria-hidden="true">
      <g stroke="#104666" stroke-width="3" fill="currentColor" stroke-linejoin="round">
        <path d="M18 24 Q4 10 3 15L4 41Q6 45 18 33M26 15Q25 2 45 6L50 16"/>
        <ellipse cx="39" cy="28" rx="26" ry="19"/>
        <path d="M33 11Q23 28 33 45" stroke="ivory" fill="none" stroke-width="6"/>
        <circle cx="49" cy="24" r="6" fill="white"/><circle cx="50" cy="24" r="2"/>
        <path d="M50 34q4 5 9 0" fill="none"/>
      </g></svg>`
    card.append(fish)
  })
}
function repeat(){
  if(!busy && round && !paused) speak('Find the '+round.target+'!')
}
function next(){
  resetMotion()
  round=deck.next()
  busy=false
  errors=0
  prompt.classList.remove('hint')
  const sample=prompt.querySelector('strong')
  draw(sample,round.target)
  prompt.setAttribute('aria-label','Repeat: Find '+round.target)
  get('status').textContent='Find '+round.target
  choices.replaceChildren()
  for(const shape of round.choices){
    const button=document.createElement('button')
    button.setAttribute('aria-label',shape)
    draw(button,shape,round.level===3 ? 28 : 0)
    button.onclick=()=>choose(shape,button)
    choices.append(button)
  }
  if(keyboard) choices.firstChild.focus({preventScroll:true})
  repeat()
}
document.addEventListener('keydown',event=>{
  if(!round || busy || paused || event.repeat || event.ctrlKey || event.metaKey || event.altKey)return
  const buttons=Array.from(choices.children)
  const index=buttons.indexOf(document.activeElement)
  if(event.key==='ArrowLeft' || event.key==='ArrowRight'){
    event.preventDefault()
    const delta=event.key==='ArrowLeft'?-1:1
    buttons[index<0?0:(index+delta+buttons.length)%buttons.length].focus()
  }else if(/^[123]$/.test(event.key)){
    buttons[Number(event.key)-1]?.click()
  }
})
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
  flight.replaceChildren()
  const fish=card.children[deck.completed].querySelector('svg').cloneNode(true)
  flight.style.color=fishColors[deck.completed]
  flight.append(fish)
  document.body.append(flight)
  setTimeout(()=>flight.remove(),750)
  document.body.classList.add('cheering')
}
function resetMotion(){
  document.body.classList.remove('cheering','thinking')
  document.querySelector('.flight')?.remove()
}
function choose(shape,button){
  if(busy || paused || !record)return
  if(shape!==round.target){
    errors++
    if(errors===1){
      if(!record.missed.includes(round.target)) record.missed.push(round.target)
    }
    document.body.classList.add('thinking')
    button.classList.add('miss')
    setTimeout(()=>button.classList.remove('miss'),550)
    if(errors>=2)prompt.classList.add('hint')
    get('status').textContent='Try again. Find '+round.target
    const clues={
      circle:'Look for a round shape like a ball.',
      oval:'Look for a stretched circle.',
      square:'Look for four equal sides.',
      rectangle:'Look for two long sides and two short sides.',
      triangle:'Look for three corners.'
    }
    if(errors>=2)speak(clues[round.target])
    else repeat()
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
  speak('Yes! '+shape+'!',()=>{
    setTimeout(()=>{
      if(record!==active)return
      reef(deck.completed)
      get('status').textContent=deck.completed+' fish in the cove.'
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
  document.body.classList.remove("playing")
  record=round=null
  choices.replaceChildren()
  prompt.hidden=true
  play.hidden=false
  finish.hidden=!completed
  play.textContent=completed?'Play again':'Play'
  document.body.classList.toggle('done',completed)
  document.querySelector('h1').textContent=completed?'Six fish home!':meta.title
  play.focus()
  if(completed)speak('All six fish are home!')
}
function exit(){
  end(false)
  speechId++
  clearTimeout(timer)
  window.speechSynthesis?.cancel()
  reef(0)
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
reef(0)
play.disabled=false
play.onclick=()=>{
  if(record)return
  deck=new Deck({startLevel:init.startLevel,practiceItems:init.practiceItems})
  record={game:meta.id,gameVersion:meta.version,skill:meta.skill,id:crypto.randomUUID?.() ?? 's_'+Date.now()+'_'+Math.random().toString(36).slice(2),
    startedAt:new Date().toISOString(),questions:0,firstTry:0,levelStart:deck.level,
    levelEnd:deck.level,maxDifficulty:deck.level,missed:[],mistakes:{}}
  host.send({type:'GameStarted',sessionId:record.id,startedAt:record.startedAt})
  document.body.classList.add("playing")
  play.hidden=finish.hidden=true
  prompt.hidden=false
  document.body.classList.remove('done')
  document.querySelector('h1').textContent=meta.title
  reef(0)
  next()
}
