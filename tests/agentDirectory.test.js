import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.js'
import { biases } from '../client/agents.js'
import { observe, recordAdventure, day } from '../server/agentChronicle.js'
import { adventurers, directoryCache } from '../server/agentDirectory.js'
import { rememberWin } from '../server/agentGoals.js'
import { fall } from '../server/defeat.js'

function setup() {
  const g = new Game({spawns:[]})
  g.now = day(g.now)*86400000 + 3600000
  assert.equal(g.agents.manage({action:'agentSave',name:'Merle Bach',profile:'hunter',ethic:'good',
    story:'Geheimtext über Person',play:60,sleep:60,weights:biases('hunter')}),undefined)
  const {id} = g.agents.report()[0]
  g.agents.manage({action:'agentOn',id})
  const r = g.agents.active.get(id)
  return {g,r,p:r.s.p,a:r.profile}
}

test('Public adventurers require both automation and an enabled schedule, never raw report fields', () => {
  const {g,p,r,a} = setup()
  const human = g.create('private-key','Privatperson',1)
  g.db.agents['private-key'] = a
  r.task = r.reason = 'Folgt Privatperson'
  a.bonds = [{id:human.id,kind:'aid',at:g.now}]
  a.lessons = [{place:'Privatperson',cause:'Geheimtext',type:'Privatperson',until:g.now+50000}]
  p.look.secret = 'Privatperson'
  const view = adventurers(g,'de')
  assert.equal(view.list.length,1)
  assert.equal(view.list[0].name,p.name)
  for (const secret of [p.id,human.id,...Object.keys(g.db.players),'Privatperson','Geheimtext','"x":','"z":'])
    assert.ok(!JSON.stringify(view).includes(secret))
  assert.equal(g.agents.report()[0].chronicle,undefined)
  a.enabled = false
  assert.deepEqual(adventurers(g,'de').list,[])
})

test('Legacy agents get traits on load, keep their public identity and start with empty counters', () => {
  const {g,p,a} = setup()
  const {id} = adventurers(g,'de').list[0]
  delete a.traits
  delete a.chronicle
  p.skills.blade = 65
  p.ordersDone = 123
  const next = new Game(structuredClone(g.db))
  const row = adventurers(next,'de').list[0]
  assert.equal(Object.keys(row.traits).length,10)
  assert.equal(row.id,id)
  assert.deepEqual(row.today,{orders:0,gains:0,losses:0,wins:0,bosses:0,goals:0})
})

test('Only witnessed changes count, even across a restart and UTC rollover', () => {
  const {g,p,a} = setup()
  rememberWin(g,p,{type:'bear',elite:'boss'},0.1,2)
  rememberWin(g,p,{type:'bear',elite:'boss'},1,2)
  assert.equal(a.chronicle.days[0].wins,1)
  recordAdventure(g,p,'order')
  p.skills.wood = (p.skills.wood || 0)+2
  observe(a,p,g.now)
  observe(a,p,g.now)
  fall(g,p,{name:'Privatperson'})
  const totals = {orders:1,gains:2,losses:1,wins:1,bosses:1,goals:0}
  assert.deepEqual(adventurers(g,'en').list[0].today,totals)
  const next = new Game(structuredClone(g.db))
  assert.deepEqual(adventurers(next,'de').list[0].today,totals)
  for(let i=0;i<9;i++) {
    g.now += 86400000
    observe(a,p,g.now)
  }
  assert.equal(a.chronicle.days.length,7)
  assert.deepEqual(adventurers(g,'en').list[0].today,{orders:0,gains:0,losses:0,wins:0,bosses:0,goals:0})
})

test('Minute cache separates languages and expires at midnight', () => {
  const {g} = setup(), get = directoryCache(g)
  const result = get('de')
  assert.equal(get('de'),result)
  assert.notEqual(get('en'),result)
  g.now += 60000
  assert.notEqual(get('de'),result)
  g.now = (day(g.now)+1)*86400000-1
  const before = get('de')
  g.now++
  assert.notEqual(get('de'),before)
})

test('Portrait uses the active weapon, verified equipment and learned abilities only', () => {
  const {g,p} = setup()
  const key = 'sword2~glyph_ember_2'
  p.equipment = {melee:key, armor:'armor2', ranged:'bow1'}
  Object.assign(p.bag,{[key]:1,armor2:1,bow1:1,private:8})
  Object.assign(p.skills,{blade:75,armoring:70,archery:42})
  p.weapon = 'blade'
  p.book = ['fire','private']
  p.arts = ['N01','private']
  const view = adventurers(g,'en').list[0]
  assert.equal(view.avatar.weaponTier,2)
  assert.equal(view.avatar.armorTier,2)
  assert.equal(view.avatar.weaponRune,'glyph_ember_2')
  assert.equal(view.items.length,2)
  assert.equal(view.arts.length,1)
  assert.equal(view.spells.length,1)
  assert.ok(!JSON.stringify(view).includes('private'))
  delete p.bag[key]
  assert.equal(adventurers(g,'en').list[0].avatar.weaponTier,0)
})

test('AI relationships, setbacks, rank deltas and diary events are bounded and translated',()=>{
  const {g,p,a} = setup()
  g.agents.manage({action:'agentSave',name:'Ava',profile:'mage',ethic:'good',
    story:'Studiert am Markt.',play:60,sleep:60,weights:biases('mage')})
  const {id} = g.agents.report()[1]
  g.agents.manage({action:'agentOn',id})
  a.bonds = [{id,kind:'aid',at:g.now,trust:3,liking:2,thanks:1,respect:0,hostility:0,rivalry:0}]
  a.bossLosses = {bear:'private',private:'private'}
  a.lastWord = 'unyielding'
  a.completed = {skill:'fish',target:4}
  p.room = {kind:'inn',name:'private'}
  p.skills.wood = (p.skills.wood || 0) + 2
  observe(a,p,g.now)
  recordAdventure(g,p,'rune','glyph_ember_2')
  const view = adventurers(g,'en').list[0]
  assert.equal(view.bonds[0].name,'Ava')
  assert.equal(view.bonds[0].trust,3)
  assert.equal(view.setbacks.length,1)
  assert.ok(!JSON.stringify(view).includes('private'))
  assert.ok(view.events.some(e=>e.label==='Unyielding'))
  assert.ok(view.events.some(e=>e.kind==='rune'))
  assert.ok(view.events.some(e=>e.kind==='inn'))
  assert.ok(view.skills.some(s=>s.label==='Woodcutting' && s.value-s.from===2))
  assert.equal(view.week.goals,1)
  for(let i=0;i<60;i++) recordAdventure(g,p,i%2?'order':'loss')
  assert.equal(a.chronicle.days[0].events.length,32)
  assert.equal(adventurers(g,'de').list[0].events.length,20)
  g.now+=86400000
  observe(a,p,g.now)
  const next = adventurers(g,'de').list[0]
  assert.equal(next.today.orders,0)
  assert.equal(next.week.orders,30)
  assert.equal(next.week.goals,1)
  g.now+=6*86400000
  assert.equal(adventurers(g,'de').list[0].week.orders,0)
})
