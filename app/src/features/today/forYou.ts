/**
 * What Today suggests beyond your watchlist: tonight's pick when the watchlist is empty, and the deck's every third
 * card. Built from TMDB's recommendations for titles you loved, never from what's trending: a film that came out last
 * week is in cinemas, not on your sofa. Pure logic, tested in forYou.test.ts; useToday.ts fetches the lists.
 */
import type { Entry } from '../../db/db'
import { hash } from '../../lib/covers'
import { addDays, type LocalDate } from '../../lib/dates'
import type { MediaSummary } from '../../lib/tmdb'

/** A film is suggested only this long after its release, once it's left cinemas and can be watched at home. */
export const SETTLE_DAYS = 180

/**
 * Out long enough to suggest. Films: released at least SETTLE_DAYS ago. Shows: first aired by today (a show streams
 * from its first episode). No date: unknown, so no.
 */
export function settled(s: Pick<MediaSummary, 'type' | 'releaseDate'>, today: LocalDate, days = SETTLE_DAYS): boolean {
  const d = s.releaseDate?.slice(0, 10)
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false
  return d <= (s.type === 'tv' ? today : addDays(today, -days))
}

/** A title to build suggestions from, and how much it counts. */
export interface Seed {
  key: string
  weight: number
}

type SeedEntry = Pick<Entry, 'mediaKey' | 'rating' | 'liked' | 'watchedOn' | 'deletedAt'>

/**
 * Up to `max` seeds. First the titles you loved (rated 3½ stars or more, or liked): stars plus half a star for a like,
 * worth less as the watch gets older. The two strongest always count; the other places rotate through the next eight,
 * a different set each film day, so the suggestions don't go stale. Then the films picked in onboarding, then the
 * newest of the watchlist, until there are `max`.
 */
export function pickSeeds(entries: SeedEntry[], onboarding: string[], watchlist: string[], fd: LocalDate, max = 4): Seed[] {
  const best = new Map<string, number>()
  const yearAgo = addDays(fd, -365)
  const quarterAgo = addDays(fd, -90)
  for (const e of entries) {
    if (e.deletedAt || !((e.rating ?? 0) >= 7 || e.liked)) continue
    const stars = e.rating ? e.rating / 2 : 3.5
    const age = e.watchedOn >= quarterAgo ? 1 : e.watchedOn >= yearAgo ? 0.75 : 0.5
    const w = (stars + (e.liked ? 0.5 : 0)) * age
    if (w > (best.get(e.mediaKey) ?? 0)) best.set(e.mediaKey, w)
  }
  const loved = [...best].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([key, weight]) => ({ key, weight }))
  const day = Math.floor(new Date(`${fd}T12:00:00`).getTime() / 864e5)
  const fixed = loved.slice(0, 2)
  const rest = loved.slice(2, 10)
  const turn = rest.length ? day % rest.length : 0
  const out: Seed[] = [...fixed, ...rest.slice(turn), ...rest.slice(0, turn)].slice(0, max)
  const add = (key: string, weight: number) => {
    if (out.length < max && key && !out.some((s) => s.key === key)) out.push({ key, weight })
  }
  onboarding.forEach((k) => add(k, 3))
  watchlist.forEach((k) => add(k, 2))
  return out
}

/** A suggestion, and the seed it mostly came from (null: one of the well-loved fallbacks). */
export interface Suggestion {
  key: string
  because: string | null
  summary: MediaSummary
}

/**
 * Blend each seed's TMDB recommendations into one list. A title scores by its seeds' weights, more for ranking high
 * in a list and for turning up in several, a little more for a good TMDB rating. A small nudge that changes every film
 * day keeps close calls from always going the same way. `fallback` (well-loved films) fills the list after that.
 * Left out: no poster, not out long enough (settled), and anything in `exclude` (seen, on the watchlist, a seed).
 */
export function blendSuggestions(
  lists: { seed: Seed; recs: MediaSummary[] }[],
  fallback: MediaSummary[],
  opts: { exclude: Set<string>; today: LocalDate; max?: number },
): Suggestion[] {
  const { exclude, today, max = 20 } = opts
  const ok = (s: MediaSummary) => !!s.posterPath && !exclude.has(s.key) && settled(s, today)
  const scores = new Map<string, { score: number; top: number; because: string; summary: MediaSummary }>()
  for (const { seed, recs } of lists) {
    recs.slice(0, 20).forEach((s, i) => {
      if (!ok(s)) return
      const add = seed.weight * (1 - i / 25)
      const cur = scores.get(s.key)
      if (!cur) scores.set(s.key, { score: add, top: add, because: seed.key, summary: s })
      else {
        cur.score += add
        if (add > cur.top) Object.assign(cur, { top: add, because: seed.key })
      }
    })
  }
  const nudge = (key: string) => (hash(`${key}|${today}`) % 1000) / 1000
  const rated = (s: MediaSummary) => Math.max(-1, Math.min(1.5, (s.voteAverage ?? 6.5) - 6.5)) * 0.4
  const ranked = [...scores.entries()]
    .map(([key, v]) => ({ key, because: v.because as string | null, summary: v.summary, score: v.score + rated(v.summary) + nudge(key) * 0.8 }))
    .sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1))
  const out: Suggestion[] = ranked.slice(0, max).map(({ key, because, summary }) => ({ key, because, summary }))
  for (const s of fallback) {
    if (out.length >= max) break
    if (ok(s) && !out.some((x) => x.key === s.key)) out.push({ key: s.key, because: null, summary: s })
  }
  return out
}

/** The fallback list's TMDB discover query: films with thousands of votes and a high average, out at least SETTLE_DAYS. Its page turns every film day. */
export function acclaimedQuery(fd: LocalDate): Record<string, string | number> {
  const day = Math.floor(new Date(`${fd}T12:00:00`).getTime() / 864e5)
  return { sort_by: 'vote_average.desc', 'vote_count.gte': 3000, 'primary_release_date.lte': addDays(fd, -SETTLE_DAYS), page: 1 + (day % 5) }
}

/* ---------------- "not for me" ---------------- */

/** db.meta key: suggestions you turned down on the deck, newest last. They never come back as suggestions. */
export const HIDDEN_KEY = 'foryou.hidden'
/** How many turned-down keys to keep (the oldest drop off). */
export const HIDDEN_MAX = 500

/** The stored list, cleaned (anything that isn't a media key is dropped). */
export function hiddenList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string' && /^(movie|tv):\d+$/.test(k)) : []
}

/** The list with `key` added at the end (moved there if it was in already), capped at `max`. */
export function withHidden(list: string[], key: string, max = HIDDEN_MAX): string[] {
  return [...list.filter((k) => k !== key), key].slice(-max)
}

export function withoutHidden(list: string[], key: string): string[] {
  return list.filter((k) => k !== key)
}
