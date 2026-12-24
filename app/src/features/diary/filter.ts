/**
 * Diary logic (pure, unit-tested): year scope, filters (type, rating, tags),
 * in-diary search, month grouping with the repeat-day rule, binge runs (a show's
 * entries on one day fold into one row), the "no date" section, URL round-trip,
 * and the progressive-render slice used to keep 5,000 entries smooth.
 */
import type { Entry, Media, MediaType } from '../../db/db'
import { parseMediaKey } from '../../db/db'
import { groupByMonth, yearOf } from '../../lib/dates'
import type { RatingMode } from '../../lib/rating'
import { matchesQuery, plural, unitLabel } from '../../lib/text'
import { isDated } from '../stats/compute'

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

/**
 * One printed row: a single entry, or a run (a binge): two or more entries for the same show on the same day,
 * folded into one row that opens to show them. Entries are never changed; this is display only.
 */
export type DiaryRow = DiaryEntryRow | DiaryRun
export interface DiaryEntryRow {
  kind: 'entry'
  id: string
  entry: Entry
}
export interface DiaryRun {
  kind: 'run'
  id: string
  mediaKey: string
  watchedOn: string
  /** Diary order (newest first). */
  entries: Entry[]
}

export interface DiaryMonth {
  key: string // "YYYY-MM", or UNDATED_KEY
  year: number
  month: number // 0-based
  items: DiaryItem[]
  /** What prints: the entries, each binge folded into one run. */
  rows: DiaryRow[]
  /** The "no date" section: entries saved as watched some time ago, with no real date. */
  undated?: boolean
}

/** The key of the "no date" section, which always comes last. */
export const UNDATED_KEY = 'undated'

/** A run's id: one per show per day, so it survives its newest entry being deleted. */
export const runId = (mediaKey: string, watchedOn: string) => `run:${mediaKey}@${watchedOn}`
export const isRunId = (id: string) => id.startsWith('run:')

/** The section an entry prints in: its month, or the "no date" section. */
export const sectionKeyOf = (e: Entry) => (isDated(e) ? e.watchedOn.slice(0, 7) : UNDATED_KEY)

/**
 * Folds a show's entries on the same day into runs. A run sits where its newest entry would, its members in diary
 * order. Films, and a show with one entry that day, stay single rows.
 */
export function foldRuns(entries: Entry[]): DiaryRow[] {
  const runKey = (e: Entry) => (e.mediaKey.startsWith('tv:') ? `${e.mediaKey}@${e.watchedOn}` : '')
  const counts = new Map<string, number>()
  for (const e of entries) {
    const k = runKey(e)
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const out: DiaryRow[] = []
  const runs = new Map<string, DiaryRun>()
  for (const e of entries) {
    const k = runKey(e)
    if (!k || (counts.get(k) ?? 0) < 2) {
      out.push({ kind: 'entry', id: e.id, entry: e })
      continue
    }
    const run = runs.get(k)
    if (run) run.entries.push(e)
    else {
      const r: DiaryRun = { kind: 'run', id: runId(e.mediaKey, e.watchedOn), mediaKey: e.mediaKey, watchedOn: e.watchedOn, entries: [e] }
      runs.set(k, r)
      out.push(r)
    }
  }
  return out
}

/** Every entry a row stands for. */
export const rowEntries = (r: DiaryRow): Entry[] => (r.kind === 'run' ? r.entries : [r.entry])

/**
 * Month groups, newest first, then the "no date" section last (entries saved as watched some time ago: their date
 * is only the day they were logged). Expects entries newest first (byNewest), as useEntries() returns them.
 */
export function groupDiary(entries: Entry[]): DiaryMonth[] {
  const dated: Entry[] = []
  const undated: Entry[] = []
  for (const e of entries) (isDated(e) ? dated : undated).push(e)
  const items = (list: Entry[]) => list.map((entry, i) => ({ entry, repeatDay: i > 0 && list[i - 1].watchedOn === entry.watchedOn }))
  const out: DiaryMonth[] = groupByMonth(dated, (e) => e.watchedOn).map((g) => ({
    key: g.key,
    year: g.year,
    month: g.month,
    items: items(g.items),
    rows: foldRuns(g.items),
  }))
  if (undated.length) out.push({ key: UNDATED_KEY, year: 0, month: 0, items: items(undated), rows: foldRuns(undated), undated: true })
  return out
}

/* ---------- Runs: what a folded row says ------------------------------------------ */

/** Numbers as runs of consecutive ones: [5, 1, 2, 3] → [[1, 3], [5, 5]]. */
export function numberRanges(ns: number[]): [number, number][] {
  const out: [number, number][] = []
  for (const n of [...new Set(ns)].sort((a, b) => a - b)) {
    const last = out[out.length - 1]
    if (last && n === last[1] + 1) last[1] = n
    else out.push([n, n])
  }
  return out
}

/**
 * What a run covers, in the diary's unit style: "S2·E1–E10", "S2·E1–E3, E5", "S1·E9–E10, S2·E1", "season 1, season 2".
 * A season with more than three gaps prints first to last episode (the count beside it says how many).
 */
export function runLabel(entries: Pick<Entry, 'season' | 'episode'>[]): string {
  const eps = new Map<number, number[]>()
  const seasons = new Set<number>()
  let whole = false
  for (const e of entries) {
    if (e.season == null) whole = true
    else if (e.episode == null) seasons.add(e.season)
    else eps.set(e.season, [...(eps.get(e.season) ?? []), e.episode])
  }
  const parts: string[] = whole ? ['series'] : []
  for (const s of [...new Set([...seasons, ...eps.keys()])].sort((a, b) => a - b)) {
    if (seasons.has(s)) parts.push(`season ${s}`)
    const list = eps.get(s)
    if (!list) continue
    let r = numberRanges(list)
    if (r.length > 3) r = [[r[0][0], r[r.length - 1][1]]]
    parts.push(`S${s}·${r.map(([a, b]) => (a === b ? `E${a}` : `E${a}–E${b}`)).join(', ')}`)
  }
  return parts.join(', ')
}

/** "10 episodes", "2 seasons", or "3 logs" when a run mixes them. */
export function runCount(entries: Pick<Entry, 'season' | 'episode'>[]): string {
  const n = entries.length
  if (entries.every((e) => e.season != null && e.episode != null)) return plural(n, 'episode')
  if (entries.every((e) => e.season != null && e.episode == null)) return plural(n, 'season')
  return plural(n, 'log')
}

export interface RunSummary {
  /** The best rating in the run (1–10), or null when nothing in it is rated. */
  best: number | null
  /** Every entry is loved (a swipe right on the run unloves them all; otherwise it loves them all). */
  allLiked: boolean
  anyLiked: boolean
  anyRewatch: boolean
}

export function runSummary(entries: Pick<Entry, 'rating' | 'liked' | 'rewatch'>[]): RunSummary {
  let best: number | null = null
  for (const e of entries) if (e.rating != null && (best == null || e.rating > best)) best = e.rating
  return {
    best,
    allLiked: entries.length > 0 && entries.every((e) => e.liked),
    anyLiked: entries.some((e) => e.liked),
    anyRewatch: entries.some((e) => e.rewatch),
  }
}

/* ---------- Counts --------------------------------------------------------------- */

export interface DiaryTally {
  /** Printed rows: a binge counts once. */
  rows: number
  /** Binges (runs). */
  runs: number
  /** Entries folded into the runs. */
  inRuns: number
  /** Every run is episodes, so its entries can be called episodes. */
  runsAreEpisodes: boolean
  /** Rows with a rewatch in them. */
  rewatches: number
  /** Rows rated five stars (a run by its best). */
  fives: number
}

export function tallyRows(rows: DiaryRow[]): DiaryTally {
  const t: DiaryTally = { rows: rows.length, runs: 0, inRuns: 0, runsAreEpisodes: true, rewatches: 0, fives: 0 }
  for (const r of rows) {
    const list = rowEntries(r)
    if (r.kind === 'run') {
      t.runs += 1
      t.inRuns += list.length
      if (!list.every((e) => e.episode != null)) t.runsAreEpisodes = false
    }
    if (list.some((e) => e.rewatch)) t.rewatches += 1
    if (list.some((e) => e.rating === 10)) t.fives += 1
  }
  return t
}

/** "19 entries", or "19 entries (14 episodes in 2 binges)" when binges were folded. */
export function rowsPhrase(t: Pick<DiaryTally, 'rows' | 'runs' | 'inRuns' | 'runsAreEpisodes'>): string {
  const head = plural(t.rows, 'entry', 'entries')
  if (!t.runs) return head
  return `${head} (${plural(t.inRuns, t.runsAreEpisodes ? 'episode' : 'log')} in ${plural(t.runs, 'binge')})`
}

/** The line under "diary.": rows (a binge once), rewatches, five-stars. */
export function diaryQuip(t: DiaryTally): string {
  if (!t.rows) return 'nothing logged. the night is young.'
  const head = rowsPhrase(t)
  if (!t.fives) return `${head}. no five-stars yet.`
  return `${head}. ${plural(t.rewatches, 'rewatch', 'rewatches')}. ${t.fives} five-star${t.fives === 1 ? '' : 's'}.`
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
