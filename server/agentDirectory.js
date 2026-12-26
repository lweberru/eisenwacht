import { equipmentView } from './../client/gear.js'
import { appearance } from './../client/appearance.js'
import { createHash } from 'node:crypto'
import { catalog, weapons } from '../client/progression.js'
import { combatTime } from '../client/survival.js'
import { t } from '../client/i18n.js'
import { profiles, traits, ethics } from '../client/agents.js'
import { progress } from './agentGoals.js'
import { day } from './agentChronicle.js'

const publicId = p => createHash('sha256').update('adventurer/' + p.id).digest('hex').slice(0,20)
const pick = (options,key) => Object.hasOwn(options,key) ? key : undefined
const number = n => Number.isFinite(n) ? n : 0
const labels = {quest:['Aufträge','Orders'],ride:['Reittier','Mount'],tame:['Begleiter','Companion']}
function goalLabel(k,lang) {
  return Object.hasOwn(labels,k) ? labels[k][Number(lang==='en')] :
    pick(catalog,k) && t(catalog[k][0],lang)
}

// Never pass through a task, reason, story or admin report. These may name players.
function activity(p,r,fighting,lang) {
  if (!r) return 'sleep'
  if (p.death) return 'recover'
  if (p.jail) return 'jail'
  if (fighting) return 'fight'
  if (p.room?.kind === 'inn') return 'inn'
  const task = r.task || ''
  if (/^(Wartet .*Team|Sucht .*Team|Sucht .*Verstärkung|Wartet auf Verstärkung)/.test(task)) return 'recruit'
  if (/^(Folgt|Begleitet|Bleibt bei)/.test(task)) return 'follow'
  if (/^(Holt Luft|Erholt|Rastet)/.test(task)) return 'rest'
  if (/^(Stellt |Bereitet Ausrüstung)/.test(task)) return 'craft'
  if (/^(Kauft |Auf dem Weg zum Markt)/.test(task)) return 'shop'
  if (/^(Auftrag|Liefert bei )/.test(task)) return 'quest'
  if (/^(Sammelt |Erntet )/.test(task)) return 'gather'
  if (pick(catalog,r.intent) && task === catalog[r.intent][0]) return t(catalog[r.intent][0],lang)
  return 'travel'
}

export function adventurers(g,lang) {
  const date = day(g.now), list = []
  for (const [key,a] of Object.entries(g.agents.profiles)) {
    const p = g.db.players[key]
    if (p?.automated !== true || !a.enabled) continue
    const r = g.agents.active.get(p.id)
    const fighting = !!r && combatTime(p,g.now) > 0
    const goal = a.goal, label = goal && goalLabel(goal.skill,lang)
    const today = a.chronicle?.days.find(d => d.date === date)
    const look = appearance(p.look)
    const role = equipmentView(p).armor ? 0 : p.weapon === 'magic' || p.outfit >= 3 ? 2 : 1
    list.push({
      face:look.race * 6 + role * 2 + Number(look.gender === 1),
      id:publicId(p), name:p.name, profile:pick(profiles,a.profile), ethic:pick(ethics,a.ethic),
      traits:Object.fromEntries(Object.keys(traits).map(k => [k,number(a.traits[k])])),
      karma:number(p.karma), weapon:pick(weapons,p.weapon) && t(weapons[p.weapon].name,lang),
      awake:!!r, fighting, party:g.teams.members(p).length > 1, activity:activity(p,r,fighting,lang),
      goal:label ? {label,value:number(progress(p,goal)),target:number(goal.target)} : undefined,
      since:number(a.chronicle?.since) || g.now,
      today:{orders:number(today?.orders), gains:number(today?.gains), losses:number(today?.losses)},
    })
  }
  return {at:g.now, list}
}

export function directoryCache(g) {
  const cache = new Map()
  return lang => {
    const old = cache.get(lang)
    if (old && old.until > g.now && old.date === day(g.now)) return old.body
    const body = Buffer.from(JSON.stringify(adventurers(g,lang)))
    cache.set(lang,{body,until:g.now + 60000,date:day(g.now)})
    return body
  }
}
