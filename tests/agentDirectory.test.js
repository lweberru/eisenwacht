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
  assert.deepEqual(row.today,{orders:0,gains:0,losses:0})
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
  const totals = {orders:1,gains:2,losses:1}
  assert.deepEqual(adventurers(g,'en').list[0].today,totals)
  const next = new Game(structuredClone(g.db))
  assert.deepEqual(adventurers(next,'de').list[0].today,totals)
  for(let i=0;i<9;i++) {
    g.now += 86400000
    observe(a,p,g.now)
  }
  assert.equal(a.chronicle.days.length,7)
  assert.deepEqual(adventurers(g,'en').list[0].today,{orders:0,gains:0,losses:0})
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
