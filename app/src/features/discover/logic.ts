/**
 * Pure discovery logic (F6): Tonight's picks, Continue watching, the Double
 * feature pairing, the "Because you liked" seed, and the watchlist's filter /
 * sort / spin. No React, no Dexie: everything here is unit-tested
 * (logic.test.ts).
 */
import type { Entry, Media, MediaType, WatchlistItem } from '../../db/db'
import { hash } from '../../lib/covers'
import { addDays, daysBetween, isFuture, isValidLocalDate, toLocalDate, today, type LocalDate } from '../../lib/dates'
import { plural } from '../../lib/text'

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/* ---------- Tonight ----------------------------------------------------------- */

/** "Late in the evening": from 21:00 until 04:00. */
export const isLate = (now: Date) => now.getHours() >= 21 || now.getHours() < 4

/**
 * The evening a moment belongs to. After midnight (before 04:00) it is still
 * last night, so Tonight's picks don't reshuffle at 00:00.
 */
export function eveningOf(now: Date): LocalDate {
  const d = toLocalDate(now)
  return now.getHours() < 4 ? addDays(d, -1) : d
}

export interface TonightCandidate {
  key: string
  /** Minutes (film runtime; for shows, the episode runtime). */
  runtime?: number | null
  addedAt: number
}

/**
 * Up to `n` watchlist picks for tonight. Seeded by the evening (stable all
 * night, new tomorrow); late in the evening shorter runtimes are weighted up
 * (a 90-minute film beats a three-hour one), and earlier in the day runtime
 * doesn't matter.
 */
export function tonightPicks<T extends TonightCandidate>(items: T[], now: Date = new Date(), n = 3): T[] {
  if (!items.length || n <= 0) return []
  const evening = eveningOf(now)
  const late = isLate(now)
  return items
    .map((it) => {
      let score = (hash(`${evening}|${it.key}`) % 1000) / 1000
      if (late && it.runtime) score -= clamp((it.runtime - 95) / 120, -0.3, 0.6)
      return { it, score }
    })
    .sort((a, b) => b.score - a.score || (a.it.key < b.it.key ? -1 : 1))
    .slice(0, n)
    .map((x) => x.it)
}

/** The reason caption under a Tonight row ("On your watchlist for 214 days"). */
export function tonightReason(item: TonightCandidate, now: Date = new Date()): string {
  const days = Math.max(0, daysBetween(toLocalDate(new Date(item.addedAt)), toLocalDate(now)))
  if (isLate(now) && item.runtime && item.runtime <= 100) return `Short enough for tonight · ${item.runtime} min`
  if (days === 0) return 'On your watchlist since today'
  return `On your watchlist for ${plural(days, 'day')}`
}

/* ---------- Continue watching -------------------------------------------------- */

export interface ContinueItem {
  key: string
  season: number
  episode: number
  /** Name of the next episode, when that season's episodes are cached. */
  episodeName?: string
  /** The latest watch of this show (sorts the list). */
  lastWatched: LocalDate
  /** Episodes watched in the next episode's season, and how many it has. */
  watchedInSeason: number
  seasonEpisodes: number
}

type UnitEntry = Pick<Entry, 'mediaKey' | 'season' | 'episode' | 'watchedOn' | 'createdAt' | 'deletedAt'>

const later = (a: UnitEntry, b: UnitEntry) => (a.watchedOn !== b.watchedOn ? a.watchedOn > b.watchedOn : a.createdAt > b.createdAt)

/**
 * Shows you are part-way through, each with the next episode to watch.
 *  - Only shows with at least one season or episode entry count.
 *  - A whole-show entry ("finished it") logged after your latest episode ends it.
 *  - Next = the episode after your furthest progress; after a season's last
 *    episode it is E1 of the next season. A gap behind you is not "next".
 *  - Caught up (or the next episode hasn't aired yet) → not listed.
 * Newest activity first, at most `limit`.
 */
export function continueWatching(entries: UnitEntry[], media: Map<string, Pick<Media, 'type' | 'seasons'>>, now: LocalDate = today(), limit = 4): ContinueItem[] {
  const byShow = new Map<string, UnitEntry[]>()
  for (const e of entries) {
    if (e.deletedAt) continue
    const list = byShow.get(e.mediaKey)
    if (list) list.push(e)
    else byShow.set(e.mediaKey, [e])
  }
  const out: ContinueItem[] = []
  for (const [key, list] of byShow) {
    const m = media.get(key)
    if (!m || m.type !== 'tv') continue
    const units = list.filter((e) => e.season != null)
    if (!units.length) continue
    const latestUnit = units.reduce((a, b) => (later(b, a) ? b : a))
    const wholes = list.filter((e) => e.season == null)
    if (wholes.some((w) => !later(latestUnit, w))) continue // finished after (or with) the latest episode

    const seasons = (m.seasons ?? []).filter((s) => s.number > 0 && Math.max(s.episodeCount, s.episodes?.length ?? 0) > 0).sort((a, b) => a.number - b.number)
    if (!seasons.length) continue
    const countOf = (n: number) => {
      const s = seasons.find((x) => x.number === n)
      return s ? Math.max(s.episodeCount, s.episodes?.length ?? 0) : 0
    }

    const watched = new Map<number, Set<number>>()
    const mark = (s: number, ep: number) => {
      let set = watched.get(s)
      if (!set) watched.set(s, (set = new Set()))
      set.add(ep)
    }
    for (const e of units) {
      if (e.episode != null) mark(e.season!, e.episode)
      else for (let i = 1; i <= countOf(e.season!); i++) mark(e.season!, i)
    }
    let furthest: { s: number; e: number } | null = null
    for (const [s, eps] of watched) for (const ep of eps) if (!furthest || s > furthest.s || (s === furthest.s && ep > furthest.e)) furthest = { s, e: ep }
    if (!furthest) continue

    let next: { s: number; e: number } | null = null
    if (furthest.e < countOf(furthest.s)) next = { s: furthest.s, e: furthest.e + 1 }
    else {
      const ns = seasons.find((x) => x.number > furthest!.s)
      if (ns) next = { s: ns.number, e: 1 }
    }
    if (!next) continue
    const ep = seasons.find((x) => x.number === next!.s)?.episodes?.find((x) => x.number === next!.e)
    if (ep?.airDate && isValidLocalDate(ep.airDate) && isFuture(ep.airDate, now)) continue

    out.push({
      key,
      season: next.s,
      episode: next.e,
      episodeName: ep?.name || undefined,
      lastWatched: latestUnit.watchedOn,
      watchedInSeason: watched.get(next.s)?.size ?? 0,
      seasonEpisodes: countOf(next.s),
    })
  }
  return out.sort((a, b) => (a.lastWatched !== b.lastWatched ? (a.lastWatched > b.lastWatched ? -1 : 1) : a.key < b.key ? -1 : 1)).slice(0, limit)
}

/* ---------- Double feature ------------------------------------------------------ */

export interface DoubleFeature<M> {
  a: M
  b: M
  reason: string
}

type PairMedia = Pick<Media, 'key' | 'type' | 'year' | 'directors' | 'countries'> & Partial<Pick<Media, 'genres'>>

/**
 * Two films from your watchlist that belong together tonight, with a one-line
 * reason. Priority: same director, then same decade + country, then (weaker,
 * so a short watchlist still gets its double bill) same country, same decade,
 * then a shared genre. (The spec's cinematographer / composer / writer reasons
 * need crew credits the media cache doesn't keep.)
 * Stable for the evening; null when nothing pairs.
 */
export function doubleFeature<M extends PairMedia>(films: M[], now: Date = new Date(), max = 60): DoubleFeature<M> | null {
  const list = films.filter((f) => f.type === 'movie').slice(0, max)
  const evening = eveningOf(now)
  let best: { pair: DoubleFeature<M>; rank: number; tie: number } | null = null
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]
      const b = list[j]
      let rank = 0
      let reason = ''
      const director = (a.directors ?? []).find((d) => (b.directors ?? []).includes(d))
      const country = (a.countries ?? []).find((c) => (b.countries ?? []).includes(c))
      const decade = a.year && b.year && Math.floor(a.year / 10) === Math.floor(b.year / 10) ? Math.floor(a.year / 10) * 10 : null
      const genre = (a.genres ?? []).find((g) => (b.genres ?? []).includes(g))
      if (director) {
        rank = 6
        reason = `Same director · ${director}`
      } else if (decade && country) {
        rank = 5
        reason = `Both ${decade}s · ${country}`
      } else if (country) {
        rank = 4
        reason = `Both from ${country}`
      } else if (decade) {
        rank = 3
        reason = `Both from the ${decade}s`
      } else if (genre) {
        rank = 2
        reason = `Two of a kind · ${genre}`
      }
      if (!rank) continue
      const [x, y] = (a.year ?? 0) <= (b.year ?? 0) ? [a, b] : [b, a]
      const tie = hash(`${evening}|${x.key}|${y.key}`)
      if (!best || rank > best.rank || (rank === best.rank && tie > best.tie)) best = { pair: { a: x, b: y, reason }, rank, tie }
    }
  return best?.pair ?? null
}

/* ---------- Because you liked X ---------------------------------------------------- */

type SeedEntry = Pick<Entry, 'mediaKey' | 'rating' | 'liked' | 'watchedOn' | 'accession' | 'deletedAt'>

/**
 * The seed for "Because you liked X": your top-rated recent title. Recent =
 * watched in the last `windowDays` (else your 30 latest entries). It must be
 * rated 3½ stars or more (7/10) or liked; a like adds half a star. Ties go to
 * the newest watch.
 */
export function becauseYouLiked<E extends SeedEntry>(entries: E[], now: LocalDate = today(), windowDays = 90): E | null {
  const alive = entries.filter((e) => !e.deletedAt)
  const newest = (a: E, b: E) => (a.watchedOn !== b.watchedOn ? (a.watchedOn > b.watchedOn ? -1 : 1) : b.accession - a.accession)
  const since = addDays(now, -windowDays)
  let pool = alive.filter((e) => e.watchedOn >= since && e.watchedOn <= now)
  if (!pool.length) pool = alive.slice().sort(newest).slice(0, 30)
  const score = (e: E) => (e.rating ?? 0) + (e.liked ? 1 : 0)
  const good = pool.filter((e) => (e.rating ?? 0) >= 7 || e.liked)
  if (!good.length) return null
  return good.sort((a, b) => score(b) - score(a) || newest(a, b))[0]
}

/* ---------- Watchlist: filter, sort, spin ------------------------------------------- */

export type WatchlistType = 'all' | MediaType
export type WatchlistSort = 'added' | 'runtime' | 'release'
export type WatchlistView = 'grid' | 'list'

export const WATCHLIST_TYPES: WatchlistType[] = ['all', 'movie', 'tv']
export const WATCHLIST_SORTS: WatchlistSort[] = ['added', 'runtime', 'release']
export const WATCHLIST_VIEWS: WatchlistView[] = ['grid', 'list']

export interface WatchlistRow {
  item: Pick<WatchlistItem, 'mediaKey' | 'addedAt' | 'note'>
  type: MediaType
  media?: Pick<Media, 'runtime' | 'releaseDate' | 'year' | 'title'>
}

const releaseKey = (r: WatchlistRow) => r.media?.releaseDate || (r.media?.year ? `${r.media.year}-00-00` : '')

/**
 * Filter by type and sort: added (newest first), runtime (shortest first),
 * release (newest first). Unknown runtimes / dates go last; ties fall back to
 * newest added.
 */
export function arrangeWatchlist<R extends WatchlistRow>(rows: R[], type: WatchlistType, sort: WatchlistSort): R[] {
  const list = rows.filter((r) => type === 'all' || r.type === type)
  const byAdded = (a: R, b: R) => b.item.addedAt - a.item.addedAt || (a.item.mediaKey < b.item.mediaKey ? -1 : 1)
  if (sort === 'runtime')
    return list.sort((a, b) => {
      const x = a.media?.runtime || Infinity
      const y = b.media?.runtime || Infinity
      return x !== y ? x - y : byAdded(a, b)
    })
  if (sort === 'release')
    return list.sort((a, b) => {
      const x = releaseKey(a)
      const y = releaseKey(b)
      if (x !== y) {
        if (!x) return 1
        if (!y) return -1
        return x > y ? -1 : 1
      }
      return byAdded(a, b)
    })
  return list.sort(byAdded)
}

/** "Spin the reel": a random item, never the same one twice in a row (when there's a choice). */
export function spinPick<T extends { item: { mediaKey: string } }>(rows: T[], rnd: () => number = Math.random, previous?: string): T | null {
  if (!rows.length) return null
  const pool = rows.length > 1 && previous ? rows.filter((r) => r.item.mediaKey !== previous) : rows
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))]
}

/** The count noun in the header and captions: "12 films", "3 shows", "15 titles". */
export function watchlistNoun(rows: Pick<WatchlistRow, 'type'>[], type: WatchlistType = 'all'): string {
  const n = rows.length
  if (type === 'movie' || (rows.length && rows.every((r) => r.type === 'movie'))) return plural(n, 'film')
  if (type === 'tv' || (rows.length && rows.every((r) => r.type === 'tv'))) return plural(n, 'show')
  return plural(n, 'title')
}

/**
 * The shows worth asking continueWatching about: ones with a season or episode log, newest activity first, at most
 * `limit` (so a long imported diary only loads a handful of shows' seasons).
 */
export function showsInProgress(entries: Pick<Entry, 'mediaKey' | 'season' | 'watchedOn' | 'deletedAt'>[], limit = 8): string[] {
  const latest = new Map<string, string>()
  for (const e of entries) {
    if (e.deletedAt || e.season == null || !e.mediaKey.startsWith('tv:')) continue
    const cur = latest.get(e.mediaKey)
    if (!cur || e.watchedOn > cur) latest.set(e.mediaKey, e.watchedOn)
  }
  return [...latest]
    .sort((a, b) => (a[1] !== b[1] ? (a[1] > b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
    .slice(0, limit)
    .map(([k]) => k)
}
