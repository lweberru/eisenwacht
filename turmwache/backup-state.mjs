import { execFileSync } from 'node:child_process'
export function backupState() {
  const values = execFileSync(
    'systemctl',
    [
      'show',
      'eichenwacht-backup.service',
      '-p',
      'Result,ActiveState,ExecMainCode,ExecMainStatus,InvocationID',
    ],
    { encoding: 'utf8', timeout: 3000 },
  )
  const unit = Object.fromEntries(
    values
      .trim()
      .split('\n')
      .map((l) => l.split('=')),
  )
  if (!unit.Result || !unit.ActiveState) throw Error('Kein Dienststatus')
  const temporary =
    unit.ActiveState === 'failed' &&
    unit.Result === 'exit-code' &&
    unit.ExecMainCode === '1' &&
    unit.ExecMainStatus === '75' &&
    /^[a-f0-9]{32}$/.test(unit.InvocationID)
  return { failed: unit.Result !== 'success', job: temporary ? unit.InvocationID : null }
}
