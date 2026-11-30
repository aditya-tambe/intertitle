/**
 * Export (PLAN F8): the Letterboxd CSV (films only, by default only what's new
 * since the last export) and the full JSON backup with restore.
 */
import { useId, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { isBackup, restoreBackup, type Backup } from '../../db/backup'
import { MetaKeys, useMeta } from '../../db/meta'
import { formatFullDate, toLocalDate } from '../../lib/dates'
import { plural } from '../../lib/text'
import { Button } from '../../ui/Button'
import { useConfirm } from '../../ui/Confirm'
import { Icon } from '../../ui/Icon'
import { Segmented } from '../../ui/Segmented'
import { Toggle } from '../../ui/Toggle'
import { useToast } from '../../ui/Toast'
import { SectionHeader } from '../../ui/bits'
import { downloadBackup, downloadLetterboxdCsv, previewLetterboxdExport, type LetterboxdExportChoice } from './exporter'
import { IMPORTED_IDS_KEY } from './importer'
import './data.css'

const fullDate = (ms: number) => formatFullDate(toLocalDate(new Date(ms)))

export function ExportPanel() {
  const toast = useToast()
  const [scope, setScope] = useState<LetterboxdExportChoice['scope']>('new')
  const [skipImported, setSkipImported] = useState(true)
  const [busy, setBusy] = useState(false)
  const lastAt = useMeta<number | null>(MetaKeys.exportLastAt, null)
  const imported = useMeta<string[]>(IMPORTED_IDS_KEY, [])
  const preview = useLiveQuery(() => previewLetterboxdExport({ scope, skipImported }), [scope, skipImported])
  const count = preview?.count ?? 0

  const onExport = async () => {
    setBusy(true)
    try {
      const res = await downloadLetterboxdCsv({ scope, skipImported })
      toast.show({
        text: res.count ? `Exported ${plural(res.count, 'entry', 'entries')}. Import the file at letterboxd.com/import` : 'Nothing to export',
        action: res.count ? { label: 'Open', onClick: () => window.open('https://letterboxd.com/import/', '_blank', 'noopener') } : undefined,
        duration: 8000,
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="data-section" aria-labelledby="data-export">
      <SectionHeader id="data-export" label="Export · Letterboxd" aside="Films only" />
      <div className="data-body">
        <p className="type-body text-ink-2">A CSV in Letterboxd's import format: TMDB id, title, year, rating, date, rewatch, tags and review. Shows stay here; Letterboxd is films only.</p>
        <div className="grid gap-2">
          <p className="type-label text-ink-2">Which entries</p>
          <Segmented
            label="Which entries"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'new', label: 'New since last export' },
              { value: 'all', label: 'Everything' },
            ]}
          />
          <p className="type-caption text-muted">{lastAt ? `Last export ${fullDate(lastAt)}.` : "You haven't exported yet, so new means everything."}</p>
        </div>
        {(imported?.length ?? 0) > 0 && (
          <div className="flex items-center justify-between gap-4 border-y border-rule py-2">
            <p className="type-body text-ink">Leave out films that came from Letterboxd</p>
            <Toggle label="Leave out films that came from Letterboxd" checked={skipImported} onChange={setSkipImported} />
          </div>
        )}
        <div className="lb-actions">
          <Button variant="secondary" icon={<Icon name="download" size={20} />} onClick={() => void onExport()} disabled={busy || !count}>
            Download CSV
          </Button>
          <p className="type-caption tnum text-ink-2" aria-live="polite">
            {preview == null
              ? ''
              : count
                ? `${plural(count, 'entry', 'entries')} to export${preview.skippedTv ? ` · ${plural(preview.skippedTv, 'TV entry', 'TV entries')} left out` : ''}`
                : preview.fromLetterboxd
                  ? `All ${plural(preview.fromLetterboxd, 'entry', 'entries')} came from Letterboxd. Turn off the switch to export them anyway.`
                  : scope === 'new' && lastAt
                    ? 'Nothing new since your last export.'
                    : 'No films to export yet.'}
          </p>
        </div>
      </div>
    </section>
  )
}

export function BackupPanel() {
  const toast = useToast()
  const confirm = useConfirm()
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onDownload = async () => {
    const res = await downloadBackup()
    toast.show({ text: `Backup saved · ${plural(res.entries, 'entry', 'entries')}, ${plural(res.watchlist, 'watchlist film')}` })
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    let b: Backup
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!isBackup(parsed)) throw new Error('not a backup')
      b = parsed
    } catch {
      setError(`${file.name} isn't an Intertitle backup.`)
      return
    }
    const entries = b.entries.filter((e) => !e.deletedAt).length
    const wl = b.watchlist.filter((w) => !w.deletedAt).length
    const ok = await confirm({
      title: mode === 'replace' ? 'Replace with this backup?' : 'Restore this backup?',
      body:
        `From ${fullDate(b.exportedAt)}: ${plural(entries, 'entry', 'entries')} and ${plural(wl, 'watchlist film')}. ` +
        (mode === 'replace'
          ? 'This device will match the backup exactly. Entries that aren\'t in it are removed (and the removal syncs).'
          : 'Merge keeps whichever copy of each entry is newer. Nothing is removed.'),
      confirmLabel: mode === 'replace' ? 'Replace' : 'Restore',
      destructive: mode === 'replace',
    })
    if (!ok) return
    setBusy(true)
    try {
      const res = await restoreBackup(b, { mode })
      toast.show({
        text: res.entries + res.watchlist ? `Restored · ${plural(res.entries, 'entry', 'entries')} and ${plural(res.watchlist, 'watchlist film')} updated` : 'Restored · this device was already up to date',
      })
    } catch {
      setError("The restore didn't finish. Your archive is unchanged.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="data-section" aria-labelledby="data-backup">
      <SectionHeader id="data-backup" label="Backup" aside="JSON · everything" />
      <div className="data-body">
        <p className="type-body text-ink-2">Every entry, your watchlist and the films they point to, in one file. Appearance settings stay with this browser.</p>
        <div className="lb-actions">
          <Button variant="secondary" icon={<Icon name="download" size={20} />} onClick={() => void onDownload()}>
            Download backup
          </Button>
          <Button variant="secondary" icon={<Icon name="upload" size={20} />} onClick={() => input.current?.click()} disabled={busy} aria-describedby={`${inputId}-mode`}>
            Restore from backup…
          </Button>
          <input
            ref={input}
            id={inputId}
            type="file"
            accept=".json,application/json"
            className="vh"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              void onFile(f)
            }}
          />
        </div>
        <div className="grid gap-2">
          <p className="type-label text-ink-2">When restoring</p>
          <Segmented
            label="When restoring"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'merge', label: 'Merge' },
              { value: 'replace', label: 'Replace' },
            ]}
          />
          <p id={`${inputId}-mode`} className="type-caption text-muted">
            {mode === 'merge' ? 'Merge adds what\'s missing and keeps the newer copy of anything in both.' : 'Replace makes this device match the backup exactly.'}
          </p>
        </div>
        {error && (
          <p className="field-error" role="alert">
            <Icon name="error" size={16} />
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
