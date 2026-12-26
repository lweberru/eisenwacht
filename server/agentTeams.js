import { rank } from '../client/progression.js'
import { combatTime } from '../client/survival.js'
import { relationship } from './agentBonds.js'
import { huntReady, sameDefeat } from './agentHunts.js'
import { halt } from './navigation.js'

// Use the same contacts as the team panel. Rank only by the public size and
// the relationship with the local contact. A distant leader isn't scouted.
function apply(g, r, call, requestedTeam) {
  const { s, profile } = r
  const { p } = s
  const { now, teams } = g
  let best, score = -Infinity
  for (const { team, member, leader, size } of teams.localTeams(s)) {
    if (requestedTeam && requestedTeam !== team) continue
    if (leader.nextApplicant > now || leader.askedBy?.get(p.id) > now) continue
    const bond = relationship(profile, member.p.id, now)?.value || 0
    if (bond < 0) continue
    const value = bond + Math.min(size, 3) * (call?.boss ? 5 : 1)
    if (value > score) {
      score = value
      best = { team, leader }
    }
  }
  if (!best) return false
  const { team, leader } = best
  g.handle(s, { op: 'team', action: 'requestJoin', id: team })
  const req = teams.applications.get(p.id)
  if (!req || req.team !== team) return false
  // Only public event labels are forwarded. No text from private requests.
  req.reason = call?.name
  const mission = r.mission
  req.current = () => {
    if (p.mount || p.boat || combatTime(p, g.now) || profile.retrieval || r.mission !== mission) return false
    if (mission && (mission.until <= g.now || g.online.get(mission.caller)?.p.team !== team)) return false
    if (call?.event) return g.events.data.active === call.event && call.event.expires > g.now
    if (!call?.boss) return true
    const boss = g.hunts.boss
    return boss === call.goal && boss.until > g.now && boss.hp > 0 && r.bossWarning !== call.id &&
      (!!mission || (huntReady(p) && !sameDefeat(g, p, boss)))
  }
  leader.nextApplicant = now + (leader.p.automated ? 2000 : 90000)
  leader.askedBy ??= new Map()
  for (const [id, until] of leader.askedBy) if (until <= now) leader.askedBy.delete(id)
  leader.askedBy.set(p.id, now + 900000)
  r.inviteAt = now + r.style.invite
  r.askAt = now + 60000
  return true
}

export function seekTeam(g, r, call, order) {
  const { s, profile } = r
  const { p } = s
  if (p.team || p.mount || p.boat || profile.retrieval || combatTime(p, g.now)) return false
  const { now, teams } = g
  let req = teams.applications.get(p.id)
  if (req && !teams.validRequest(req)) {
    g.handle(s, { op: 'team', action: 'withdrawJoin', id: req.id })
    return false
  }
  if (!req) {
    if (r.companion?.until > now || r.restUntil > now || r.askAt > now || s.invite) return false
    const boss = g.hunts.boss
    const interested = !order && boss?.hp > 0 && boss.until > now && rank(p,p.weapon) >= 60 &&
      r.bossWarning !== boss.id && !sameDefeat(g,p,boss)
    if (interested) profile.huntGoal = boss.type
    const hunt = interested && huntReady(p)
    if (order && (!order.call || !order.caller.team)) return false
    if (!order && !call && !hunt && (r.inviteAt > now || (boss && r.bossWarning === boss.id))) return false
    const goal = hunt ? { boss: true, id: boss.id, name: 'Weltboss · ' + boss.title, goal: boss } : call
    if (r.searchId === goal?.id && r.scanAt > now) return false
    r.searchId = goal?.id
    r.scanAt = now + (goal ? 9000 : r.style.invite)
    if (!apply(g, r, goal, order?.caller.team)) return false
    req = teams.applications.get(p.id)
  }
  r.task = 'Wartet auf Teambeitritt' + (req.reason ? ' · ' + req.reason : '')
  r.reason = 'Beitrittsanfrage offen'
  halt(g,r)
  return true
}
