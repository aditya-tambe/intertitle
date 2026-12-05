/**
 * Log sheet, step 1 (mockup log.js pickHTML / wirePick): "what did you watch?" Type to search (your archive first,
 * then TMDB through searchMedia), or take a poster straight off your watchlist (tonight's pick first).
 * Keys: ↓ from the field into the results, arrows move through rows / the poster grid, Enter in the field takes the
 * first result.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { Media } from '../../db/db'
import { cacheSummary, useMediaMap } from '../../db/media'
import { useWatchlist } from '../../db/watchlist'
import { posterUrl, useSearch, type MediaSummary } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { useSettings } from '../../settings/settings'
import { Icon } from '../../look/Icon'
import { Img } from '../../look/type'
import { PosterCard } from '../../look/PosterCard'
import { SPRING, animOK, haptic, settleImages } from '../../look/motion'
import { useTonight } from '../../look/filmDay'
import { useDebounced, useLibrary } from './hooks'
import { searchLocal } from './logic'

export interface LogPickProps {
  onPick: (key: string) => void
}

type Row = { key: string; title: string; year?: number; type: 'movie' | 'tv'; posterPath?: string | null; summary?: MediaSummary }

const MAX_ROWS = 12

export function LogPick({ onPick }: LogPickProps) {
  const [settings] = useSettings()
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const query = q.trim()
  const debounced = useDebounced(query, 160)
  const online = useOnline()
  const lib = useLibrary()
  const remote = useSearch(online ? debounced : '')
  const wl = useWatchlist()
  const tonight = useTonight()
  const listRef = useRef<HTMLDivElement>(null)
  const qRef = useRef<HTMLInputElement>(null)
  const shownBefore = useRef(0)

  /* the watchlist, tonight's first */
  const wkeys = useMemo(() => {
    const ks = (wl ?? []).map((w) => w.mediaKey)
    const tk = tonight?.key
    return tk && ks.includes(tk) ? [tk, ...ks.filter((k) => k !== tk)] : ks
  }, [wl, tonight])
  const wmedia = useMediaMap(wkeys, { fetchMissing: true })

  /* typed: your archive first, then TMDB */
  const rows = useMemo<Row[]>(() => {
    if (!query) return []
    const local: Row[] = lib ? searchLocal(lib.media.values(), query, MAX_ROWS).map((m: Media) => ({ key: m.key, title: m.title, year: m.year, type: m.type, posterPath: m.posterPath })) : []
    const seen = new Set(local.map((r) => r.key))
    // useSearch keeps the previous results on screen while the next query loads (shown dimmed: .stale)
    const data = online && debounced.length >= 2 ? remote.data : undefined
    const fromTmdb: Row[] = (data ?? [])
      .filter((s) => !seen.has(s.key))
      .map((s) => ({ key: s.key, title: s.title, year: s.year, type: s.type, posterPath: s.posterPath, summary: s }))
    return [...local, ...fromTmdb].slice(0, MAX_ROWS)
  }, [query, debounced, lib, online, remote.data])

  const waiting = !!query && online && query.length >= 2 && (debounced !== query || remote.isFetching)
  const stale = waiting && rows.length > 0

  useEffect(() => {
    settleImages(listRef.current)
  })

  // "all N →": the new posters rise in, focus moves to the first of them
  useEffect(() => {
    if (!all || !listRef.current) return
    const cells = [...listRef.current.querySelectorAll<HTMLElement>('.lg-wcell')]
    const n = shownBefore.current
    cells[n]?.querySelector<HTMLElement>('.pc')?.focus({ preventScroll: true })
    if (animOK())
      cells.slice(n).forEach((c, i) =>
        c.animate([{ transform: 'translateY(18px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, delay: i * 30, easing: SPRING, fill: 'backwards' }),
      )
  }, [all])

  const pick = (r: Row | string) => {
    const key = typeof r === 'string' ? r : r.key
    if (typeof r !== 'string' && r.summary) void cacheSummary(r.summary).catch(() => undefined)
    haptic(8)
    onPick(key)
  }

  const items = () => [...(listRef.current?.querySelectorAll<HTMLElement>('.lg-row, .lg-wcell .pc') ?? [])]
  const onFieldKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      const f = items()[0]
      if (f) {
        e.preventDefault()
        f.focus()
      }
    } else if (e.key === 'Enter' && !(e.metaKey || e.ctrlKey)) {
      const f = items()[0]
      if (f) {
        e.preventDefault()
        f.click()
      }
    }
  }
  const onListKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const list = items()
    const i = list.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    const grid = !!(document.activeElement as HTMLElement).closest('.lg-wgrid')
    const g = listRef.current?.querySelector<HTMLElement>('.lg-wgrid')
    const cols = grid && g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 1
    let j: number | null = null
    if (e.key === 'ArrowDown') j = i + cols
    else if (e.key === 'ArrowUp') j = i - cols
    else if (grid && e.key === 'ArrowRight') j = i + 1
    else if (grid && e.key === 'ArrowLeft') j = i - 1
    if (j == null) return
    e.preventDefault()
    e.stopPropagation()
    if (j < 0) qRef.current?.focus()
    else list[Math.min(j, list.length - 1)]?.focus()
  }

  const hidePosters = settings.posters === 'hide'
  let body
  if (query) {
    if (rows.length) {
      body = (
        <div role="list" aria-label="Results" style={{ display: 'contents' }}>
          {rows.map((r) => {
            const src = hidePosters ? null : posterUrl(r.posterPath, 'w185')
            return (
              <div role="listitem" key={r.key} style={{ display: 'contents' }}>
                <button type="button" className="lg-row" data-pick={r.key} onClick={() => pick(r)}>
                  <span className="shape lg-thumb">{src ? <Img className="duo fade" src={src} alt="" /> : null}</span>
                  <span className="lg-rt">
                    <b className="disp h4">{r.title}</b>
                    <span className="meta">{[r.year, r.type === 'tv' ? 'series' : 'film'].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="lg-go" aria-hidden="true">
                    <Icon name="plus" />
                  </span>
                </button>
              </div>
            )
          })}
        </div>
      )
    } else if (waiting) {
      body = <p className="cap lg-sub">looking…</p>
    } else if (!online) {
      body = <p className="cap lg-sub">nothing in your archive by that name. the full catalogue comes back when you’re online.</p>
    } else if (query.length < 2) {
      body = <p className="cap lg-sub">keep typing…</p>
    } else if (remote.isError) {
      body = <p className="cap lg-sub">the catalogue didn’t answer. try again in a moment.</p>
    } else {
      body = <p className="cap lg-sub">nothing by that name. a film so obscure even we haven’t heard of it.</p>
    }
  } else if (!wl) {
    body = null
  } else if (!wkeys.length) {
    body = <p className="cap lg-sub">your watchlist is empty. type a title above.</p>
  } else {
    const shown = all ? wkeys : wkeys.slice(0, 9)
    const tk = tonight?.key
    body = (
      <>
        <p className="kick lg-sub">straight off your watchlist</p>
        <div className="lg-wgrid" data-own-menu="">
          {shown.map((k) => {
            const m = wmedia?.get(k)
            return (
              <div className="lg-wcell" data-pick={k} key={k}>
                <PosterCard mediaKey={k} title={m?.title ?? '…'} year={m?.year} posterPath={m?.posterPath} size="w185" sub={m?.year ? String(m.year) : ''} tag="button" onClick={() => pick(k)} />
                {k === tk ? (
                  <span className="lg-tn" aria-hidden="true">
                    tonight
                  </span>
                ) : null}
              </div>
            )
          })}
        </div>
        {wkeys.length > 9 && !all ? (
          <button
            className="chip ghost lg-all"
            type="button"
            onClick={() => {
              shownBefore.current = shown.length
              setAll(true)
            }}
          >
            all {wkeys.length} <span aria-hidden="true">→</span>
          </button>
        ) : null}
      </>
    )
  }

  const status = !query ? '' : waiting && !rows.length ? '' : rows.length ? `${rows.length} result${rows.length === 1 ? '' : 's'}` : 'nothing found'
  return (
    <div className="lg-step lg-pick">
      <label className="field lg-field">
        <span className="sr-only">Find a film or show to log</span>
        <Icon name="search" />
        <input
          id="lg-q"
          ref={qRef}
          type="search"
          placeholder="what did you watch?"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onFieldKey}
        />
      </label>
      <p className="sr-only" role="status">
        {status}
      </p>
      <div className={`lg-list${stale ? ' stale' : ''}`} id="lg-list" ref={listRef} onKeyDown={onListKey}>
        {body}
      </div>
    </div>
  )
}
