/**
 * Letterboxd import / export, the pure half (PLAN.md §5 F8). No DOM, no Dexie:
 * everything here is unit-tested in Node.
 *
 *  parseLetterboxdCsv(text, kind)  CSV text → LbRow[]
 *  classifyCsv(path, header)       which Letterboxd file a CSV is
 *  buildPlan(files)                every row → planned entries + watchlist items, per film
 *  pickMatch(candidates, name, y)  choose the TMDB result for a Letterboxd film
 *  planToWrites(plan, matches)     planned rows → repo inputs (NewEntry, watchlist)
 *  toLetterboxdCsv(entries, media) our films → Letterboxd's import CSV
 *
 * Letterboxd export columns:
 *   diary.csv     Date, Name, Year, Letterboxd URI, Rating, Rewatch, Tags, Watched Date
 *   reviews.csv   Date, Name, Year, Letterboxd URI, Rating, Rewatch, Review, Tags, Watched Date
 *   ratings.csv   Date, Name, Year, Letterboxd URI, Rating
 *   watched.csv   Date, Name, Year, Letterboxd URI
 *   watchlist.csv Date, Name, Year, Letterboxd URI
 *   likes/films.csv  Date, Name, Year, Letterboxd URI
 */
import Papa from 'papaparse'
import { parseMediaKey, type Entry, type Media } from '../../db/db'
import type { NewEntry } from '../../db/entries'
import { isValidLocalDate, parseLocalDate, today, type LocalDate } from '../../lib/dates'
import { fromFiveScale, toFiveScale } from '../../lib/rating'
import { normTitle, titleSimilarity } from '../../lib/text'
import type { MediaSummary } from '../../lib/tmdb'

export type LbKind = 'diary' | 'reviews' | 'ratings' | 'watched' | 'watchlist' | 'likes'
export const LB_KINDS: LbKind[] = ['diary', 'reviews', 'ratings', 'watched', 'watchlist', 'likes']

/** The tag marking an entry that came from watched.csv without a diary date. */
export const WATCHED_NO_DATE_TAG = 'letterboxd-watched'

export interface LbRow {
  /** "Date" column: logged / added / rated date. */
  date: LocalDate | null
  name: string
  year?: number
  uri: string
  /** 1–10 (half stars), from Letterboxd's 0.5–5. */
  rating: number | null
  rewatch: boolean
  tags: string[]
  watchedDate: LocalDate | null
  review: string
}

export type LbFiles = Partial<Record<LbKind, LbRow[]>>

/* ---------- CSV parsing ------------------------------------------------------ */

const normTag = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase()

function cleanDate(s: string | undefined): LocalDate | null {
  const v = (s ?? '').trim().slice(0, 10)
  return isValidLocalDate(v) ? v : null
}

/** Parse one Letterboxd CSV. Rows without a film name are dropped. */
export function parseLetterboxdCsv(text: string): LbRow[] {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase(),
  })
  const rows: LbRow[] = []
  for (const r of res.data) {
    const name = (r['name'] ?? '').trim()
    if (!name) continue
    const y = parseInt((r['year'] ?? '').trim(), 10)
    rows.push({
      date: cleanDate(r['date']),
      name,
      year: Number.isFinite(y) && y > 1800 ? y : undefined,
      uri: (r['letterboxd uri'] ?? '').trim(),
      rating: fromFiveScale((r['rating'] ?? '').trim() || null),
      rewatch: /^(yes|true|1)$/i.test((r['rewatch'] ?? '').trim()),
      tags: (r['tags'] ?? '')
        .split(',')
        .map(normTag)
        .filter(Boolean),
      watchedDate: cleanDate(r['watched date']),
      review: (r['review'] ?? '').replace(/\r\n/g, '\n').trim(),
    })
  }
  return rows
}

/** The CSV's header row, lower-cased (for classifying renamed files). */
export function csvHeader(text: string): string[] {
  const first = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? ''
  return (Papa.parse<string[]>(first).data[0] ?? []).map((h) => h.trim().toLowerCase())
}

/**
 * Which Letterboxd file is this? By path first (zips nest a folder, and
 * deleted/, orphaned/ and lists/ hold files we must ignore), then by header.
 */
export function classifyCsv(path: string, header: string[] = []): LbKind | null {
  const p = path.replace(/\\/g, '/').toLowerCase()
  if (!p.endsWith('.csv')) return null
  const parts = p.split('/')
  const base = parts[parts.length - 1]
  const dirs = parts.slice(0, -1)
  if (dirs.some((d) => d === 'deleted' || d === 'orphaned' || d === 'lists')) return null
  if (dirs[dirs.length - 1] === 'likes') return base === 'films.csv' ? 'likes' : null
  for (const k of ['diary', 'reviews', 'ratings', 'watched', 'watchlist'] as const) if (base === `${k}.csv`) return k
  // A renamed single file: guess from the columns (only when it is a top-level pick).
  if (dirs.length) return null
  const has = (c: string) => header.includes(c)
  if (!has('name')) return null
  if (has('review')) return 'reviews'
  if (has('watched date')) return 'diary'
  if (has('rating')) return 'ratings'
  if (/watchlist/.test(base)) return 'watchlist'
  if (/like/.test(base)) return 'likes'
  return 'watched'
}

/* ---------- The plan --------------------------------------------------------- */

/** Stable key for one Letterboxd film: normalised title + year. */
export const filmKey = (name: string, year?: number) => `${normTitle(name)}|${year ?? ''}`

export interface PlanFilm {
  key: string
  name: string
  year?: number
  /** Number of planned entries + watchlist rows for this film. */
  rows: number
}

export interface PlanEntry {
  film: string
  watchedOn: LocalDate
  rating: number | null
  rewatch: boolean
  liked: boolean
  tags: string[]
  review: string
  /** diary: a dated log; watched: "watched, no date" (tagged); reviews: a review with no diary row. */
  source: 'diary' | 'reviews' | 'watched'
  uri: string
}

export interface PlanWatch {
  film: string
  addedAt: number
}

export interface ImportPlan {
  films: PlanFilm[]
  entries: PlanEntry[]
  watchlist: PlanWatch[]
  /** Rows read per file. */
  counts: Partial<Record<LbKind, number>>
  /** Reviews attached to a diary row (rest became their own entries). */
  reviewsAttached: number
}

const localMs = (d: LocalDate) => parseLocalDate(d).getTime()

/** Turn the parsed files into one deduplicated plan. `now` is today's date (tests pass it). */
export function buildPlan(files: LbFiles, now: LocalDate = today()): ImportPlan {
  const films = new Map<string, PlanFilm>()
  const touch = (r: LbRow) => {
    const key = filmKey(r.name, r.year)
    const f = films.get(key)
    if (f) f.rows++
    else films.set(key, { key, name: r.name, year: r.year, rows: 1 })
    return key
  }
  const clamp = (d: LocalDate) => (d > now ? now : d)
  const entries: PlanEntry[] = []

  // 1. Diary rows: one entry each.
  for (const r of files.diary ?? []) {
    const d = r.watchedDate ?? r.date
    if (!d) continue
    entries.push({ film: touch(r), watchedOn: clamp(d), rating: r.rating, rewatch: r.rewatch, liked: false, tags: r.tags, review: '', source: 'diary', uri: r.uri })
  }

  // 2. Reviews: attach to the diary row (same URI, else same film + watched date); otherwise their own entry.
  let reviewsAttached = 0
  for (const r of files.reviews ?? []) {
    if (!r.review) continue
    const key = filmKey(r.name, r.year)
    const d = r.watchedDate ?? r.date
    const target =
      (r.uri && entries.find((e) => e.source === 'diary' && e.uri === r.uri && !e.review)) ||
      (d && entries.find((e) => e.film === key && e.watchedOn === clamp(d) && !e.review)) ||
      null
    if (target) {
      target.review = r.review
      if (target.rating == null && r.rating != null) target.rating = r.rating
      reviewsAttached++
      continue
    }
    if (!d) continue
    entries.push({ film: touch(r), watchedOn: clamp(d), rating: r.rating, rewatch: r.rewatch, liked: false, tags: r.tags, review: r.review, source: 'reviews', uri: r.uri })
  }

  // 3. Watched / rated films with no dated entry: one "watched, no date" entry each.
  const hasEntry = new Set(entries.map((e) => e.film))
  const ratings = new Map<string, number>()
  for (const r of files.ratings ?? []) if (r.rating != null) ratings.set(filmKey(r.name, r.year), r.rating)
  const undated = new Map<string, LbRow>()
  for (const r of [...(files.watched ?? []), ...(files.ratings ?? [])]) {
    const key = filmKey(r.name, r.year)
    if (hasEntry.has(key) || undated.has(key)) continue
    undated.set(key, r)
  }
  for (const [key, r] of undated) {
    const d = r.date ?? now
    touch(r)
    entries.push({ film: key, watchedOn: clamp(d), rating: ratings.get(key) ?? null, rewatch: false, liked: false, tags: [WATCHED_NO_DATE_TAG], review: '', source: 'watched', uri: r.uri })
  }

  // Chronological, so accession numbers follow the order you watched things.
  entries.sort((a, b) => (a.watchedOn < b.watchedOn ? -1 : a.watchedOn > b.watchedOn ? 1 : 0))

  // 4. Likes: the most recent entry of a liked film.
  for (const r of files.likes ?? []) {
    const key = filmKey(r.name, r.year)
    for (let i = entries.length - 1; i >= 0; i--)
      if (entries[i].film === key) {
        entries[i].liked = true
        break
      }
  }

  // 5. Watchlist.
  const watchlist: PlanWatch[] = []
  const seenWl = new Set<string>()
  for (const r of files.watchlist ?? []) {
    const key = filmKey(r.name, r.year)
    if (seenWl.has(key)) continue
    seenWl.add(key)
    touch(r)
    watchlist.push({ film: key, addedAt: r.date ? localMs(r.date) : Date.now() })
  }

  const counts: Partial<Record<LbKind, number>> = {}
  for (const k of LB_KINDS) if (files[k]) counts[k] = files[k]!.length
  return { films: [...films.values()], entries, watchlist, counts, reviewsAttached }
}

/* ---------- TMDB matching ---------------------------------------------------- */

/**
 * Pick the TMDB film for a Letterboxd title + year, or null.
 * Accepts a close title (≥ 0.8 similar, title or original title) within a year,
 * or a looser title (≥ 0.6) with the exact year. TMDB's own order breaks ties.
 */
export function pickMatch(candidates: MediaSummary[], name: string, year?: number): MediaSummary | null {
  let best: MediaSummary | null = null
  let bestScore = -Infinity
  candidates.forEach((c, i) => {
    if (c.type !== 'movie') return
    const sim = Math.max(titleSimilarity(name, c.title), c.originalTitle ? titleSimilarity(name, c.originalTitle) : 0)
    const diff = year && c.year ? Math.abs(year - c.year) : null
    const ok = (sim >= 0.8 && (diff == null || diff <= 1)) || (sim >= 0.6 && diff === 0)
    if (!ok) return
    const score = sim + (diff === 0 ? 0.3 : diff === 1 ? 0.1 : 0) - i * 0.01
    if (score > bestScore) {
      bestScore = score
      best = c
    }
  })
  return best
}

/** Search strategy: title + year, then title alone, then the part before a colon. */
export async function matchFilm(
  film: { name: string; year?: number },
  search: (q: string, year?: number) => Promise<MediaSummary[]>,
): Promise<MediaSummary | null> {
  if (film.year) {
    const hit = pickMatch(await search(film.name, film.year), film.name, film.year)
    if (hit) return hit
  }
  const hit = pickMatch(await search(film.name), film.name, film.year)
  if (hit) return hit
  const short = film.name.split(/:\s| – | - /)[0]?.trim()
  // The fuzzy fallback compares against the short title, so it demands the year to be safe.
  if (film.year && short && short !== film.name && short.length >= 3) return pickMatch(await search(short, film.year), short, film.year)
  return null
}

/* ---------- Plan → repo writes ---------------------------------------------- */

export interface PlannedWrites {
  entries: NewEntry[]
  watchlist: { mediaKey: string; addedAt: number }[]
  /** Films with no match (in the order they appear). */
  unmatched: PlanFilm[]
}

/** Map the plan through the matches (filmKey → mediaKey). Only films listed in `only` when given. */
export function planToWrites(plan: ImportPlan, matches: Map<string, string>, only?: Set<string>): PlannedWrites {
  const pick = (film: string) => (only && !only.has(film) ? undefined : matches.get(film))
  const entries: NewEntry[] = []
  for (const e of plan.entries) {
    const mediaKey = pick(e.film)
    if (!mediaKey) continue
    entries.push({ mediaKey, watchedOn: e.watchedOn, rating: e.rating, rewatch: e.rewatch, liked: e.liked, tags: e.tags, review: e.review, spoilers: false, season: null, episode: null })
  }
  const watchlist: { mediaKey: string; addedAt: number }[] = []
  for (const w of plan.watchlist) {
    const mediaKey = pick(w.film)
    if (mediaKey) watchlist.push({ mediaKey, addedAt: w.addedAt })
  }
  const unmatched = plan.films.filter((f) => (!only || only.has(f.key)) && !matches.has(f.key))
  return { entries, watchlist, unmatched }
}

/* ---------- Export ----------------------------------------------------------- */

/** Letterboxd's importer columns (letterboxd.com/about/importing-data). */
export const LB_EXPORT_COLUMNS = ['tmdbID', 'Title', 'Year', 'Rating', 'WatchedDate', 'Rewatch', 'Tags', 'Review'] as const

export interface ExportOptions {
  /** Only entries never exported (no exportedAt). */
  fresh?: boolean
  /** Only entries created after this time (ms): this device's last export, for rows from before exportedAt. */
  since?: number
  /** Leave out entries a Letterboxd import wrote (source 'letterboxd'). */
  skipLetterboxd?: boolean
  /** Entry ids to leave out too (this device's import list, for rows from before source). */
  exclude?: Set<string>
}

export interface ExportResult {
  csv: string
  /** Rows written. */
  count: number
  /** Live entries left out because they are TV (Letterboxd is films only). */
  skippedTv: number
}

/** Which entries an export would include (films only, alive, by the options). */
export function exportableEntries(entries: Entry[], opts: ExportOptions = {}): { films: Entry[]; skippedTv: number } {
  let skippedTv = 0
  const films: Entry[] = []
  for (const e of entries) {
    if (e.deletedAt) continue
    if (opts.fresh && e.exportedAt) continue
    if (opts.since != null && e.createdAt <= opts.since) continue
    if (opts.skipLetterboxd && e.source === 'letterboxd') continue
    if (opts.exclude?.has(e.id)) continue
    if (parseMediaKey(e.mediaKey)?.type !== 'movie') {
      skippedTv++
      continue
    }
    films.push(e)
  }
  films.sort((a, b) => (a.watchedOn < b.watchedOn ? -1 : a.watchedOn > b.watchedOn ? 1 : a.accession - b.accession))
  return { films, skippedTv }
}

/**
 * CSV/formula injection guard for free text (reviews, tags). This file is
 * meant for Letterboxd's importer, which keeps a leading apostrophe as part of
 * the text, so ordinary writing ("@kurosawa fans", "-ish, but lovely", "--")
 * is exported exactly as written. Only a cell that would CALL something when
 * opened in Excel or Sheets (=, +, - or @ followed by a function name and "(",
 * e.g. =HYPERLINK(...)), or an "=" formula with a cell reference, gets the
 * spreadsheet's leading apostrophe. A leading tab or CR is never meaningful
 * text and is guarded too.
 */
const FORMULA_CALL = /^[=+\-@]\s*[A-Za-z_][A-Za-z0-9_.]*\s*\(/
const FORMULA_REF = /^=\s*\$?[A-Za-z]{1,3}\$?\d+/
export function safeCell(s: string): string {
  return /^[\t\r]/.test(s) || FORMULA_CALL.test(s) || FORMULA_REF.test(s) ? `'${s}` : s
}

/**
 * Our entries → Letterboxd import CSV. Ratings go back to 0.5–5. Entries we
 * imported as "watched, no date" export without a WatchedDate (so Letterboxd
 * marks them watched instead of inventing a diary entry), and our internal tag is dropped.
 */
export function toLetterboxdCsv(entries: Entry[], media: Map<string, Pick<Media, 'title' | 'year'>>, opts: ExportOptions = {}): ExportResult {
  const { films, skippedTv } = exportableEntries(entries, opts)
  const rows = films.map((e) => {
    const m = media.get(e.mediaKey)
    const undated = e.tags.includes(WATCHED_NO_DATE_TAG)
    const five = toFiveScale(e.rating)
    return [
      String(parseMediaKey(e.mediaKey)!.tmdbId),
      m?.title ?? '',
      m?.year != null ? String(m.year) : '',
      five == null ? '' : String(five),
      undated ? '' : e.watchedOn,
      e.rewatch ? 'true' : 'false',
      safeCell(e.tags.filter((t) => t !== WATCHED_NO_DATE_TAG).join(', ')),
      safeCell(e.review ?? ''),
    ]
  })
  const csv = Papa.unparse({ fields: [...LB_EXPORT_COLUMNS], data: rows }, { newline: '\n', quotes: false })
  return { csv: csv + '\n', count: rows.length, skippedTv }
}
