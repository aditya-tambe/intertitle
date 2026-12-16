/**
 * Letterboxd import, in the look (the mockup's `.imp` / `.imp-bar` markup): pick or drop the export .zip or its
 * CSVs, see what was found, then match (4 at a time; a 429 pauses and carries on) and save. Ends with a summary
 * and the films that couldn't be matched: try them again, find them by hand, or skip them.
 * The flow lives in importState.ts, so it keeps going if you leave the page.
 */
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MetaKeys, useMeta } from '../../db/meta'
import { formatFullDate, toLocalDate } from '../../lib/dates'
import { reportStorageError } from '../../lib/storage'
import { plural } from '../../lib/text'
import { posterUrl, searchMovies, type MediaSummary } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { announce } from '../../look/motion'
import { toast } from '../../look/toastStore'
import { TextField } from '../settings/parts'
import { cancelImport, pickFiles, resetImport, resolveUnmatched, retryUnmatched, skipUnmatched, startImport, useImportState, type ImportState, type UnmatchedStatus } from './importState'
import type { PlanFilm } from './letterboxd'
import { doneLine, IMPORT_ACCEPT, useRatePause } from './importUi'

const KIND: Record<string, string> = { diary: 'diary', reviews: 'reviews', ratings: 'ratings', watched: 'watched', watchlist: 'watchlist', likes: 'liked films' }

/** The file button (+ drop target). */
export function ImportPicker({ label = 'import from letterboxd ↑', className = 'btn popb wide' }: { label?: string; className?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void pickFiles([...e.dataTransfer.files])
  }
  return (
    <div
      className={`imp-pick${over ? ' over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <button className={className} type="button" onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={IMPORT_ACCEPT}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          void pickFiles(files)
        }}
      />
    </div>
  )
}

/** "profile.csv and deleted/diary.csv": the files the import skips (export folder dropped). */
function leftAlone(paths: string[]): string {
  const names = paths.map((p) => p.replace(/\\/g, '/').replace(/^[^/]*letterboxd[^/]*\//i, ''))
  const shown = names.slice(0, 4)
  const more = names.length - shown.length
  const list = more > 0 ? [...shown, plural(more, 'other file')] : shown
  if (list.length === 1) return list[0]
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="imp-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, value))})` }} />
    </div>
  )
}

function Ready({ st }: { st: Extract<ImportState, { s: 'ready' }> }) {
  const online = useOnline()
  const { read, plan } = st
  return (
    <>
      <ul className="imp-files" aria-label="Files found">
        {read.found.map((f) => (
          <li key={f.kind}>
            <span>✓ {KIND[f.kind]} · {f.path}</span>
            <b>{plural(f.rows, 'row')}</b>
          </li>
        ))}
      </ul>
      {read.ignored.length > 0 && <p className="cap set-note">left alone: {leftAlone(read.ignored)}.</p>}
      <p className="imp-big">
        {plural(plan.films.length, 'film')} to match · {plural(plan.entries.length, 'entry', 'entries')}
        {plan.watchlist.length > 0 ? ` · ${plural(plan.watchlist.length, 'maybe')}` : ''}
      </p>
      {!online && <p className="set-err">you're offline. matching films needs the internet.</p>}
      <div className="set-btns">
        <button className="btn popb" type="button" onClick={() => void startImport()} disabled={!online}>
          import {plural(plan.films.length, 'film')}
        </button>
        <button className="btn ghost" type="button" onClick={resetImport}>
          choose different files
        </button>
      </div>
    </>
  )
}

function Running({ st }: { st: Extract<ImportState, { s: 'running' }> }) {
  const { progress } = st
  const paused = useRatePause(true)
  const pct = progress.total ? progress.done / progress.total : 0
  const phase = progress.phase === 'matching' ? 'matching films with tmdb' : 'saving to your diary'
  return (
    <div className="imp-prog imp-run">
      <ProgressBar value={pct} label={phase} />
      <p className="meta imp-l">
        <span>{phase}</span>
        <span>
          {progress.done.toLocaleString('en-GB')} / {progress.total.toLocaleString('en-GB')}
        </span>
      </p>
      <p className="cap imp-wait" aria-live="polite">
        {paused ? 'tmdb asked for a breather. carrying on in a moment.' : 'four at a time, so tmdb stays friendly. you can leave this page; it keeps going.'}
      </p>
      {progress.phase === 'matching' && (
        <div className="set-btns">
          <button className="btn ghost sm" type="button" onClick={cancelImport}>
            stop matching
          </button>
        </div>
      )}
    </div>
  )
}

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function Find({ film, onDone }: { film: PlanFilm; onDone: () => void }) {
  const online = useOnline()
  const [q, setQ] = useState(film.name)
  const [busy, setBusy] = useState<string | null>(null)
  const query = useDebounced(q.trim())
  const res = useQuery({ queryKey: ['import-manual', query], queryFn: () => searchMovies(query), enabled: online && query.length >= 2, staleTime: 5 * 60 * 1000 })
  const pick = async (m: MediaSummary) => {
    setBusy(m.key)
    try {
      await resolveUnmatched(film, m)
      toast(`${m.title.toLowerCase()} is in.`)
      onDone()
    } catch (err) {
      if (!reportStorageError(err)) toast("couldn't save that one. try again?")
      setBusy(null)
    }
  }
  return (
    <div className="um-find">
      <TextField label={`search tmdb for ${film.name}`} value={q} onChange={setQ} type="search" autoComplete="off" spellCheck={false} autoFocus />
      {!online ? (
        <p className="cap">you're offline. searching needs the internet.</p>
      ) : res.isFetching && !res.data ? (
        <p className="cap" aria-live="polite">
          looking…
        </p>
      ) : res.data && res.data.length === 0 ? (
        <p className="cap">no films called that. try the original title, or fewer words.</p>
      ) : null}
      <ul className="um-res" aria-label="Results">
        {(res.data ?? []).slice(0, 6).map((m) => {
          const src = posterUrl(m.posterPath, 'w92')
          return (
            <li key={m.key}>
              <button type="button" disabled={!!busy} onClick={() => void pick(m)}>
                <span className="um-pi">{src ? <img src={src} alt="" loading="lazy" crossOrigin="anonymous" /> : null}</span>
                <b>
                  {m.title} {m.year ? `(${m.year})` : ''}
                </b>
                <span className="meta">{busy === m.key ? 'saving…' : 'pick'}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Unmatched({ films, resolved }: { films: PlanFilm[]; resolved: Record<string, UnmatchedStatus> }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ul className="um">
      {films.map((f) => {
        const status = resolved[f.key]
        return (
          <li key={f.key} className={status ? 'um-done' : undefined}>
            <div className="um-head">
              <span className="sr-txt">
                <b className="disp h4">{f.name}</b>
                <span className="meta">
                  {f.year ?? 'no year'} · {plural(f.rows, 'row')}
                  {status === 'added' ? ' · added' : status === 'skipped' ? ' · skipped' : ''}
                </span>
              </span>
              {!status && (
                <span className="um-acts">
                  <button className="btn ghost sm" type="button" aria-expanded={open === f.key} onClick={() => setOpen(open === f.key ? null : f.key)}>
                    {open === f.key ? 'close' : 'find'}
                  </button>
                  <button className="btn ghost sm" type="button" onClick={() => skipUnmatched(f)}>
                    skip
                  </button>
                </span>
              )}
            </div>
            {open === f.key && !status && <Find film={f} onDone={() => setOpen(null)} />}
          </li>
        )
      })}
    </ul>
  )
}

function Done({ st }: { st: Extract<ImportState, { s: 'done' }> }) {
  const { summary } = st
  const online = useOnline()
  const open = summary.unmatched.filter((f) => !st.resolved[f.key])
  const retry = async () => {
    try {
      const n = await retryUnmatched()
      toast(n ? `${plural(n, 'more film')} matched.` : 'still no luck with those. find them by hand, or skip them.')
    } catch (err) {
      toast(err instanceof Error ? err.message.toLowerCase() : 'that stopped halfway. try again?')
    }
  }
  return (
    <>
      <p className="imp-big" role="status">
        {doneLine(st)}
      </p>
      <dl className="set-dl" aria-label="Import summary">
        <div>
          <dt>added</dt>
          <dd>{plural(summary.created, 'entry', 'entries')}</dd>
        </div>
        {summary.duplicates > 0 && (
          <div>
            <dt>already here</dt>
            <dd>{plural(summary.duplicates, 'entry', 'entries')}, skipped</dd>
          </div>
        )}
        <div>
          <dt>watchlist</dt>
          <dd>+{summary.watchlistAdded}</dd>
        </div>
        {summary.reviewsAttached > 0 && (
          <div>
            <dt>reviews</dt>
            <dd>{plural(summary.reviewsAttached, 'review')}</dd>
          </div>
        )}
        <div>
          <dt>matched</dt>
          <dd>
            {summary.matched} of {plural(summary.films, 'film')}
          </dd>
        </div>
      </dl>
      {summary.unmatched.length > 0 && (
        <>
          <h3 className="disp h4 set-k">not matched · {open.length}</h3>
          <p className="cap">{open.length ? 'find the right film, skip it, or try them all again.' : 'all sorted.'}</p>
          {open.length > 0 && (
            <div className="set-btns">
              <button className="btn ghost sm" type="button" onClick={() => void retry()} disabled={!online}>
                try {open.length === 1 ? 'it' : `all ${open.length}`} again
              </button>
            </div>
          )}
          <Unmatched films={summary.unmatched} resolved={st.resolved} />
        </>
      )}
      <div className="set-btns">
        <button className="btn ghost" type="button" onClick={resetImport}>
          import another file
        </button>
      </div>
    </>
  )
}

export function ImportBlock() {
  const st = useImportState()
  const last = useMeta<{ at: number; created: number; films?: number }>(MetaKeys.importLastRun)
  const prev = useRef(st.s)
  useEffect(() => {
    if (prev.current !== st.s) {
      if (st.s === 'done') announce(`import finished. ${doneLine(st)}`)
      if (st.s === 'error') announce(st.message)
    }
    prev.current = st.s
  }, [st])
  return (
    <section className="blk dark set-data" id="import" aria-labelledby="im-h">
      <h2 className="disp sec-t" id="im-h">
        import.
      </h2>
      {st.s === 'idle' || st.s === 'error' || st.s === 'reading' ? (
        <>
          <p className="set-p">on letterboxd, open settings → data → export your data. bring the .zip here (or any of its csvs): diary, ratings, reviews, likes and the watchlist come across. importing again never makes duplicates.</p>
          <div className="imp">
            {st.s === 'reading' ? (
              <div className="imp-prog" aria-busy="true">
                <ProgressBar value={0.08} label="Reading your files" />
                <p className="meta imp-l">reading your files…</p>
              </div>
            ) : (
              <ImportPicker />
            )}
          </div>
          {st.s === 'error' && (
            <p className="set-err" role="alert">
              {st.message}
            </p>
          )}
          {last && (
            <p className="cap set-note">
              last import {formatFullDate(toLocalDate(new Date(last.at))).toLowerCase()} · {plural(last.created, 'entry', 'entries')} added
            </p>
          )}
        </>
      ) : st.s === 'ready' ? (
        <Ready st={st} />
      ) : st.s === 'running' ? (
        <Running st={st} />
      ) : (
        <Done st={st} />
      )}
    </section>
  )
}
