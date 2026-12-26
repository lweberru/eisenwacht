// Runs only on the game host, as an unprivileged systemd OnFailure service.
// No shell, no remote arguments, no generic restart or systemd write access.
import { readFileSync, statSync, statfsSync, realpathSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { request } from 'node:https'
import { setTimeout as sleep } from 'node:timers/promises'
import { backupState } from './backup-state.mjs'
import { action } from './repair.mjs'
import { retryUpload } from '/opt/eichenwacht/current/server/backup-s3.mjs'
const read = (k) => readFileSync(process.env.CREDENTIALS_DIRECTORY + '/' + k)
const options = {
  host: process.env.WATCH_IP,
  servername: 'turmwache.internal',
  port: 8844,
  ca: read('ca'),
  cert: read('cert'),
  key: read('key'),
  method: 'POST',
}
function call(op, body) {
  return new Promise((ok, fail) => {
    const req = request({ ...options, path: '/' + op, signal: AbortSignal.timeout(4500) }, (res) => {
      let data = ''
      res.on('data', (chunk) => {
        data += chunk
        if (data.length > 1000) res.destroy(Error())
      })
      res.on('error', fail)
      res.on('end', () => {
        try {
          if (res.statusCode !== 200) throw Error()
          ok(JSON.parse(data))
        } catch {
          fail(Error())
        }
      })
    })
    req.on('error', fail).end(JSON.stringify(body))
  })
}
const world = '/var/lib/eichenwacht'
const file = world + '/world.json'
const release = realpathSync('/opt/eichenwacht/current')
function preflight(job, bis) {
  const stat = statSync(file),
    fs = statfsSync(world)
  if (
    existsSync('/run/turmwache-pause') ||
    process.env.SAVE_FILE !== file ||
    realpathSync(file) !== file ||
    realpathSync('/opt/eichenwacht/current') !== release ||
    stat.dev === statSync('/').dev ||
    !stat.isFile() ||
    !stat.size ||
    fs.bavail * fs.bsize < 1073741824 ||
    Math.abs(Date.now() - stat.mtimeMs) > 15000 ||
    backupState().job !== job
  )
    throw Error()
  for (const name of ['eichenwacht.service', 'eichenwacht-backup.timer', 'eichenwacht-mcp.service'])
    execFileSync('systemctl', ['is-active', '--quiet', name], { timeout: 1500 })
  if (!Number.isSafeInteger(bis) || Date.now() >= bis) throw Error()
}
async function run() {
  const job = backupState().job
  if (!job) return
  const stop = Date.now() + 17 * 60000
  while (Date.now() < stop && backupState().job === job) {
    let r
    try {
      r = await call('abholen', { job })
    } catch {
      /* an ambiguous claim is never reissued */
    }
    if (!r?.aktion) {
      await sleep(5000)
      continue
    }
    if (r.aktion !== action || r.job !== job || !Number.isSafeInteger(r.fall)) return
    const receipt = { fall: r.fall, job, status: 'gestoppt' }
    try {
      preflight(job, r.bis)
      const result = await retryUpload(() => {
        preflight(job, r.bis)
        receipt.status = 'unklar'
        console.log('Turmwache Upload startet EW-' + r.fall)
      })
      receipt.status = 'geprüft'
      receipt.bytes = result.bytes
      console.log('Turmwache Upload bestätigt ' + job)
    } catch {
      console.warn('EW-' + r.fall + ' · ' + receipt.status)
    }
    const result = await call('ergebnis', receipt)
    if (!result.ok) throw Error()
    return
  }
}
run().catch(() => {
  console.error('Turmwache Rückmeldung unklar, manuell prüfen.')
  process.exitCode = 1
})
