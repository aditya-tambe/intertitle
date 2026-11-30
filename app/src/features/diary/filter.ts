/**
 * Diary logic (pure, unit-tested): year scope, filters (type, rating, tags),
 * in-diary search, month grouping with the repeat-day rule, URL round-trip,
 * and the progressive-render slice used to keep 5,000 entries smooth.
 */
import type { Entry, Media, MediaType } from '../../db/db'
import { parseMediaKey } from '../../db/db'
import { groupByMonth, yearOf } from '../../lib/dates'
import type { RatingMode } from '../../lib/rating'
import { matchesQuery, plural, unitLabel } from '../../lib/text'

export type TypeFilter = 'all' | MediaType
/**
 * Rating buckets by whole star: b5 = 5, b4 = 4–4½, b3 = 3–3½, b2 = 2–2½,
 * b1 = ½–1½. In 10-point that is 10, 8–9, 6–7, 4–5, 1–3.
 */
export type RatingBucket = 'b1' | 'b2' | 'b3' | 'b4' | 'b5'
export type RatingFilter = 'any' | 'unrated' | 'liked' | 'notliked' | RatingBucket
export type YearScope = number | 'all'

export interface DiaryFilter {
  type: TypeFilter
  rating: RatingFilter
  /** Every selected tag must be on the entry (AND). */
  tags: string[]
  query: string
}

export const NO_FILTER: DiaryFilter = { type: 'all', rating: 'any', tags: [], query: '' }

const BUCKETS: RatingBucket[] = ['b5', 'b4', 'b3', 'b2', 'b1']
const RATING_VALUES: RatingFilter[] = ['any', 'unrated', 'liked', 'notliked', ...BUCKETS]

/* ---------- Rating ---------------------------------------------------------- */

/** 1–10 → its whole-star bucket (½ joins the 1-star bucket). null when unrated. */
export function ratingBucket(r: number | null | undefined): RatingBucket | null {
  if (r == null || !Number.isFinite(r) || r < 1) return null
  const b = Math.min(5, Math.max(1, Math.floor(r / 2)))
  return `b${b}` as RatingBucket
}

export function matchesRating(e: Pick<Entry, 'rating' | 'liked'>, f: RatingFilter): boolean {
  switch (f) {
    case 'any':
      return true
    case 'unrated':
      return e.rating == null
    case 'liked':
      return e.liked
    case 'notliked':
      return !e.liked
    default:
      return ratingBucket(e.rating) === f
  }
}

export interface RatingOption {
  value: RatingFilter
  label: string
  ariaLabel?: string
}

/** The rating filter's cells for the user's rating style. */
export function ratingOptions(mode: RatingMode): RatingOption[] {
  if (mode === 'like')
    return [
      { value: 'any', label: 'Any', ariaLabel: 'Any' },
      { value: 'liked', label: 'Liked' },
      { value: 'notliked', label: 'Not liked' },
    ]
  const ten: Record<RatingBucket, string> = { b5: '10', b4: '8–9', b3: '6–7', b2: '4–5', b1: '1–3' }
  const starsAria: Record<RatingBucket, string> = { b5: '5 stars', b4: '4 to 4½ stars', b3: '3 to 3½ stars', b2: '2 to 2½ stars', b1: '½ to 1½ stars' }
  return [
    { value: 'any', label: 'Any', ariaLabel: 'Any rating' },
    ...BUCKETS.map((b) =>
      mode === 'ten'
        ? { value: b, label: ten[b], ariaLabel: `${ten[b]} out of 10` }
        : { value: b, label: b.slice(1), ariaLabel: starsAria[b] },
    ),
    { value: 'unrated', label: 'None', ariaLabel: 'Unrated' },
  ]
}

/* ---------- Type, tags, search ----------------------------------------------- */

export function entryType(e: Pick<Entry, 'mediaKey'>): MediaType | null {
  return parseMediaKey(e.mediaKey)?.type ?? null
}

/** Everything the in-diary search looks at: titles, directors/creators, year, unit, tags and review. */
export function searchText(e: Entry, m?: Pick<Media, 'title' | 'originalTitle' | 'shortTitle' | 'directors' | 'year'>): string {
  return [m?.title, m?.originalTitle, m?.shortTitle, ...(m?.directors ?? []), m?.year, unitLabel(e), ...e.tags, e.review]
    .filter((x) => x != null && x !== '')
    .join(' • ')
}

export function matchesFilter(e: Entry, m: Media | undefined, f: DiaryFilter): boolean {
  if (f.type !== 'all' && entryType(e) !== f.type) return false
  if (!matchesRating(e, f.rating)) return false
  if (f.tags.length && !f.tags.every((t) => e.tags.includes(t))) return false
  if (f.query.trim() && !matchesQuery(searchText(e, m), f.query)) return false
  return true
}

/** Filters a list (order kept). */
export function filterEntries(entries: Entry[], media: Map<string, Media> | undefined, f: DiaryFilter): Entry[] {
  if (isEmptyFilter(f)) return entries
  return entries.filter((e) => matchesFilter(e, media?.get(e.mediaKey), f))
}

export const isEmptyFilter = (f: DiaryFilter) => f.type === 'all' && f.rating === 'any' && !f.tags.length && !f.query.trim()

/** How many of the panel's filters are on (the query is counted separately). */
export const activeFilterCount = (f: DiaryFilter) => (f.type !== 'all' ? 1 : 0) + (f.rating !== 'any' ? 1 : 0) + f.tags.length

/** Tags used in these entries, most used first, then A–Z. */
export function tagCounts(entries: Entry[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const e of entries) for (const t of e.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count }))
}

/* ---------- Years ---------------------------------------------------------- */

/** Years that have entries, newest first, with counts. */
export function diaryYears(entries: Entry[]): { year: number; count: number }[] {
  const counts = new Map<number, number>()
  for (const e of entries) {
    const y = yearOf(e.watchedOn)
    counts.set(y, (counts.get(y) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[0] - a[0]).map(([year, count]) => ({ year, count }))
}

/** The year the diary opens on: the newest year with entries, else the current year. */
export function defaultYear(years: { year: number }[], current: number = new Date().getFullYear()): number {
  return years[0]?.year ?? current
}

export function inScope(e: Pick<Entry, 'watchedOn'>, scope: YearScope): boolean {
  return scope === 'all' || yearOf(e.watchedOn) === scope
}

/* ---------- Grouping ----------------------------------------------------------- */

export interface DiaryItem {
  entry: Entry
  /** The previous row in the month is the same day: the numeral is omitted. */
  repeatDay: boolean
}

export interface DiaryMonth {
  key: string // "YYYY-MM"
  year: number
  month: number // 0-based
  items: DiaryItem[]
}

/** Month groups, newest first. Expects entries newest first (byNewest), as useEntries() returns them. */
export function groupDiary(entries: Entry[]): DiaryMonth[] {
  return groupByMonth(entries, (e) => e.watchedOn).map((g) => ({
    key: g.key,
    year: g.year,
    month: g.month,
    items: g.items.map((entry, i) => ({ entry, repeatDay: i > 0 && g.items[i - 1].watchedOn === entry.watchedOn })),
  }))
}

/** "14 films", "3 shows" or "12 entries" (mixed). */
export function monthCountLabel(entries: Pick<Entry, 'mediaKey'>[]): string {
  const n = entries.length
  const types = new Set(entries.map((e) => entryType(e)))
  if (types.size === 1 && types.has('movie')) return plural(n, 'film')
  if (types.size === 1 && types.has('tv')) return plural(n, 'show')
  return plural(n, 'entry', 'entries')
}

/**
 * Progressive render: the first `limit` rows across months (the last month may
 * be cut short). `rows` is the total row count either way.
 */
export function sliceMonths(months: DiaryMonth[], limit: number): { months: DiaryMonth[]; shown: number; rows: number } {
  const rows = months.reduce((n, m) => n + m.items.length, 0)
  if (rows <= limit) return { months, shown: rows, rows }
  const out: DiaryMonth[] = []
  let left = limit
  for (const m of months) {
    if (left <= 0) break
    if (m.items.length <= left) {
      out.push(m)
      left -= m.items.length
    } else {
      out.push({ ...m, items: m.items.slice(0, left) })
      left = 0
    }
  }
  return { months: out, shown: limit, rows }
}

/** The render limit that shows every row up to and including month `key`. */
export function limitThrough(months: DiaryMonth[], key: string): number {
  let n = 0
  for (const m of months) {
    n += m.items.length
    if (m.key === key) return n
  }
  return n
}

/* ---------- URL state (?y=2025&t=tv&r=b4&tag=cinema&tag=japan&q=ozu) ------------- */

export interface DiaryUrlState extends DiaryFilter {
  /** undefined = not chosen (use defaultYear). */
  year?: YearScope
}

export function parseDiaryParams(p: URLSearchParams): DiaryUrlState {
  const y = p.get('y')
  const year: YearScope | undefined = y === 'all' ? 'all' : y && /^\d{4}$/.test(y) ? Number(y) : undefined
  const t = p.get('t')
  const r = p.get('r') as RatingFilter | null
  return {
    year,
    type: t === 'movie' || t === 'tv' ? t : 'all',
    rating: r && RATING_VALUES.includes(r) ? r : 'any',
    tags: [...new Set(p.getAll('tag').filter(Boolean))],
    query: p.get('q') ?? '',
  }
}

export function diaryParams(s: DiaryUrlState): URLSearchParams {
  const p = new URLSearchParams()
  if (s.year != null) p.set('y', String(s.year))
  if (s.type !== 'all') p.set('t', s.type)
  if (s.rating !== 'any') p.set('r', s.rating)
  for (const t of s.tags) p.append('tag', t)
  if (s.query.trim()) p.set('q', s.query)
  return p
}
