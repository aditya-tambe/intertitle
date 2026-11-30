/**
 * Search building blocks shared by the Log sheet and the Search screen (F1):
 *  - SearchBox: the field; owns nothing but the input (value lives in a QueryStore).
 *  - SearchResults: your archive first (offline-capable, diacritic-insensitive),
 *    then TMDB films and shows, up to 20, with a polite live-region count.
 */
import { forwardRef, useMemo, type ReactNode } from 'react'
import type { Media } from '../../db/db'
import { useSearch, type MediaSummary } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { plural } from '../../lib/text'
import { SearchField } from '../../ui/SearchField'
import { LeaderRing } from '../../ui/bits'
import { searchLocal } from './logic'
import { useDebounced, useLibrary, useQueryValue, type QueryStore } from './hooks'
import './log.css'

/** A row in the results: cached media (yours) or a TMDB summary. */
export interface ResultItem {
  key: string
  media: Media | MediaSummary
  /** TMDB summary to cache before logging / opening (absent for archive rows). */
  summary?: MediaSummary
  /** From your archive or watchlist. */
  local: boolean
  watched: boolean
}

const MAX_RESULTS = 20

export interface SearchBoxProps {
  store: QueryStore
  autoFocus?: boolean
  onSubmit?: (q: string) => void
  className?: string
}

export const SearchBox = forwardRef<HTMLInputElement, SearchBoxProps>(function SearchBox({ store, autoFocus, onSubmit, className = '' }, ref) {
  const value = useQueryValue(store)
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit?.(value)
      }}
    >
      <SearchField ref={ref} value={value} onChange={store.set} data-autofocus={autoFocus ? '' : undefined} autoFocus={autoFocus} />
    </form>
  )
})

export interface SearchResultsProps {
  store: QueryStore
  renderRow: (item: ResultItem) => ReactNode
  /** Shown when the query is empty. */
  empty?: ReactNode
  /** Wrap rows (e.g. a 2-column grid on the Search screen). */
  listClassName?: string
}

/** Typing re-renders only this list, never the input (§12.5). */
export function SearchResults({ store, renderRow, empty, listClassName = '' }: SearchResultsProps) {
  const raw = useQueryValue(store)
  const q = raw.trim()
  const debounced = useDebounced(q, 250)
  const online = useOnline()
  const lib = useLibrary()
  const remote = useSearch(online ? debounced : '')
  // useSearch keeps previous data while a new query loads; never show it offline.
  const remoteData = online && debounced.length >= 2 ? remote.data : undefined

  const local = useMemo<ResultItem[]>(() => {
    if (!lib || !q) return []
    return searchLocal(lib.media.values(), q, MAX_RESULTS).map((m) => ({ key: m.key, media: m, local: true, watched: lib.logged.has(m.key) }))
  }, [lib, q])

  const fromTmdb = useMemo<ResultItem[]>(() => {
    if (!q || q.length < 2 || !remoteData) return []
    const seen = new Set(local.map((r) => r.key))
    return remoteData
      .filter((s) => !seen.has(s.key))
      .slice(0, Math.max(0, MAX_RESULTS - local.length))
      .map((s) => ({ key: s.key, media: lib?.media.get(s.key) ?? s, summary: s, local: false, watched: !!lib?.logged.has(s.key) }))
  }, [q, remoteData, local, lib])

  if (!q) return <>{empty}</>

  const total = local.length + fromTmdb.length
  const waiting = online && q.length >= 2 && (debounced !== q || remote.isFetching) && !remoteData
  const failed = online && remote.isError && !remoteData
  const status = waiting
    ? 'Searching…'
    : total
      ? `${plural(total, 'result')}${!online ? ' in your archive' : ''}`
      : q.length < 2 && online
        ? 'Keep typing…'
        : 'Nothing found'

  return (
    <div>
      <p role="status" className="vh">
        {waiting ? '' : status}
      </p>
      {local.length > 0 && (
        <section className="lg-section" aria-label="In your archive">
          <span className="type-label">In your archive</span>
          <div className={listClassName}>{local.map(renderRow)}</div>
        </section>
      )}
      {fromTmdb.length > 0 && (
        <section className="lg-section" aria-label="Films and shows">
          {local.length > 0 && <span className="type-label">Films &amp; shows</span>}
          <div className={listClassName}>{fromTmdb.map(renderRow)}</div>
        </section>
      )}
      {waiting && !total && (
        <div className="lg-status mt-3">
          <LeaderRing label="Searching" />
          <span className="type-caption text-muted">Searching…</span>
        </div>
      )}
      {!waiting && !total && (q.length >= 2 || !online) && (
        <p className="type-body-serif mt-6 text-ink-2">
          {!online ? 'Nothing in your archive matches. Search the whole catalogue when you’re back online.' : failed ? 'The catalogue didn’t answer. Try again in a moment.' : `Nothing called “${q}”. Try the original title, or the director.`}
        </p>
      )}
      {!online && total > 0 && <p className="type-caption mt-3 text-muted">Offline · searching your archive only</p>}
      {failed && total > 0 && <p className="type-caption mt-3 text-muted">The catalogue didn’t answer; showing your archive.</p>}
    </div>
  )
}
