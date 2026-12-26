// The private profile owns the ledger. Only categorical events ever enter it.
// Use UTC calendar days so a restart or DST change cannot duplicate a day.
import { catalog, skillValue } from '../client/progression.js'
import { runeItems, words } from '../client/runeLore.js'
import { species } from '../client/depths.js'

export const day = now => Math.floor(now / 86400000)
const skills = Object.keys(catalog)
const readSkills = p => Object.fromEntries(skills.map(k => [k, skillValue(p,k)]))
const milestones = (a,p) => ({
  party: !!p.team, inn: p.room?.kind === 'inn',
  goal: a.completed ? a.completed.skill + '/' + a.completed.target : '',
  word: a.lastWord || '',
})

function ledger(a,p,now) {
  const date = day(now)
  const log = a.chronicle ??= { since:now, days:[], last:milestones(a,p) }
  if (log.days[0]?.date !== date) {
    log.days = log.days.filter(d => d.date > date - 7 && d.date < date)
    log.days.unshift({date, orders:0, wins:0, bosses:0, losses:0, goals:0, gains:0, events:[]})
  }
  return log
}

function add(d,now,kind,key) {
  const previous = d.events[0]
  if (previous?.kind === kind && previous.key === key && now - previous.at < 60000) {
    previous.count++
    previous.at = now
  } else {
    d.events.unshift({at:now,kind,key,count:1})
    if (d.events.length > 32) d.events.pop()
  }
}

// Called at the actual reward, hand-in or death, including several in one tick.
export function recordAdventure(g,p,kind,key) {
  if (!p.automated || g.arena) return
  const a = g.agents?.active.get(p.id)?.profile
  if (!a?.enabled) return
  const d = ledger(a,p,g.now).days[0]
  if (kind === 'order') d.orders++
  else if (kind === 'rune') {
    if (!Object.hasOwn(runeItems,key) || runeItems[key].tier < 2) return
  } else {
    if (kind === 'loss' || kind === 'bossLoss') d.losses++
    else if (kind === 'win' || kind === 'boss') {
      d.wins++
      if (kind === 'boss') d.bosses++
    } else return
    if (!Object.hasOwn(species,key)) key = undefined
  }
  add(d,g.now,kind,key)
}

// Coalesce practice increments. Initial values and restarts grant no progress.
export function observe(a,p,now) {
  if (!a.enabled || p?.automated !== true) return
  const log = ledger(a,p,now), d = log.days[0]
  const last = log.last, current = milestones(a,p)
  for (const k of ['party','inn'])
    if (current[k] && !last[k]) add(d,now,k)
  if (current.goal && last.goal !== current.goal) {
    d.goals++
    add(d,now,'goal',a.completed.skill)
  }
  if (current.word !== last.word && words.some(w => w.id === current.word))
    add(d,now,'word',current.word)
  log.last = current
  d.start ??= log.values || readSkills(p)
  const values = readSkills(p)
  if (log.values) for (const k of skills) {
    const before = Math.floor(log.values[k]), after = Math.floor(values[k])
    if (after > before) {
      d.gains += after - before
      add(d,now,'rank',k)
    }
  }
  log.values = values
}
