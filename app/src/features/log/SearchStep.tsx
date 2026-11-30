/**
 * The Log sheet's search-first state (spec §12.5, F1): "Log a film" + Close,
 * the search field (focused as the sheet opens, on every device, per PLAN F1:
 * the sheet is search-first, so on a phone the keyboard comes up with it), then one-tap rows: Tonight's pick, the latest watchlist films and
 * what you logged recently (shows offer their next episode). Typing searches your
 * archive and TMDB; tapping a row moves the sheet to the rating state.
 */
import { useEffect, useMemo, useRef } from 'react'
import { daysBetween, formatShortDate, toLocalDate, today } from '../../lib/dates'
import { plural } from '../../lib/text'
import { Icon } from '../../ui/Icon'
import { IconButton } from '../../ui/IconButton'
import { MediaRow } from '../../ui/MediaRow'
import type { Media, WatchlistItem } from '../../db/db'
import type { MediaSummary } from '../../lib/tmdb'
import { rememberSearch, useLibrary, type QueryStore } from './hooks'
import { nextEpisode, pickTonight, type Unit } from './logic'
import { mediaCaption } from './format'
import { SearchBox, SearchResults, type ResultItem } from './search'
import './log.css'

export interface Pick {
  key: string
  summary?: MediaSummary
  unit?: Unit
}

export interface SearchStepProps {
  store: QueryStore
  titleId: string
  onClose: () => void
  onPick: (p: Pick) => void
  /** Returning from the rating state: focus the field (query kept). */
  refocus?: boolean
}

const WATCHLIST_ROWS = 6
const RECENT_ROWS = 4

export function SearchStep({ store, titleId, onClose, onPick, refocus }: SearchStepProps) {
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!refocus) return
    const id = requestAnimationFrame(() => input.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(id)
  }, [refocus])

  const pick = (p: Pick) => {
    const q = store.get().trim()
    if (q) void rememberSearch(q)
    onPick(p)
  }

  const row = (item: ResultItem) => (
    <MediaRow
      key={item.key}
      media={item.media}
      size="sm"
      watched={item.watched}
      caption={mediaCaption(item.media)}
      onClick={() => pick({ key: item.key, summary: item.summary })}
      onLongPress={null}
      aside={<Icon name="chevron" size={16} />}
    />
  )

  return (
    <div className="lg-pick">
      <div className="lg-bar">
        <h2 id={titleId} className="type-sheet-head text-ink">
          Log a film
        </h2>
        <IconButton label="Close" icon="close" size={20} onClick={onClose} />
      </div>
      <SearchBox ref={input} store={store} autoFocus className="lg-search" />
      <SearchResults store={store} renderRow={row} empty={<Suggestions onPick={pick} />} />
    </div>
  )
}

/** Tonight's pick, the latest watchlist films, and recent logs (one tap each). */
function Suggestions({ onPick }: { onPick: (p: Pick) => void }) {
  const lib = useLibrary()
  const model = useMemo(() => {
    if (!lib) return null
    const wl = lib.watchlist
      .map((w) => ({ w, m: lib.media.get(w.mediaKey) }))
      .filter((x): x is { w: WatchlistItem; m: Media } => !!x.m && !lib.logged.has(x.m.key))
    const tonight = pickTonight(wl.map((x) => ({ key: x.m.key, runtime: x.m.runtime, addedAt: x.w.addedAt, x })))?.x
    const rest = wl.filter((x) => x !== tonight).slice(0, WATCHLIST_ROWS)
    const seen = new Set<string>([...(tonight ? [tonight.m.key] : []), ...rest.map((x) => x.m.key)])
    const recent: { m: Media; next: { season: number; episode: number } | null; last: string }[] = []
    for (const e of lib.entries) {
      if (recent.length >= RECENT_ROWS) break
      if (seen.has(e.mediaKey)) continue
      const m = lib.media.get(e.mediaKey)
      if (!m) continue
      seen.add(e.mediaKey)
      const mine = lib.entries.filter((x) => x.mediaKey === e.mediaKey)
      recent.push({ m, next: m.type === 'tv' ? nextEpisode(m.seasons, mine) : null, last: e.watchedOn })
    }
    return { tonight, rest, recent }
  }, [lib])

  if (!model) return null
  const { tonight, rest, recent } = model
  if (!tonight && !rest.length && !recent.length)
    return <p className="lg-intro type-body-serif text-ink-2">Search any film or show to start the archive. One star tap and it’s accessioned.</p>

  const days = (addedAt: number) => Math.max(0, daysBetween(toLocalDate(new Date(addedAt)), today()))
  return (
    <>
      {tonight && (
        <section className="lg-section" aria-label="Tonight’s pick">
          <span className="type-label">Tonight’s pick</span>
          <MediaRow
            media={tonight.m}
            size="sm"
            caption={days(tonight.w.addedAt) > 0 ? `On your watchlist for ${plural(days(tonight.w.addedAt), 'day')}` : 'On your watchlist since today'}
            onClick={() => onPick({ key: tonight.m.key })}
            onLongPress={null}
            aside={<Icon name="chevron" size={16} />}
          />
        </section>
      )}
      {rest.length > 0 && (
        <section className="lg-section" aria-label="From your watchlist">
          <span className="type-label">From your watchlist</span>
          {rest.map(({ m }) => (
            <MediaRow key={m.key} media={m} size="sm" caption={mediaCaption(m)} onClick={() => onPick({ key: m.key })} onLongPress={null} aside={<Icon name="chevron" size={16} />} />
          ))}
        </section>
      )}
      {recent.length > 0 && (
        <section className="lg-section" aria-label="Recently logged">
          <span className="type-label">Recently logged</span>
          {recent.map(({ m, next, last }) => (
            <MediaRow
              key={m.key}
              media={m}
              size="sm"
              caption={next ? `Next · S${next.season}·E${next.episode}` : `Last logged ${formatShortDate(last)}`}
              onClick={() => onPick({ key: m.key, unit: next ? { kind: 'episode', ...next } : undefined })}
              onLongPress={null}
              aside={<Icon name="chevron" size={16} />}
            />
          ))}
        </section>
      )}
    </>
  )
}
