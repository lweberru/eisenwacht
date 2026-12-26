import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { journal } from './journal.mjs'
import { classify } from './triage.mjs'
import { host } from './monitor.mjs'
test('Fristen, Wiederanlauf, Einmalentscheidung, Rückfall, keine Ausführung', (t) => {
  let time = Date.now()
  const dir = mkdtempSync(tmpdir() + '/watch-')
  const open = () => journal(dir + '/db', () => time)
  let j = open()
  t.after(() => {
    j.close()
    rmSync(dir, { recursive: true, force: true })
  })
  j.check('MCP', true, 'down', 60000)
  assert.equal(j.access('updates').offen.length, 0)
  time += 60001
  j.check('MCP', true, 'down', 60000)
  j.check('MCP', true, 'down', 60000)
  const { offen, stand } = j.access('updates')
  assert.equal(offen.length, 1)
  j.close()
  j = open()
  const args = { ...offen[0], wahl: 'ja' }
  assert.equal(j.access('entscheidung', { ...args, anfrage: 'falsch' }).angenommen, false)
  const r = j.access('entscheidung', args)
  assert.ok(r.angenommen && !r.ausfuehrung)
  assert.equal(j.access('entscheidung', args).angenommen, false)
  assert.ok(j.access('updates', { seit: stand }).ereignisse.length > 0)
  j.check('MCP', false)
  time += 600001
  j.check('MCP', false)
  j.check('MCP', true, 'Rückfall')
  assert.ok(!j.access('updates').offen[0].anfrage)
  assert.equal(j.access('vorfall', { fall: 2 }).frueher[0].entscheidung, 'ja')
  j.check('Spiel', true, 'down')
  const two = j.access('updates').offen[0]
  time += 900001
  assert.ok(!j.access('entscheidung', { ...two, wahl: 'ja' }).angenommen)
  assert.equal(j.access('vorfall', two).entscheidung, 'abgelaufen')
  j.check('Backup', true, 'alt')
  const b = j.access('updates').offen[0]
  j.check('Backup', false)
  assert.ok(!j.access('entscheidung', { ...b, wahl: 'ja' }).angenommen)
  j.check('nginx', true, 'inaktiv')
  assert.ok(j.access('entscheidung', { ...j.access('updates').offen[0], wahl: 'nein' }).angenommen)
})
test('Gesunde Homepage verbirgt keinen Speicher- oder Tickfehler', () => {
  const j = journal(':memory:')
  const fs = { belegt: 8, inodes: 1, freiMiB: 8000 }
  const h = {
    time: Date.now(),
    root: fs,
    releases: fs,
    world: fs,
    game: true,
    nginx: true,
    mcp: true,
    mounted: true,
    timer: true,
    backup: 'ok',
    pulse: {},
    saveAge: 31,
    tickAge: 25,
  }
  host(j, h)
  assert.ok(j.active('Speicherung kritisch') && j.active('Tick'))
  assert.throws(() => host(j, { ...h, time: 0 }))
  j.close()
})
test('Meldungen sind Hinweise, keine Aufträge', () => {
  assert.equal(classify('Rune fehlt'), 'Bug oder unklar')
  assert.equal(classify('Server offline'), 'Betriebsverdacht')
  assert.equal(classify('mein Passwort, Server offline'), 'vertraulich')
})

test('Veraltete Messwerte und geänderte Lage entwerten Probeentscheidungen', () => {
  let t = Date.now()
  const j = journal(':memory:', () => t)
  j.sample('host', { cpu: 35, ramFrei: 20 })
  j.sample('extern', { https: true, buildPasst: true })
  const d = j.report()
  assert.equal(d.pruefungen, 1)
  assert.equal(d.erfolgreich, 1)
  assert.equal(d.cpuSpitze, 35)
  j.check('Backup', true, 'Test')
  const [b] = j.access('updates').offen
  t += 40000
  assert.equal(j.access('entscheidung', { ...b, wahl: 'ja' }).angenommen, false)
  assert.equal(j.access('vorfall', b).entscheidung, 'verfallen')
  j.close()
})

import { createHmac } from 'node:crypto'
import { subscriptions } from './push.mjs'
import { destination, publicAddress } from './webhook.mjs'

function receiver(t) {
  const dir = mkdtempSync(tmpdir() + '/receiver-')
  let now = Date.now()
  const clock = () => now
  const j = journal(':memory:', clock)
  const owner = 'a'.repeat(64)
  const key = Buffer.alloc(32, 42)
  const delivery = {
    mode: 'webhook',
    url: 'https://chatgpt.com/example',
    secret: 'whsec_' + key.toString('base64'),
  }
  const messages = []
  const open = () =>
    subscriptions(dir + '/push.sqlite', j, {
      clock,
      send: async (url, req) => {
        messages.push(req)
        return { status: r.status, text: r.echo ? req.body : '{}' }
      },
    })
  let push = open()
  t.after(() => {
    push.close()
    j.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const r = {
    j,
    messages,
    delivery,
    status: 200,
    echo: true,
    advance: (ms) => (now += ms),
    tick: () => push.tick(),
    restart: () => {
      push.close()
      push = open()
    },
    sync: (enabled = true) =>
      push.handle('push-sync', { sessions: enabled ? [{ owner, until: now + 600000 }] : [] }),
    sub: (kind = 'stoerung', extra = {}) =>
      push.handle('push-subscribe', {
        owner,
        params: { name: 'betrieb.' + kind, arguments: {}, delivery, ...extra },
      }),
    verify: ({ headers: h, body }, id) => {
      const mac = createHmac('sha256', key)
        .update([h['webhook-id'], h['webhook-timestamp'], body].join('.'))
        .digest('base64')
      assert.equal(h['webhook-signature'], 'v1,' + mac)
      assert.equal(h['x-mcp-subscription-id'], id)
      assert.ok(!body.includes('privat'))
      const event = JSON.parse(body)
      if (event.eventId) assert.equal(event.eventId, h['webhook-id'])
      return event
    },
  }
  return r
}
test('Signierte Ereignisse, Verlängerung ohne Duplikate, nur neue Fälle und minimale Nutzdaten', async (t) => {
  const r = receiver(t)
  r.j.check('Backup', true, 'privat')
  await r.sync()
  const ids = {}
  for (const name of ['freigabe_noetig', 'stoerung', 'erholt', 'rueckfall', 'abgeschlossen']) {
    const { result } = await r.sub(name)
    ids['betrieb.' + name] = result.id
    assert.deepEqual((await r.sub(name)).result, result)
  }
  assert.equal(r.messages.length, 1)
  assert.equal(r.verify(r.messages.shift(), ids['betrieb.freigabe_noetig']).type, 'verification')
  const fall = r.j.check('Spiel', true, 'privat')
  await r.tick()
  for (const failed of [false, true, false]) {
    r.j.check('Spiel', failed, 'privat')
    await r.tick()
  }
  r.advance(600001)
  r.j.check('Spiel', false)
  await r.sync()
  await r.tick()
  await r.tick()
  const received = r.messages.map((m) => {
    const { name, data } = r.verify(m, ids[JSON.parse(m.body).name])
    assert.deepEqual(data, { fall, status: name.slice(8) })
    return data.status
  })
  assert.deepEqual(
    received.sort(),
    ['freigabe_noetig', 'stoerung', 'erholt', 'rueckfall', 'erholt', 'abgeschlossen'].sort(),
  )
})
test('Neustart und vorübergehender Ausfall behalten Ereignis-ID und erneuern die Signatur', async (t) => {
  const r = receiver(t)
  await r.sync()
  const {
    result: { id },
  } = await r.sub()
  r.messages.length = 0
  r.j.check('Spiel', true, 'privat')
  r.status = 503
  await r.tick()
  r.restart()
  r.status = 202
  r.advance(4999)
  await r.tick()
  assert.equal(r.messages.length, 1)
  r.advance(1)
  await r.tick()
  await r.tick()
  assert.equal(r.messages.length, 2)
  const [a, b] = r.messages
  assert.deepEqual(r.verify(a, id), r.verify(b, id))
  assert.notEqual(a.headers['webhook-signature'], b.headers['webhook-signature'])
})
test('Ausbleibende Rechteprüfung pausiert, Widerruf entfernt dauerhaft, erledigte und abgelaufene Anfragen entfallen', async (t) => {
  const r = receiver(t)
  await r.sync()
  await r.sub()
  await r.sub('freigabe_noetig')
  await r.sub('erholt', { ttlMs: 1000 })
  r.messages.length = 0
  r.advance(600001)
  r.j.check('Spiel', true, 'privat')
  r.j.check('Spiel', false)
  r.j.check('MCP', true, 'privat')
  await r.tick()
  assert.equal(r.messages.length, 0)
  r.advance(900001)
  await r.sync()
  await r.tick()
  await r.tick()
  assert.deepEqual(
    r.messages.map((m) => JSON.parse(m.body).name),
    ['betrieb.stoerung', 'betrieb.stoerung'],
  )
  await r.sync(false)
  await r.sync()
  r.j.check('Backup', true, 'privat')
  await r.tick()
  assert.equal(r.messages.length, 2)
})
test('Zielprüfung, Challenge und Fehler ohne Wiederholung', async (t) => {
  const r = receiver(t)
  for (const url of [
    'http://chatgpt.com',
    'https://chatgpt.com.example',
    'https://openai.com:444',
    'https://user@openai.com',
    'https://127.0.0.1',
  ])
    assert.throws(() => destination(url))
  for (const address of ['127.0.0.1', '10.1.1.2', '169.254.169.254', '::1', '224.1.1.1'])
    assert.throws(() => publicAddress([{ address: '1.1.1.1' }, { address }]))
  assert.ok((await r.sub()).error)
  await r.sync()
  assert.ok((await r.sub('stoerung', { delivery: { ...r.delivery, secret: 'whsec_x' } })).error)
  assert.ok((await r.sub('stoerung', { arguments: { extra: 1 } })).error)
  assert.equal(r.messages.length, 0)
  r.echo = false
  assert.ok((await r.sub()).error)
  r.j.check('Backup', true, 'privat')
  await r.tick()
  assert.equal(r.messages.length, 1)
  r.echo = true
  await r.sub()
  r.messages.length = 0
  for (const [topic, status] of [
    ['Spiel', 413],
    ['MCP', 410],
    ['Host', 200],
  ]) {
    r.status = status
    r.j.check(topic, true, 'privat')
    await r.tick()
    r.advance(10000)
    await r.tick()
  }
  assert.equal(r.messages.length, 2)
})
