// The only real action. Neither the model nor a caller can supply a path,
// a command, a destination, or a retention policy.
export const action = 'backup-upload-v1'
export const proposal =
  'Einmal den aktuellen Spielstand verschlüsselt in den eingerichteten Backup-Speicher hochladen und die Objektgröße prüfen. Kein Löschen, kein Neustart. Verursacht kurzzeitig Last und zusätzlichen Speicherbedarf. Alternativ manuell prüfen.'
export function eligible(h, now) {
  return !!(
    h &&
    Number.isFinite(h.time) &&
    Math.abs(now - h.time) < 25000 &&
    h.backupFailed === true &&
    typeof h.retryJob === 'string' &&
    /^[0-9a-f]{32}$/.test(h.retryJob) &&
    h.game &&
    h.timer &&
    h.mcp &&
    h.nginx &&
    h.mounted &&
    h.readonly === false &&
    h.kernel === 0 &&
    h.version &&
    h.start &&
    h.pulse?.feedOK &&
    h.pulseAge != null &&
    h.pulseAge <= 15 &&
    h.tickAge != null &&
    h.tickAge <= 10 &&
    h.saveAge != null &&
    h.saveAge <= 15 &&
    [h.root, h.world, h.releases].every((x) => x?.freiMiB >= 1024 && x.belegt < 90 && x.inodes < 90)
  )
}
export function repairs({ get, run, rows, event, last, clock, enabled }) {
  const find = (id) => get('SELECT * FROM repairs WHERE incident=?', id)
  const match = (r) => {
    const h = last('host')
    return (
      enabled &&
      eligible(h, clock()) &&
      h.retryJob === r.job &&
      h.version === r.version &&
      h.start === r.start
    )
  }
  function propose(id) {
    const h = last('host')
    if (
      !enabled ||
      !eligible(h, clock()) ||
      get('SELECT 1 FROM repairs WHERE job=? OR claimed>?', h.retryJob, clock() - 3600000)
    )
      return false
    run(
      "INSERT INTO repairs(incident,job,version,start,phase) VALUES(?,?,?,?,'offen')",
      id,
      h.retryJob,
      h.version,
      h.start,
    )
    event(id, 'Freigabe angefragt', action + ' · ' + proposal)
    return true
  }
  function finish(id, phase, detail) {
    run('UPDATE repairs SET phase=? WHERE incident=?', phase, id)
    event(id, 'Reparatur · ' + phase, detail)
  }
  function expire(reason) {
    for (const r of rows(`SELECT r.*,i.until,i.vote,i.stable,i.closed FROM repairs r JOIN incidents i
      ON i.id=r.incident WHERE r.phase IN ('offen','freigegeben','reserviert')`)) {
      if (r.phase === 'reserviert') {
        if (clock() - r.claimed > 120000)
          finish(r.incident, 'unklar', 'Ergebnis fehlt. Manuell prüfen, keine Wiederholung.')
      } else if (
        reason ||
        r.closed ||
        r.stable ||
        r.until <= clock() ||
        (r.phase === 'offen' && r.vote) ||
        (r.phase === 'freigegeben' && (r.vote !== 'ja' || clock() - r.approved > 45000)) ||
        !match(r)
      ) {
        run("UPDATE incidents SET vote=coalesce(vote,'verfallen') WHERE id=?", r.incident)
        finish(
          r.incident,
          'verfallen',
          reason || 'Frist, Messwerte oder Betriebslage geändert. Kein Auftrag.',
        )
      }
    }
  }
  function decide(id, yes) {
    run(
      'UPDATE repairs SET phase=?,approved=? WHERE incident=?',
      yes ? 'freigegeben' : 'abgelehnt',
      clock(),
      id,
    )
    event(id, 'Adminentscheidung über DOT', action + (yes ? ' · einmal freigegeben' : ' · abgelehnt'))
  }
  function worker(op, { job, fall, status, bytes }) {
    expire()
    if (op === 'abholen') {
      if (typeof job !== 'string') return {}
      const r = get(
        `SELECT r.*,i.until FROM repairs r JOIN incidents i ON i.id=r.incident
        WHERE r.job=? AND r.phase='freigegeben' AND i.topic='Backup' AND i.vote='ja' AND i.closed IS NULL AND i.stable IS NULL`,
        job,
      )
      if (!r || !match(r) || r.until <= clock()) return {}
      run("UPDATE repairs SET phase='reserviert',claimed=? WHERE incident=?", clock(), r.incident)
      event(
        r.incident,
        'Versuch reserviert',
        action + ' · Einmalauftrag verbraucht. Keine automatische Wiederholung.',
      )
      return { fall: r.incident, aktion: action, job, bis: Math.min(r.until, clock() + 10000) }
    }
    const r = find(fall)
    if (op !== 'ergebnis' || !r || r.job !== job || r.phase !== 'reserviert') return { ok: false }
    if (status === 'geprüft' && Number.isSafeInteger(bytes) && bytes > 0)
      finish(fall, status, 'Upload bestätigt, Objektgröße geprüft (' + bytes + ' Bytes). Kein Löschlauf.')
    else if (status === 'gestoppt') finish(fall, status, 'Lokale Vorprüfung abgebrochen. Kein Upload.')
    else finish(fall, 'unklar', 'Upload oder Objektprüfung ohne Bestätigung. Manuell prüfen.')
    return { ok: true }
  }
  return { find, propose, expire, decide, worker }
}
