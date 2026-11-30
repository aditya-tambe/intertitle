/**
 * Letterboxd import (PLAN F8): pick or drop the export .zip or its CSVs,
 * see what was found, then match (4 at a time, with progress) and save.
 * Ends with a summary and the films we couldn't match, to pick by hand or skip.
 */
import { useId, useState, type DragEvent } from 'react'
import { MetaKeys, useMeta } from '../../db/meta'
import { formatFullDate, toLocalDate } from '../../lib/dates'
import { plural } from '../../lib/text'
import { useOnline } from '../../lib/useOnline'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { Ledger, LedgerRow, LeaderRing, SectionHeader } from '../../ui/bits'
import { cancelImport, pickFiles, resetImport, startImport, useImportState, type ImportState } from './importState'
import { UnmatchedList } from './UnmatchedList'
import './data.css'

const KIND_LABEL: Record<string, string> = {
  diary: 'Diary',
  reviews: 'Reviews',
  ratings: 'Ratings',
  watched: 'Watched',
  watchlist: 'Watchlist',
  likes: 'Liked films',
}

function DropTarget() {
  const id = useId()
  const [over, setOver] = useState(false)
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void pickFiles([...e.dataTransfer.files])
  }
  return (
    <label
      htmlFor={id}
      className={`lb-drop${over ? ' is-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <span className="lb-drop-ic" aria-hidden="true">
        <Icon name="upload" size={24} />
      </span>
      <span className="grid gap-1">
        <span className="type-title-sm text-ink">Choose your Letterboxd export</span>
        <span className="type-caption text-ink-2">The .zip, or any of its CSVs. You can also drop them here.</span>
      </span>
      <input
        id={id}
        type="file"
        multiple
        accept=".zip,.csv,application/zip,application/x-zip-compressed,text/csv"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          void pickFiles(files)
        }}
      />
    </label>
  )
}

/** "profile.csv and deleted/diary.csv": the files the import skips, named (export folder dropped). */
function leftAlone(paths: string[]): string {
  const names = paths.map((p) => p.replace(/\\/g, '/').replace(/^[^/]*letterboxd[^/]*\//i, ''))
  const shown = names.slice(0, 4)
  const more = names.length - shown.length
  const list = more > 0 ? [...shown, plural(more, 'other file')] : shown
  if (list.length === 1) return list[0]
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

function Ready({ state }: { state: Extract<ImportState, { s: 'ready' }> }) {
  const online = useOnline()
  const { read, plan } = state
  return (
    <div className="data-body">
      <ul className="lb-files" aria-label="Files found">
        {read.found.map((f) => (
          <li key={f.kind}>
            <span className="grid">
              <span className="type-label text-ink-2">{KIND_LABEL[f.kind]}</span>
              <span className="lb-file">{f.path}</span>
            </span>
            <span className="type-caption tnum text-ink-2">{plural(f.rows, 'row')}</span>
          </li>
        ))}
      </ul>
      {read.ignored.length > 0 && <p className="type-caption text-muted">Left alone: {leftAlone(read.ignored)}.</p>}
      <p className="type-body text-ink">
        {plural(plan.films.length, 'film')} to match · {plural(plan.entries.length, 'entry', 'entries')}
        {plan.watchlist.length > 0 && <> · {plural(plan.watchlist.length, 'watchlist film')}</>}
      </p>
      {!online && (
        <p className="field-error">
          <Icon name="offline" size={16} />
          You're offline. Matching films needs the internet.
        </p>
      )}
      <div className="lb-actions">
        <Button variant="primary" onClick={() => void startImport()} disabled={!online}>
          Import {plural(plan.films.length, 'film')}
        </Button>
        <button type="button" className="btn-quiet" onClick={resetImport}>
          Choose different files
        </button>
      </div>
    </div>
  )
}

function Running({ state }: { state: Extract<ImportState, { s: 'running' }> }) {
  const { progress } = state
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const phase = progress.phase === 'matching' ? 'Matching films with TMDB' : 'Saving to your archive'
  return (
    <div className="data-body">
      <div className="lb-running">
        <div className="lb-phase">
          <LeaderRing label={phase} />
          <p className="type-label text-ink" aria-hidden="true">
            {phase}
          </p>
          <p className="type-caption tnum ml-auto text-ink-2">
            {progress.done} / {progress.total}
          </p>
        </div>
        <div className="lb-progress" role="progressbar" aria-label={phase} aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-valuetext={`${progress.done} of ${progress.total}`}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="type-caption text-muted">Four at a time, so TMDB stays friendly. You can leave this screen; it keeps going.</p>
      </div>
      {progress.phase === 'matching' && (
        <div>
          <button type="button" className="btn-quiet" onClick={cancelImport}>
            Stop matching
          </button>
        </div>
      )}
    </div>
  )
}

function Done({ state }: { state: Extract<ImportState, { s: 'done' }> }) {
  const { summary } = state
  const open = summary.unmatched.filter((f) => !state.resolved[f.key])
  return (
    <div className="data-body">
      <p role="status" className="type-body text-ink">
        {summary.created ? `Imported ${plural(summary.created, 'entry', 'entries')}.` : 'Nothing new to add: it was all here already.'}
      </p>
      <Ledger label="Import summary">
        <LedgerRow label="Added">
          <span className="tnum">{plural(summary.created, 'entry', 'entries')}</span>
        </LedgerRow>
        {summary.duplicates > 0 && (
          <LedgerRow label="Already here">
            <span className="tnum">{plural(summary.duplicates, 'entry', 'entries')}</span> <span className="type-caption text-muted">(skipped, no duplicates)</span>
          </LedgerRow>
        )}
        <LedgerRow label="Watchlist">
          <span className="tnum">+{summary.watchlistAdded}</span>
        </LedgerRow>
        {summary.reviewsAttached > 0 && (
          <LedgerRow label="Reviews">
            <span className="tnum">{plural(summary.reviewsAttached, 'review')}</span> attached to their diary entries
          </LedgerRow>
        )}
        <LedgerRow label="Matched">
          <span className="tnum">
            {summary.matched} of {summary.films}
          </span>{' '}
          films
        </LedgerRow>
      </Ledger>
      {summary.unmatched.length > 0 && (
        <>
          <SectionHeader as="h3" label={`Not matched · ${open.length}`} aside={open.length ? 'Find the right film, or skip it' : 'All sorted'} className="mt-4" />
          <UnmatchedList films={summary.unmatched} resolved={state.resolved} />
        </>
      )}
      <div>
        <button type="button" className="btn-quiet" onClick={resetImport}>
          Import another file
        </button>
      </div>
    </div>
  )
}

export function ImportPanel() {
  const state = useImportState()
  const last = useMeta<{ at: number; created: number; films?: number }>(MetaKeys.importLastRun)
  return (
    <section className="data-section" id="import" aria-labelledby="data-import">
      <SectionHeader id="data-import" label="Import · Letterboxd" aside="ZIP or CSV" />
      {state.s === 'idle' || state.s === 'error' || state.s === 'reading' ? (
        <div className="data-body">
          <p className="type-body text-ink-2">
            On Letterboxd, open Settings → Data → Export your data. Bring the .zip here: diary entries, ratings, reviews, likes and your watchlist come across.
            Importing again never makes duplicates.
          </p>
          {state.s === 'reading' ? (
            <div className="lb-drop" aria-busy="true">
              <LeaderRing label="Reading your files" />
              <span className="type-title-sm text-ink">Reading…</span>
            </div>
          ) : (
            <DropTarget />
          )}
          {state.s === 'error' && (
            <p className="field-error" role="alert">
              <Icon name="error" size={16} />
              {state.message}
            </p>
          )}
          {last && (
            <p className="type-caption text-muted">
              Last import {formatFullDate(toLocalDate(new Date(last.at)))} · {plural(last.created, 'entry', 'entries')} added
            </p>
          )}
        </div>
      ) : state.s === 'ready' ? (
        <Ready state={state} />
      ) : state.s === 'running' ? (
        <Running state={state} />
      ) : (
        <Done state={state} />
      )}
    </section>
  )
}
