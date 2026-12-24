/**
 * Today (v2): pure logic behind the screen (mockup e-app / f-calm js/today.js). No React, no Dexie; tested in
 * logic.test.ts. Dates are local "YYYY-MM-DD" strings; the film day (04:00 rollover) comes from look/filmDay.
 */
import type { Entry, Media, MediaType } from '../../db/db'
import { addDays, parseLocalDate } from '../../lib/dates'
import { plural } from '../../lib/text'
import type { MediaSummary } from '../../lib/tmdb'
import { UNDATED_TAG } from '../stats/compute'

export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'] as const
export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

/** What a card, the hero and the stubs need about a title, from the media cache or a TMDB list result. */
export interface TitleInfo {
  key: string
  type: MediaType
  tmdbId: number
  title: string
  year?: number
  posterPath?: string | null
  backdropPath?: string | null
  runtime?: number | null
  directors?: string[]
  numberOfSeasons?: number
}

export function infoFromMedia(m: Media): TitleInfo {
  return { key: m.key, type: m.type, tmdbId: m.tmdbId, title: m.title, year: m.year, posterPath: m.posterPath, backdropPath: m.backdropPath, runtime: m.runtime, directors: m.directors, numberOfSeasons: m.numberOfSeasons }
}
export function infoFromSummary(s: MediaSummary): TitleInfo {
  return { key: s.key, type: s.type, tmdbId: s.tmdbId, title: s.title, year: s.year, posterPath: s.posterPath, backdropPath: s.backdropPath }
}

/** "2h 15m" / "48m" (core.js fmtRuntime). */
export function fmtRuntime(m: number | null | undefined): string {
  if (!m) return ''
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`
}

/** The hero's meta line: "1999 · 2h 16m · Lana Wachowski" (shows: "2019 · 3 seasons · Creator"). */
export function metaFor(t: Pick<TitleInfo, 'type' | 'year' | 'runtime' | 'directors' | 'numberOfSeasons'>): string {
  const len = t.type === 'tv' ? (t.numberOfSeasons ? plural(t.numberOfSeasons, 'season') : 'series') : fmtRuntime(t.runtime)
  return [t.year, len, t.directors?.[0]].filter(Boolean).join(' · ')
}

/** A deck card's meta line: year and director (or "series"). */
export function cardMeta(t: Pick<TitleInfo, 'type' | 'year' | 'directors'>): string {
  const who = t.directors?.[0] || (t.type === 'tv' ? 'series' : '')
  return [t.year, who].filter(Boolean).join(' · ')
}

/** ISO week number. */
export function weekNo(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil(((t.getTime() - y0.getTime()) / 864e5 + 1) / 7)
}

/** "saturday · 5 december · week 49" */
export function dateLine(d: Date): string {
  return `${WEEKDAYS[d.getDay()]} · ${d.getDate()} ${MONTHS[d.getMonth()]} · week ${weekNo(d)}`
}

/** "today" / "yesterday" / "tue 3 dec" (core.js fmtDay), relative to `now` ("YYYY-MM-DD"). */
export function fmtDay(s: string, now: string): string {
  if (s === now) return 'today'
  if (s === addDays(now, -1)) return 'yesterday'
  const d = parseLocalDate(s)
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`
}

/* ---------------- the film day's numbers ---------------- */

/**
 * Undated logs ("watched, no date" imports, "some time ago" in the log sheet) carry the day they were marked on,
 * not a watch date, so nothing on Today that reads the calendar counts them.
 */
export const isDatedLog = (e: { tags?: string[] }) => !e.tags?.includes(UNDATED_TAG)

type DayEntry = Pick<Entry, 'watchedOn'> & { tags?: string[] }

export interface DayCounts {
  /** watched in the last seven film days (today included) */
  week: number
  /** watched on the previous film day */
  lastNight: number
  /** watched on today's film day (part of `week`) */
  today: number
}

/**
 * `fd` = today's film day. Every count goes by watch date, never by when the log was written, so an import or a
 * backdated log made today doesn't count as watched today.
 */
export function dayCounts(entries: DayEntry[], fd: string): DayCounts {
  const lo = addDays(fd, -6)
  const ln = addDays(fd, -1)
  let week = 0
  let lastNight = 0
  let today = 0
  for (const e of entries) {
    if (!isDatedLog(e)) continue
    if (e.watchedOn >= lo && e.watchedOn <= fd) week++
    if (e.watchedOn === ln) lastNight++
    if (e.watchedOn === fd) today++
  }
  return { week, lastNight, today }
}

/** The hero's big line (calm copy: plain numbers; a dry line only when the week is empty). */
export function heroQuip(c: DayCounts, firstRun = false): string {
  if (firstRun) return 'a fresh diary. nothing in it yet.'
  if (c.today) {
    if (c.today >= c.week) return c.week === 1 ? '1 this week, and it was today.' : `${c.week} this week, all of them today.`
    return `${c.week} this week, ${c.today === 1 ? 'one' : c.today} of them today.`
  }
  if (c.week && c.lastNight) return `${c.week} this week, ${c.lastNight} last night.`
  if (c.week) return `${c.week} this week.`
  return 'quiet week. the films can wait. barely.'
}

/** "3 so far in december. 11 in november." */
export function monthLine(entries: DayEntry[], now: Date): string {
  const y = now.getFullYear()
  const m = now.getMonth()
  const pm = (m + 11) % 12
  const py = m ? y : y - 1
  const pre = (yy: number, mm: number) => `${yy}-${String(mm + 1).padStart(2, '0')}`
  const cur = pre(y, m)
  const prev = pre(py, pm)
  let c = 0
  let p = 0
  for (const e of entries) {
    if (!isDatedLog(e)) continue
    if (e.watchedOn.startsWith(cur)) c++
    else if (e.watchedOn.startsWith(prev)) p++
  }
  return `${c} so far in ${MONTHS[m]}. ${p} in ${MONTHS[pm]}.`
}

/**
 * The calm line under tonight's pick. `addedAt` = when it went on the watchlist (null: not on it). A suggestion names
 * the loved title it came from (`because`, its title), else says it's one of the well-loved fallbacks.
 */
export function tonightQuip(addedAt: number | null, source: 'watchlist' | 'foryou' | 'pinned', now: Date = new Date(), because?: string | null): string {
  if (addedAt == null) {
    if (source !== 'foryou') return 'picked from your deck.'
    return because ? `because you loved ${because.toLowerCase()}.` : 'well loved, and new to you.'
  }
  const a = new Date(addedAt)
  const days = Math.max(0, Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 864e5))
  if (!days) return 'on your watchlist since today.'
  return `on your watchlist for ${days === 1 ? 'a day' : `${days} days`}.`
}

/* ---------------- last night's stub ---------------- */

type StubEntry = Pick<Entry, 'id' | 'mediaKey' | 'watchedOn' | 'createdAt' | 'accession'> & { tags?: string[] }

/**
 * The log to show up front: the newest one watched today or on the previous film day, else the newest one logged
 * since the film day began (a backdated log). Undated logs never show. Nor do rows written together in one go: an
 * import stamps every row with the same time, and its years-old films aren't "just logged". null when there's
 * nothing to show.
 */
export function stubEntry<E extends StubEntry>(entries: E[], fd: string, dayStart: number): { entry: E; label: 'today' | 'last night' | 'just logged' } | null {
  const ln = addDays(fd, -1)
  const newest = (a: E, b: E) => b.createdAt - a.createdAt || b.accession - a.accession
  const dated = entries.filter(isDatedLog)
  let pool = dated.filter((e) => e.watchedOn === fd || e.watchedOn === ln)
  if (!pool.length) {
    const fresh = dated.filter((e) => e.createdAt >= dayStart)
    const stamps = new Map<number, number>()
    for (const e of fresh) stamps.set(e.createdAt, (stamps.get(e.createdAt) ?? 0) + 1)
    pool = fresh.filter((e) => stamps.get(e.createdAt) === 1)
  }
  const e = pool.sort(newest)[0]
  if (!e) return null
  return { entry: e, label: e.watchedOn === fd ? 'today' : e.watchedOn === ln ? 'last night' : 'just logged' }
}

/* ---------------- tonight's pick ---------------- */

export interface StoredPin {
  key: string
  date: string
  pinned: boolean
}

/**
 * Which pick the hero shows. A pin the reader chose (pinned) always holds for its film day. An automatic pick
 * (pinned: false) holds while it is still a candidate or was logged tonight; otherwise the day's first candidate
 * (`candidates` is already in tonight's order: watchlist first, else suggestions) replaces it.
 * Returns the key to show and whether it needs writing back (so it stays put all film day).
 */
export function resolveTonight(stored: StoredPin | null, candidates: string[], loggedTonight: Set<string>): { key: string | null; write: boolean } {
  if (stored?.pinned) return { key: stored.key, write: false }
  if (stored && (candidates.includes(stored.key) || loggedTonight.has(stored.key))) return { key: stored.key, write: false }
  const next = candidates[0] ?? null
  return { key: next, write: !!next }
}

/** Shuffle: the candidate after `current` (wrapping), or null when there's nothing else to pick. */
export function nextCandidate(candidates: string[], current: string | null): string | null {
  if (!candidates.some((k) => k !== current)) return null
  const i = current ? candidates.indexOf(current) : -1
  return candidates[(i + 1) % candidates.length]
}

/* ---------------- the deck ---------------- */

/**
 * The deck's order: two from the watchlist, one wildcard from the suggestions (forYou.ts; mockup buildQueue). Keys in `front`
 * (brought back with undo) come first. Seen titles, tonight's pick and session-removed keys are left out.
 */
export function deckOrder(opts: { watchlist: string[]; suggested: string[]; seen: Set<string>; removed: Set<string>; front?: string[]; tonight?: string | null }): string[] {
  const { seen, removed, tonight } = opts
  const ok = (k: string | undefined): k is string => !!k && !seen.has(k) && !removed.has(k) && k !== tonight
  const wl = opts.watchlist.filter(ok)
  const tr = opts.suggested.filter(ok)
  const out: string[] = []
  const push = (k: string | undefined) => {
    if (ok(k) && !out.includes(k)) out.push(k)
  }
  for (const k of opts.front ?? []) push(k)
  let i = 0
  let j = 0
  while (i < wl.length || j < tr.length) {
    push(wl[i++])
    push(wl[i++])
    push(tr[j++])
  }
  return out
}

/* ---------------- on this day ---------------- */

type MemoryEntry = Pick<Entry, 'id' | 'mediaKey' | 'watchedOn' | 'rating' | 'liked' | 'review' | 'spoilers' | 'accession'> & { tags?: string[]; deletedAt?: number | null }

/**
 * Something you watched on this date (month and day) in an earlier year, for the quiet ticket under last night's
 * stub. Undated logs don't count (their date is the day they were marked). A written review weighs most, then the
 * rating, then a like; ties go to the nearest year. On 28 February outside a leap year, 29 February counts too.
 * null when there's nothing.
 */
export function onThisDay<E extends MemoryEntry>(entries: E[], fd: string): { entry: E; years: number } | null {
  const year = Number(fd.slice(0, 4))
  const md = fd.slice(5)
  const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  const days = md === '02-28' && !leap(year) ? ['02-28', '02-29'] : [md]
  const score = (e: E) => (e.review.trim() ? 4 : 0) + (e.rating ?? 0) / 5 + (e.liked ? 1 : 0)
  let best: E | null = null
  for (const e of entries) {
    if (e.deletedAt || !isDatedLog(e) || !days.includes(e.watchedOn.slice(5))) continue
    const y = Number(e.watchedOn.slice(0, 4))
    if (!(y < year)) continue
    if (!best || score(e) > score(best) || (score(e) === score(best) && (e.watchedOn > best.watchedOn || (e.watchedOn === best.watchedOn && e.accession > best.accession)))) best = e
  }
  return best ? { entry: best, years: year - Number(best.watchedOn.slice(0, 4)) } : null
}

/** "1 year ago tonight" / "3 years ago today" */
export const yearsAgo = (n: number, word: string) => `${plural(n, 'year')} ago ${word}`

/** A review cut to a quote's length at a word ("an opera of a film. the baptism…"); '' for none. */
export function reviewSnippet(text: string, max = 64): string {
  const s = text.replace(/\s+/g, ' ').trim()
  if (s.length <= max) return s
  // one character more, so a word ending right at the limit stays whole
  const sp = s.slice(0, max + 1).lastIndexOf(' ')
  return `${(sp > max * 0.5 ? s.slice(0, sp) : s.slice(0, max)).replace(/[\s,;:.–—-]+$/, '')}…`
}

/* ---------------- tonight's pick, by length ---------------- */

/** The chips on tonight's pick: any length, under two hours, under 100 minutes, the next episode of a show. */
export type PickLength = 'any' | '2h' | '100m' | 'ep'
export const PICK_LENGTHS: { id: PickLength; label: string; spoken: string }[] = [
  { id: 'any', label: 'any', spoken: 'Any length' },
  { id: '2h', label: 'under 2h', spoken: 'Under two hours' },
  { id: '100m', label: 'under 100m', spoken: 'Under 100 minutes' },
  { id: 'ep', label: 'an episode', spoken: 'An episode of something you’re watching' },
]
export const LENGTH_KEY = 'today.length'

/** The stored chip, if it was chosen this film day (it holds for the film day, then it's back to "any"). */
export function lengthFor(stored: unknown, fd: string): PickLength {
  const s = stored as { date?: unknown; len?: unknown } | null | undefined
  if (!s || s.date !== fd || !PICK_LENGTHS.some((p) => p.id === s.len)) return 'any'
  return s.len as PickLength
}

/** The longest runtime a chip allows (minutes), or null for no limit. */
export const lengthLimit = (len: PickLength): number | null => (len === '2h' ? 120 : len === '100m' ? 100 : null)

/**
 * Does a title fit the chip? `runtime` in minutes (a show: one episode's); undefined = not known yet. A limit
 * passes only titles known to fit ("under 2h" means strictly under: a 120-minute film is two hours).
 */
export function fitsLength(runtime: number | null | undefined, len: PickLength): boolean | undefined {
  const lim = lengthLimit(len)
  if (lim == null) return true
  if (runtime === undefined) return undefined
  return !!runtime && runtime < lim
}

/** The episode a pick stands for ("an episode"): which one, and its name when the season is cached. */
export interface PickEpisode {
  season: number
  episode: number
  episodeName?: string
}

/** "s1 e4" */
export const epCode = (season: number, episode: number) => `s${season} e${episode}`

/**
 * The line under tonight's pick. In order: logged tonight; your own watchlist note (quoted); the episode it stands
 * for ("one more?" after one tonight); why it fits the length you asked for (tonightReason's "short enough for tonight · 95 min"); else where it came
 * from (tonightQuip).
 */
export function pickCaption(p: {
  done: boolean
  word: string
  note?: string | null
  episode?: PickEpisode | null
  /** an episode of this show was already logged tonight */
  again?: boolean
  len: PickLength
  runtime?: number | null
  quip: string
}): string {
  if (p.done) return `logged ${p.word}.`
  const note = p.note?.replace(/\s+/g, ' ').trim()
  if (note) return `“${note}”`
  if (p.episode) return (p.again ? 'one more? ' : '') + [epCode(p.episode.season, p.episode.episode), p.episode.episodeName?.toLowerCase()].filter(Boolean).join(' · ') + '.'
  if (lengthLimit(p.len) && p.runtime) return `short enough for ${p.word} · ${p.runtime} min.`
  return p.quip
}
