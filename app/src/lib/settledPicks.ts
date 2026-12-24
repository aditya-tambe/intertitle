/**
 * Titles to offer someone who hasn't asked for anything yet: search before typing, the empty want page, the
 * welcome's "three films you'd defend". This week's trending list is mostly films still in cinemas or not out yet,
 * so only what has settled (features/today/forYou.ts settled: films out six months, shows already airing) is kept,
 * topped up with the well-loved films Today falls back on (same query, so the same cached list).
 */
import { useMemo } from 'react'
import { acclaimedQuery, settled } from '../features/today/forYou'
import { useFilmDay } from '../look/hooks'
import { useDiscover, useTrending, type MediaSummary } from './tmdb'
import type { LocalDate } from './dates'

/** Settled titles with a poster, `first` before `fill`, no repeats, none in `skip`. */
export function settledPicks(first: MediaSummary[], fill: MediaSummary[], today: LocalDate, skip: Set<string> = new Set()): MediaSummary[] {
  const seen = new Set(skip)
  const out: MediaSummary[] = []
  for (const s of [...first, ...fill]) {
    if (!s.posterPath || seen.has(s.key) || !settled(s, today)) continue
    seen.add(s.key)
    out.push(s)
  }
  return out
}

/** Well-loved films out long enough to have been seen at home (Today's fallback list). */
export function useWellLoved(enabled = true) {
  const fd = useFilmDay()
  const q = useDiscover('movie', acclaimedQuery(fd), enabled)
  const data = useMemo(() => (q.data ? settledPicks(q.data.results, [], fd) : undefined), [q.data, fd])
  return { data, isError: q.isError }
}

/** This week's trending titles that are out at home, then well-loved films. */
export function useSettledTrending(enabled = true) {
  const fd = useFilmDay()
  const trending = useTrending('all', 'week', enabled)
  const loved = useDiscover('movie', acclaimedQuery(fd), enabled)
  const data = useMemo(
    () => (trending.data || loved.data ? settledPicks(trending.data ?? [], loved.data?.results ?? [], fd) : undefined),
    [trending.data, loved.data, fd],
  )
  return { data }
}
