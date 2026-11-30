/**
 * Pure log-flow logic (F1): the TV unit model and next-episode rule, watched-date
 * validation, the Tonight pick, local archive search and recent searches.
 * No React, no Dexie: everything here is unit-tested (logic.test.ts).
 */
import type { Entry, Media, Season } from '../../db/db'
import { hash } from '../../lib/covers'
import { isFuture, isValidLocalDate, today, type LocalDate } from '../../lib/dates'
import { fold, matchesQuery, unitLabel } from '../../lib/text'

/* ---------- TV units ---------------------------------------------------------- */

/**
 * What a TV entry is about. Mirrors the Entry semantics:
 *   show    → season = null, episode = null (watched / finished the whole show)
 *   season  → season = n,    episode = null
 *   episode → season = n,    episode = e
 * Films always use { kind: 'show' } (season and episode stay null).
 */
export type Unit = { kind: 'show' } | { kind: 'season'; season: number } | { kind: 'episode'; season: number; episode: number }

export const WHOLE: Unit = { kind: 'show' }

export function unitFields(u: Unit): { season: number | null; episode: number | null } {
  if (u.kind === 'episode') return { season: u.season, episode: u.episode }
  if (u.kind === 'season') return { season: u.season, episode: null }
  return { season: null, episode: null }
}

export function unitFrom(season?: number | null, episode?: number | null): Unit {
  if (season != null && episode != null) return { kind: 'episode', season, episode }
  if (season != null) return { kind: 'season', season }
  return WHOLE
}

export const sameUnit = (a: Unit, b: Unit) => {
  const x = unitFields(a)
  const y = unitFields(b)
  return x.season === y.season && x.episode === y.episode
}

/** Entries (alive ones) that log exactly this unit. */
export const entriesForUnit = (entries: Pick<Entry, 'season' | 'episode' | 'deletedAt'>[], u: Unit) =>
  entries.filter((e) => !e.deletedAt && sameUnit(unitFrom(e.season, e.episode), u))

type SeasonLike = Pick<Season, 'number' | 'episodeCount' | 'episodes'>
type UnitEntry = Pick<Entry, 'season' | 'episode' | 'deletedAt'>

/**
 * Which episodes of each season count as watched: an episode entry marks one,
 * a season entry marks the whole season. (A whole-show entry is handled by the
 * caller: it means "finished", not "every episode logged".)
 */
export function watchedEpisodes(seasons: SeasonLike[], entries: UnitEntry[]): Map<number, Set<number>> {
  const out = new Map<number, Set<number>>()
  const add = (s: number, e: number) => {
    let set = out.get(s)
    if (!set) out.set(s, (set = new Set()))
    set.add(e)
  }
  for (const e of entries) {
    if (e.deletedAt || e.season == null) continue
    if (e.episode != null) add(e.season, e.episode)
    else {
      const s = seasons.find((x) => x.number === e.season)
      const n = s ? episodeCountOf(s) : 0
      for (let i = 1; i <= n; i++) add(e.season, i)
    }
  }
  return out
}

/** Episodes in a season: the loaded list when we have it, else TMDB's count. */
export const episodeCountOf = (s: SeasonLike) => Math.max(s.episodeCount ?? 0, s.episodes?.length ?? 0)

/**
 * The default unit for a show's log sheet: the next unwatched episode after your
 * furthest progress (a gap behind you is not "next"). Rules:
 *  - nothing logged → S1·E1 (the first season that has episodes)
 *  - after the last episode of a season → E1 of the next season with episodes
 *  - an episode that hasn't aired yet (known airDate after `now`) is not next
 *  - caught up, or no season data → null (the caller defaults to the whole show)
 */
export function nextEpisode(seasons: SeasonLike[] | undefined, entries: UnitEntry[], now: LocalDate = today()): { season: number; episode: number } | null {
  const list = (seasons ?? []).filter((s) => s.number > 0 && episodeCountOf(s) > 0).sort((a, b) => a.number - b.number)
  if (!list.length) return null

  let furthest: { season: number; episode: number } | null = null
  const watched = watchedEpisodes(list, entries)
  for (const [s, eps] of watched)
    for (const e of eps) if (!furthest || s > furthest.season || (s === furthest.season && e > furthest.episode)) furthest = { season: s, episode: e }

  let candidate: { season: number; episode: number } | null = null
  if (!furthest) candidate = { season: list[0].number, episode: 1 }
  else {
    const cur = list.find((s) => s.number === furthest!.season)
    if (cur && furthest.episode < episodeCountOf(cur)) candidate = { season: cur.number, episode: furthest.episode + 1 }
    else {
      const nextSeason = list.find((s) => s.number > furthest!.season)
      candidate = nextSeason ? { season: nextSeason.number, episode: 1 } : null
    }
  }
  if (!candidate) return null

  // Not aired yet? Then you're caught up.
  const season = list.find((s) => s.number === candidate!.season)
  const ep = season?.episodes?.find((e) => e.number === candidate!.episode)
  if (ep?.airDate && isValidLocalDate(ep.airDate) && isFuture(ep.airDate, now)) return null
  return candidate
}

/**
 * Picking a season in the TV picker selects its next episode: the one after the
 * furthest watched episode of that season, else E1 (also when the whole season
 * is watched, which makes it a rewatch).
 */
export function nextInSeason(season: SeasonLike, entries: UnitEntry[]): number {
  const count = episodeCountOf(season)
  const seen = watchedEpisodes([season], entries).get(season.number)
  const furthest = seen?.size ? Math.max(...seen) : 0
  return furthest > 0 && furthest < count ? furthest + 1 : 1
}

/** Default unit when the sheet opens on a show. */
export function defaultUnit(media: Pick<Media, 'type' | 'seasons'> | undefined, entries: UnitEntry[], now: LocalDate = today()): Unit {
  if (!media || media.type !== 'tv') return WHOLE
  const n = nextEpisode(media.seasons, entries, now)
  return n ? { kind: 'episode', ...n } : WHOLE
}

/* ---------- Watched date ------------------------------------------------------ */

/** The first public film screening (28 Dec 1895); anything earlier is a typo. */
export const EARLIEST_WATCH: LocalDate = '1895-12-28'

export type DateProblem = 'invalid' | 'future' | 'too-early'

/** null when the date is a valid watched date; otherwise why not. */
export function dateProblem(value: string, now: LocalDate = today()): DateProblem | null {
  if (!isValidLocalDate(value)) return 'invalid'
  if (isFuture(value, now)) return 'future'
  if (value < EARLIEST_WATCH) return 'too-early'
  return null
}

export const dateProblemText: Record<DateProblem, string> = {
  invalid: 'That isn’t a real date.',
  future: 'You can’t have watched it in the future.',
  'too-early': 'That’s before the first film was shown.',
}

/** A safe watched date: the value when valid, otherwise today. */
export function safeWatchedOn(value: string | undefined, now: LocalDate = today()): LocalDate {
  return value && !dateProblem(value, now) ? value : now
}

/* ---------- Tonight's pick ---------------------------------------------------- */

export interface TonightCandidate {
  key: string
  runtime?: number | null
  addedAt: number
}

/**
 * One watchlist film for tonight: seeded by the date (stable all day, new
 * tomorrow), weighted toward shorter runtimes late in the evening (from 21:00).
 */
export function pickTonight<T extends TonightCandidate>(items: T[], now: Date = new Date()): T | null {
  if (!items.length) return null
  const day = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`
  const late = now.getHours() >= 21 || now.getHours() < 4
  let best: T | null = null
  let bestScore = -Infinity
  for (const it of items) {
    let score = (hash(`${day}|${it.key}`) % 1000) / 1000
    if (late && it.runtime) score -= Math.max(-0.3, Math.min(0.6, (it.runtime - 95) / 120))
    if (score > bestScore) {
      bestScore = score
      best = it
    }
  }
  return best
}

/* ---------- Local search (your archive + watchlist, offline-capable) ---------- */

type Searchable = Pick<Media, 'key' | 'title'> & Partial<Pick<Media, 'originalTitle' | 'shortTitle' | 'directors' | 'year'>>

/**
 * Case- and diacritic-insensitive match over title, original title, catalogue
 * short title, director and year ("cleo" finds Cléo, "ozu" finds Yasujirō Ozu,
 * "kurosawa 1957" finds Throne of Blood). Title-prefix hits rank first.
 */
export function searchLocal<T extends Searchable>(items: Iterable<T>, query: string, limit = 20): T[] {
  const q = fold(query)
  if (q.length < 1) return []
  const scored: { m: T; s: number }[] = []
  for (const m of items) {
    const hay = [m.title, m.originalTitle, m.shortTitle, ...(m.directors ?? []), m.year ? String(m.year) : ''].filter(Boolean).join(' · ')
    if (!matchesQuery(hay, query)) continue
    const t = fold(m.title)
    const o = fold(m.originalTitle ?? '')
    const s = t === q || o === q ? 0 : t.startsWith(q) || o.startsWith(q) ? 1 : t.includes(q) || o.includes(q) ? 2 : 3
    scored.push({ m, s })
  }
  return scored
    .sort((a, b) => a.s - b.s || a.m.title.localeCompare(b.m.title))
    .slice(0, limit)
    .map((x) => x.m)
}

/* ---------- Recent searches ---------------------------------------------------- */

export const RECENT_MAX = 10

/** Put a query at the front of the recent list (deduped case-insensitively, max 10). */
export function pushRecent(list: string[] | undefined, query: string, max = RECENT_MAX): string[] {
  const q = query.trim().replace(/\s+/g, ' ')
  const cur = list ?? []
  if (q.length < 2) return cur
  return [q, ...cur.filter((x) => fold(x) !== fold(q))].slice(0, max)
}

/* ---------- Unit wording ---------------------------------------------------------- */

/** "The whole show" · "Season 2 · all 10 episodes" · "S1·E2 · Half Loop" */
export function unitText(media: Pick<Media, 'type' | 'seasons'>, unit: Unit): string {
  if (unit.kind === 'show') return media.type === 'tv' ? 'The whole show' : ''
  const s = media.seasons?.find((x) => x.number === unit.season)
  if (unit.kind === 'season') {
    const n = s ? episodeCountOf(s) : 0
    return `Season ${unit.season}${n ? ` · all ${n} episodes` : ''}`
  }
  const ep = s?.episodes?.find((e) => e.number === unit.episode)
  return `${unitLabel(unitFields(unit))}${ep?.name ? ` · ${ep.name}` : ''}`
}
