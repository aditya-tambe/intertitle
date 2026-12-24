/**
 * /settings/data → "your data.": Letterboxd import (#import), Letterboxd CSV export (#export), the full JSON
 * backup and restore (#backup), and erase everything behind a typed word (#erase).
 */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { eraseLocalData, isBackup, restoreBackup, type Backup } from '../../db/backup'
import { useEntryCount } from '../../db/entries'
import { useMeta } from '../../db/meta'
import { pendingCount } from '../../db/outbox'
import { formatFullDate, toLocalDate } from '../../lib/dates'
import { paths } from '../../lib/routes'
import { reportStorageError } from '../../lib/storage'
import { useSyncStatus } from '../../lib/syncStatus'
import { plural } from '../../lib/text'
import { useOnline } from '../../lib/useOnline'
import { Seg } from '../../look/Seg'
import { toast } from '../../look/toastStore'
import { SubHead, TextField, Toggle } from '../settings/parts'
import { count as fmt } from '../settings/format'
import { syncNow } from '../sync/engine'
import { holdUpdates } from '../../components/updateHold'
import { ERASE_WORD, eraseConfirmed } from './erase'
import { downloadBackup, downloadLetterboxdCsv, previewLetterboxdExport, type LetterboxdExportChoice } from './exporter'
import { ImportBlock } from './ImportBlock'
import { IMPORTED_IDS_KEY } from './importer'
import { getImportState, resetImport, useImportState } from './importState'
import './data.css'

const fullDate = (ms: number) => formatFullDate(toLocalDate(new Date(ms))).toLowerCase()

function ExportBlock() {
  const [scope, setScope] = useState<LetterboxdExportChoice['scope']>('new')
  const [skipImported, setSkipImported] = useState(true)
  const [busy, setBusy] = useState(false)
  const imported = useMeta<string[]>(IMPORTED_IDS_KEY, [])
  const preview = useLiveQuery(() => previewLetterboxdExport({ scope, skipImported }), [scope, skipImported])
  const count = preview?.count ?? 0
  // from the entries themselves, so an export made on another device counts too
  const lastAt = preview?.lastAt ?? null
  const onExport = async () => {
    setBusy(true)
    try {
      const res = await downloadLetterboxdCsv({ scope, skipImported })
      if (!res) return
      if (res.count) toast(`${fmt(res.count, 'film')} exported. import the file on letterboxd.`, { action: { label: 'open letterboxd', onClick: () => window.open('https://letterboxd.com/import/', '_blank', 'noopener') }, ms: 8000 })
      else toast('nothing to export.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="blk light" id="export" aria-labelledby="ex-h">
      <h2 className="disp sec-t" id="ex-h">
        export.
      </h2>
      <p className="set-p">a csv in letterboxd's import format: tmdb id, title, year, rating, date, rewatch, tags and review. shows stay here; letterboxd is films only.</p>
      <div className="setrows data-rows">
        <div className="setrow set-choice">
          <span className="sr-txt">
            <b className="disp h4">which entries</b>
          </span>
          <Seg
            label="Which entries"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'new', label: 'new since last time' },
              { value: 'all', label: 'everything' },
            ]}
          />
          <p className="cap mo-cap">{lastAt ? `last export ${fullDate(lastAt)}.` : "you haven't exported yet, so new means everything."}</p>
        </div>
        {((imported?.length ?? 0) > 0 || (preview?.fromLetterboxd ?? 0) > 0) && <Toggle on={skipImported} label="leave out letterboxd's own" sub="films that came from a letterboxd import are already there." onChange={setSkipImported} />}
      </div>
      <div className="set-btns">
        <button className="btn primary" type="button" onClick={() => void onExport()} disabled={busy || !count}>
          download csv ↓
        </button>
      </div>
      <p className="cap set-note" aria-live="polite">
        {preview == null
          ? ''
          : count
            ? `${fmt(count, 'film')} to export${preview.skippedTv ? ` · ${fmt(preview.skippedTv, 'tv entry', 'tv entries')} left out` : ''}.`
            : skipImported && preview.fromLetterboxd
              ? `all ${fmt(preview.fromLetterboxd, 'entry', 'entries')} came from letterboxd. switch the toggle off to export them anyway.`
              : scope === 'new' && lastAt
                ? 'nothing new since your last export.'
                : 'no films to export yet.'}
      </p>
    </section>
  )
}

function BackupBlock() {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<{ b: Backup; name: string } | null>(null)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onDownload = async () => {
    const res = await downloadBackup()
    if (!res) return
    toast(`backup saved: ${fmt(res.entries, 'entry', 'entries')}, ${plural(res.watchlist, 'watchlist film')}.`)
  }
  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!isBackup(parsed)) throw new Error('not a backup')
      setPending({ b: parsed, name: file.name })
      setMode('merge')
    } catch {
      setError(`${file.name} isn't a love, cinema backup.`)
    }
  }
  const onRestore = async () => {
    if (!pending) return
    setBusy(true)
    const release = holdUpdates() // a reload mid-restore would leave it half written
    try {
      const res = await restoreBackup(pending.b, { mode })
      toast(res.entries + res.watchlist ? `restored: ${fmt(res.entries, 'entry', 'entries')} and ${plural(res.watchlist, 'watchlist film')} updated.` : 'restored. this device was already up to date.')
      setPending(null)
    } catch (err) {
      setError(
        reportStorageError(err)
          ? "this device ran out of room, so the restore didn't finish. your diary is unchanged. cached posters were cleared; try again."
          : "the restore didn't finish. your diary is unchanged.",
      )
    } finally {
      release()
      setBusy(false)
    }
  }
  const b = pending?.b
  return (
    <section className="blk dark" id="backup" aria-labelledby="bk-h">
      <h2 className="disp sec-t" id="bk-h">
        backup.
      </h2>
      <p className="set-p">every entry, the watchlist and the films they point to, in one file. how the app looks stays with this browser.</p>
      <div className="set-btns">
        <button className="btn primary" type="button" onClick={() => void onDownload()}>
          download backup ↓
        </button>
        <button className="btn ghost" type="button" onClick={() => input.current?.click()} disabled={busy}>
          restore from a file ↑
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            void onFile(f)
          }}
        />
      </div>
      {b && (
        <div className="set-confirm" role="group" aria-label="Restore this backup">
          <h3 className="disp h4 set-k">restore {pending.name}?</h3>
          <p className="set-p">
            from {fullDate(b.exportedAt)}: {plural(b.entries.filter((e) => !e.deletedAt).length, 'entry', 'entries')} and {plural(b.watchlist.filter((w) => !w.deletedAt).length, 'watchlist film')}.
          </p>
          <div className="setrows">
            <div className="setrow set-choice">
              <Seg
                label="When restoring"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'merge', label: 'merge' },
                  { value: 'replace', label: 'replace' },
                ]}
              />
              <p className="cap mo-cap">{mode === 'merge' ? 'adds what is missing and keeps the newer copy of anything in both. nothing is removed.' : 'this device will match the backup exactly. entries that are not in it are removed (and the removal syncs).'}</p>
            </div>
          </div>
          <div className="set-btns">
            <button className="btn popb" type="button" onClick={() => void onRestore()} disabled={busy}>
              {busy ? 'restoring…' : mode === 'replace' ? 'replace with this backup' : 'restore'}
            </button>
            <button className="btn ghost" type="button" onClick={() => setPending(null)} disabled={busy}>
              cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="set-err" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function EraseBlock() {
  const navigate = useNavigate()
  const count = useEntryCount()
  const status = useSyncStatus()
  const online = useOnline()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  /** Pressed once with changes that couldn't be sent: the next press erases anyway. */
  const [warned, setWarned] = useState(false)
  const syncing = status.state !== 'off'
  const ok = eraseConfirmed(typed)
  /** An import still writing would put films back after the erase: wait for it. */
  const importing = useImportState().s === 'running'
  const onErase = async () => {
    if (!ok || getImportState().s === 'running') return
    setBusy(true)
    const release = holdUpdates() // nor mid-erase
    try {
      if (syncing && !warned) {
        if (online && status.pending > 0) await syncNow()
        const left = await pendingCount()
        if (left > 0) {
          setWarned(true)
          toast(`${plural(left, 'change')} couldn't be sent. press erase again to lose ${left === 1 ? 'it' : 'them'}.`)
          return
        }
      }
      await eraseLocalData()
      setWarned(false)
      resetImport()
      setTyped('')
      toast('erased. a clean slate.')
      navigate(paths.today, { replace: true })
    } finally {
      release()
      setBusy(false)
    }
  }
  return (
    <section className="blk light set-danger" id="erase" aria-labelledby="er-h">
      <h2 className="disp sec-t" id="er-h">
        erase.
      </h2>
      <p className="set-p">
        everything on this device: {count == null ? 'your entries' : fmt(count, 'entry', 'entries')}, the watchlist, cached films and import history. it can't be undone. if you sync, the copy in your account isn't touched and comes back next time.
      </p>
      {syncing && status.pending > 0 && (
        <p className="set-p" role={warned ? 'alert' : undefined}>
          {plural(status.pending, 'change')} {status.pending === 1 ? "hasn't" : "haven't"} reached your account yet.{' '}
          {warned ? 'erasing now loses them for good.' : online ? "they're sent before anything is erased." : "you're offline: erasing now would lose them."}
        </p>
      )}
      {importing && (
        <p className="set-p" role="status">
          an import is still running. erase once it finishes, or films would come back afterwards.
        </p>
      )}
      <div className="set-form">
        <TextField label={`type ${ERASE_WORD.toLowerCase()} to confirm`} value={typed} onChange={setTyped} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        <div className="set-btns">
          <button className="btn primary" type="button" onClick={() => void onErase()} disabled={!ok || busy || importing}>
            {busy ? 'erasing…' : warned ? 'erase anyway' : 'erase everything'}
          </button>
        </div>
      </div>
    </section>
  )
}

export function DataPage() {
  const { hash } = useLocation()
  useEffect(() => {
    if (!hash) return
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 120)
    return () => clearTimeout(t)
  }, [hash])
  return (
    <>
      <SubHead title="your data." cap="bring your letterboxd history in, take a copy out, or start again." />
      <ImportBlock />
      <ExportBlock />
      <BackupBlock />
      <EraseBlock />
    </>
  )
}
