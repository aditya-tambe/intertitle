/**
 * Today (v2): pure logic behind the screen (mockup e-app / f-calm js/today.js). No React, no Dexie; tested in
 * logic.test.ts. Dates are local "YYYY-MM-DD" strings; the film day (04:00 rollover) comes from look/filmDay.
 */
import type { Entry, Media, MediaType } from '../../db/db'
import { addDays, parseLocalDate } from '../../lib/dates'
import { plural } from '../../lib/text'
import type { MediaSummary } from '../../lib/tmdb'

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

type DayEntry = Pick<Entry, 'watchedOn' | 'createdAt'>

export interface DayCounts {
  /** watched in the last seven film days (today included) */
  week: number
  /** watched on the previous film day */
  lastNight: number
  /** logged since the film day began (04:00) */
  today: number
}

/** `fd` = today's film day, `dayStart` = when it began (ms). */
export function dayCounts(entries: DayEntry[], fd: string, dayStart: number): DayCounts {
  const lo = addDays(fd, -6)
  const ln = addDays(fd, -1)
  let week = 0
  let lastNight = 0
  let today = 0
  for (const e of entries) {
    if (e.watchedOn >= lo && e.watchedOn <= fd) week++
    if (e.watchedOn === ln) lastNight++
    if (e.createdAt >= dayStart) today++
  }
  return { week, lastNight, today }
}

/** The hero's big line (calm copy: plain numbers; a dry line only when the week is empty). */
export function heroQuip(c: DayCounts, firstRun = false): string {
  if (firstRun) return 'a fresh diary. nothing in it yet.'
  if (c.today) return `${c.week} this week, one of them today.`
  if (c.week && c.lastNight) return `${c.week} this week, ${c.lastNight} last night.`
  if (c.week) return `${c.week} this week.`
  return 'quiet week. the films can wait. barely.'
}

/** "3 so far in december. 11 in november." */
export function monthLine(entries: Pick<Entry, 'watchedOn'>[], now: Date): string {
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
    if (e.watchedOn.startsWith(cur)) c++
    else if (e.watchedOn.startsWith(prev)) p++
  }
  return `${c} so far in ${MONTHS[m]}. ${p} in ${MONTHS[pm]}.`
}

/** The calm line under tonight's pick. `addedAt` = when it went on the watchlist (null: not on it). */
export function tonightQuip(addedAt: number | null, source: 'watchlist' | 'trending' | 'pinned', now: Date = new Date()): string {
  if (addedAt == null) return source === 'trending' ? 'trending this week.' : 'picked from your deck.'
  const a = new Date(addedAt)
  const days = Math.max(0, Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 864e5))
  if (!days) return 'on your watchlist since today.'
  return `on your watchlist for ${days === 1 ? 'a day' : `${days} days`}.`
}

/* ---------------- last night's stub ---------------- */

type StubEntry = Pick<Entry, 'id' | 'mediaKey' | 'watchedOn' | 'createdAt' | 'accession'>

/**
 * The log to show up front: the newest one logged since the film day began, else the newest one watched on the
 * previous film day (or today's). null when there's nothing from last night or today.
 */
export function stubEntry<E extends StubEntry>(entries: E[], fd: string, dayStart: number): { entry: E; label: 'today' | 'last night' | 'just logged' } | null {
  const ln = addDays(fd, -1)
  const newest = (a: E, b: E) => b.createdAt - a.createdAt || b.accession - a.accession
  const fresh = entries.filter((e) => e.createdAt >= dayStart).sort(newest)
  const pool = fresh.length ? fresh : entries.filter((e) => e.watchedOn === fd || e.watchedOn === ln).sort(newest)
  const e = pool[0]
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
 * (`candidates` is already in tonight's order: watchlist first, else trending) replaces it.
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
 * The deck's order: two from the watchlist, one wildcard from what's trending (mockup buildQueue). Keys in `front`
 * (brought back with undo) come first. Seen titles, tonight's pick and session-removed keys are left out.
 */
export function deckOrder(opts: { watchlist: string[]; trending: string[]; seen: Set<string>; removed: Set<string>; front?: string[]; tonight?: string | null }): string[] {
  const { seen, removed, tonight } = opts
  const ok = (k: string | undefined): k is string => !!k && !seen.has(k) && !removed.has(k) && k !== tonight
  const wl = opts.watchlist.filter(ok)
  const tr = opts.trending.filter(ok)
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
