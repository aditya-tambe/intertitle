/**
 * "Your year" extras on top of compute.ts (pure, tested in year.test.ts): which year to open on, weekday counts,
 * five-stars, the best poster per director / decade, the year card's four-poster fan and its line
 * ("mostly kurosawa. mostly fridays."). Undated Letterboxd imports never count toward a weekday.
 */
import type { Entry, Media } from '../../db/db'
import { parseLocalDate, today, yearOf } from '../../lib/dates'
import { entriesIn, isDated, statYears, type StatsYear } from './compute'

export const FULL_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

/** The year Stats opens on: this year if it has entries, else the newest year that does, else this year. */
export function defaultStatsYear(entries: Entry[], now: string = today()): number {
  const cur = yearOf(now)
  const years = statYears(entries, now)
  const has = new Set(entries.filter((e) => !e.deletedAt && isDated(e)).map((e) => yearOf(e.watchedOn)))
  if (has.has(cur)) return cur
  return years.find((y) => has.has(y)) ?? cur
}

/** Years that actually have dated entries, newest first. */
export function yearsWithEntries(entries: Entry[]): number[] {
  const has = new Set(entries.filter((e) => !e.deletedAt && isDated(e)).map((e) => yearOf(e.watchedOn)))
  return [...has].sort((a, b) => b - a)
}

/** Entries per weekday (0 = Sunday), dated entries only. */
export function weekdays(list: Entry[]): number[] {
  const out = [0, 0, 0, 0, 0, 0, 0]
  for (const e of list) if (!e.deletedAt && isDated(e)) out[parseLocalDate(e.watchedOn).getDay()]++
  return out
}

/** Best entries first: highest rating, then most recent. */
export const bestFirst = (a: Entry, b: Entry) => (b.rating ?? 0) - (a.rating ?? 0) || (a.watchedOn < b.watchedOn ? 1 : a.watchedOn > b.watchedOn ? -1 : 0)

/** Distinct titles with a poster, best first (the fan, the hero art). */
export function bestPosters(list: Entry[], media: Map<string, Media>, n: number, filmsOnly = false): Media[] {
  const out: Media[] = []
  const seen = new Set<string>()
  for (const e of list.filter((x) => !x.deletedAt).sort(bestFirst)) {
    if (seen.has(e.mediaKey)) continue
    const m = media.get(e.mediaKey)
    if (!m?.posterPath || (filmsOnly && m.type !== 'movie')) continue
    seen.add(e.mediaKey)
    out.push(m)
    if (out.length >= n) break
  }
  return out
}

/** The best-rated film of each director in the list (a poster for the director's coin). */
export function directorPosters(list: Entry[], media: Map<string, Media>): Map<string, Media> {
  const out = new Map<string, Media>()
  for (const e of list.filter((x) => !x.deletedAt).sort(bestFirst)) {
    const m = media.get(e.mediaKey)
    if (!m || m.type !== 'movie' || !m.posterPath) continue
    for (const d of m.directors ?? []) if (!out.has(d)) out.set(d, m)
  }
  return out
}

/** The best-rated title of each release decade (the film strip frames). */
export function decadePosters(list: Entry[], media: Map<string, Media>): Map<number, Media> {
  const out = new Map<number, Media>()
  for (const e of list.filter((x) => !x.deletedAt).sort(bestFirst)) {
    const m = media.get(e.mediaKey)
    if (!m?.year || !m.posterPath) continue
    const d = Math.floor(m.year / 10) * 10
    if (!out.has(d)) out.set(d, m)
  }
  return out
}

/** The card's line: "mostly <director>." when one clearly leads, else "all over the map."; plus "mostly <day>s." */
export function cardLine(directors: { name: string; count: number }[], wd: number[], logs: number): string {
  const [d0, d1] = directors
  const dir = d0 && d0.count >= 3 && d0.count > (d1?.count ?? 0) ? `mostly ${d0.name.toLowerCase()}.` : 'all over the map.'
  const max = Math.max(0, ...wd)
  const day = max >= 3 && logs && max / logs >= 0.3 ? ` mostly ${FULL_DAYS[wd.indexOf(max)]}s.` : ''
  return dir + day
}

/** Live entries in the year, plus the year's five-star count. */
export function yearList(entries: Entry[], year: StatsYear): { list: Entry[]; fives: number } {
  const list = entriesIn(entries, year)
  return { list, fives: list.filter((e) => e.rating === 10).length }
}

/** Genre names as the stickers print them. */
export const genreWord = (g: string) => g.replace(' & Fantasy', '').replace(' & fantasy', '').replace(/^Science Fiction$/i, 'sci-fi').toLowerCase()

/** lib/text plural, but with grouped digits ("1,600 entries") for the library screens' big counts. */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`
