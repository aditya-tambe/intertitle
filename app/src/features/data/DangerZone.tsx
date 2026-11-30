/**
 * Danger zone (PLAN F8): erase every local row, behind a typed confirmation.
 * A local wipe, not a synced deletion: an account copy downloads again on the next sync.
 * Changes still waiting to sync are pushed first when signed in and online; if
 * any are left, the copy says so and a second press is needed to drop them.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { eraseLocalData } from '../../db/backup'
import { pendingCount } from '../../db/outbox'
import { useSyncStatus } from '../../lib/syncStatus'
import { useOnline } from '../../lib/useOnline'
import { syncNow } from '../sync/engine'
import { useEntryCount } from '../../db/entries'
import { paths } from '../../lib/routes'
import { plural } from '../../lib/text'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/TextField'
import { useToast } from '../../ui/Toast'
import { SectionHeader } from '../../ui/bits'
import { ERASE_WORD, eraseConfirmed } from './erase'
import { resetImport } from './importState'
import './data.css'

export function DangerZone() {
  const toast = useToast()
  const navigate = useNavigate()
  const count = useEntryCount()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  /** Pressed once with changes that couldn't be sent: the next press erases anyway. */
  const [warned, setWarned] = useState(false)
  const status = useSyncStatus()
  const online = useOnline()
  const syncing = status.state !== 'off'
  const ok = eraseConfirmed(typed)

  const onErase = async () => {
    if (!ok) return
    setBusy(true)
    try {
      if (syncing && !warned) {
        if (online && status.pending > 0) await syncNow()
        const left = await pendingCount()
        if (left > 0) {
          setWarned(true)
          toast.show({ text: `${plural(left, 'change')} couldn’t be sent. Press Erase again to lose ${left === 1 ? 'it' : 'them'}.` })
          return
        }
      }
      await eraseLocalData()
      setWarned(false)
      resetImport()
      setTyped('')
      toast.show({ text: 'Erased. The archive starts again at No. 0001.' })
      navigate(paths.today, { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="data-section" aria-labelledby="data-danger">
      <SectionHeader id="data-danger" label="Danger zone" />
      <div className="data-body">
        <p className="type-body text-ink-2">
          Erase everything on this device: {count == null ? 'your entries' : plural(count, 'entry', 'entries')}, the watchlist, cached films and import history. This can't be undone. If you sync, the copy in your
          account isn't touched and downloads again next time.
        </p>
        {syncing && status.pending > 0 && (
          <p className="type-body mt-2 text-ink" role={warned ? 'alert' : undefined}>
            {plural(status.pending, 'change')} {status.pending === 1 ? 'hasn’t' : 'haven’t'} reached your account yet.{' '}
            {warned ? 'Erasing now loses them for good.' : online ? 'They’re sent before anything is erased.' : 'You’re offline: erasing now would lose them.'}
          </p>
        )}
        <div className="danger-row">
          <TextField label={`Type ${ERASE_WORD} to confirm`} value={typed} onChange={setTyped} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          <Button variant="danger" onClick={() => void onErase()} disabled={!ok || busy}>
            {warned ? 'Erase anyway' : 'Erase all local data'}
          </Button>
        </div>
      </div>
    </section>
  )
}
