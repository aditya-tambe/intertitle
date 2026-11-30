/**
 * Shelf model (PLAN F2): pure functions, no DOM, no Dexie.
 * One shelf item per media (film or show), built from the live entries:
 * the latest entry, the rating to show, the rewatch count, first accession.
 * Then filter (Films / Shows / All, decade), sort and count by decade.
 */
import { parseMediaKey, type Entry, type Media, type MediaType } from '../../db/db'
import { byNewest } from '../../db/entries'
import { normTitle } from '../../lib/text'

export type ShelfType = 'all' | MediaType
export type ShelfSort = 'watched' | 'rating' | 'title' | 'year'
/** Shelf style inside the "shelf" display: library rows or the archive wall. auto = the edition default. */
export type ShelfStyle = 'auto' | 'library' | 'archive'
export type Decade = number | 'all'

export const SHELF_TYPES: ShelfType[] = ['all', 'movie', 'tv']
export const SHELF_SORTS: ShelfSort[] = ['watched', 'rating', 'title', 'year']
export const SHELF_STYLES: ShelfStyle[] = ['auto', 'library', 'archive']

export const SORT_LABELS: Record<ShelfSort, string> = {
  watched: 'Last watched',
  rating: 'Rating',
  title: 'Title',
  year: 'Release year',
}

export interface ShelfEntry {
  key: string
  type: MediaType
  /** Cached media, or a stub while TMDB details are still loading. */
  media: Media
  /** True when `media` is only a stub (not in the cache yet). */
  stub: boolean
  latest: Entry
  /** Rating shown: the newest entry that has one (null if none ever rated). */
  rating: number | null
  liked: boolean
  /** watchedOn of the latest entry. */
  lastWatched: string
  /** Accession of the latest entry (tie-break for same-day watches). */
  lastAccession: number
  /** Accession of the first entry: when it entered the archive. */
  firstAccession: number
  /** Number of live entries (episodes count individually for shows). */
  count: number
  /** Entries flagged as rewatches. */
  rewatches: number
  /** TV: entries for single episodes. */
  episodes: number
  year?: number
}

/** A placeholder media for a key that isn't cached yet (rare: logs cache first). */
export function stubMedia(key: string): Media {
  const p = parseMediaKey(key)
  return { key, type: p?.type ?? 'movie', tmdbId: p?.tmdbId ?? 0, title: 'Untitled', fetchedAt: 0 }
}

/** Group live entries by media into shelf items (input order doesn't matter). */
export function buildShelf(entries: Entry[], media: Map<string, Media>): ShelfEntry[] {
  const groups = new Map<string, Entry[]>()
  for (const e of entries) {
    if (e.deletedAt) continue
    const g = groups.get(e.mediaKey)
    if (g) g.push(e)
    else groups.set(e.mediaKey, [e])
  }
  const out: ShelfEntry[] = []
  for (const [key, list] of groups) {
    list.sort(byNewest)
    const latest = list[0]
    const rated = list.find((e) => e.rating != null)
    const shown = rated ?? list.find((e) => e.liked) ?? latest
    const cached = media.get(key)
    const m = cached ?? stubMedia(key)
    let first = list[0].accession
    let rewatches = 0
    let episodes = 0
    for (const e of list) {
      if (e.accession < first) first = e.accession
      if (e.rewatch) rewatches++
      if (e.episode != null) episodes++
    }
    out.push({
      key,
      type: m.type,
      media: m,
      stub: !cached,
      latest,
      rating: shown.rating,
      liked: shown.liked,
      lastWatched: latest.watchedOn,
      lastAccession: latest.accession,
      firstAccession: first,
      count: list.length,
      rewatches,
      episodes,
      year: m.year,
    })
  }
  return out
}

/* ---------- decades ---------------------------------------------------------- */

export const decadeOf = (year: number | undefined): number | null => (year && year > 0 ? Math.floor(year / 10) * 10 : null)

/** "50s" for 1930–2020s (the plan's 50s…20s strip); the full "1920s" outside that, so 1920s and 2020s never share a label. */
export function decadeLabel(d: number): string {
  return d >= 1930 && d <= 2020 ? `${String(d).slice(2)}s` : `${d}s`
}

/** Spoken form for screen readers: "1950s". */
export const decadeName = (d: number) => `${d}s`

export interface DecadeCount {
  decade: number
  count: number
}

/** Decades that hold at least one item, oldest first. Undated items only count toward ALL. */
export function decadeCounts(items: ShelfEntry[]): DecadeCount[] {
  const m = new Map<number, number>()
  for (const it of items) {
    const d = decadeOf(it.year)
    if (d != null) m.set(d, (m.get(d) ?? 0) + 1)
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([decade, count]) => ({ decade, count }))
}

/* ---------- filter + sort ---------------------------------------------------- */

export function filterShelf(items: ShelfEntry[], o: { type?: ShelfType; decade?: Decade }): ShelfEntry[] {
  const type = o.type ?? 'all'
  const decade = o.decade ?? 'all'
  return items.filter((it) => (type === 'all' || it.type === type) && (decade === 'all' || decadeOf(it.year) === decade))
}

const byWatched = (a: ShelfEntry, b: ShelfEntry) =>
  a.lastWatched < b.lastWatched ? 1 : a.lastWatched > b.lastWatched ? -1 : b.lastAccession - a.lastAccession

const titleKey = (it: ShelfEntry) => normTitle(it.media.title) || it.media.title.toLowerCase()
const collator = typeof Intl !== 'undefined' ? new Intl.Collator(undefined, { sensitivity: 'base', numeric: true }) : null
const cmpText = (a: string, b: string) => (collator ? collator.compare(a, b) : a < b ? -1 : a > b ? 1 : 0)

/**
 * Sort a copy:
 *   watched → latest watch first (same day: latest accession first)
 *   rating  → highest first, liked before not-liked on a tie, unrated last; then last watched
 *   title   → A–Z ignoring leading articles and accents; then year
 *   year    → oldest release first (the archive reads chronologically), undated last; then title
 */
export function sortShelf(items: ShelfEntry[], sort: ShelfSort): ShelfEntry[] {
  const list = [...items]
  switch (sort) {
    case 'watched':
      return list.sort(byWatched)
    case 'rating':
      return list.sort((a, b) => {
        if (a.rating == null && b.rating != null) return 1
        if (b.rating == null && a.rating != null) return -1
        if (a.rating != null && b.rating != null && a.rating !== b.rating) return b.rating - a.rating
        if (a.liked !== b.liked) return a.liked ? -1 : 1
        return byWatched(a, b)
      })
    case 'title':
      return list.sort((a, b) => cmpText(titleKey(a), titleKey(b)) || (a.year ?? 0) - (b.year ?? 0) || byWatched(a, b))
    case 'year':
      return list.sort((a, b) => {
        if (a.year == null && b.year != null) return 1
        if (b.year == null && a.year != null) return -1
        return (a.year ?? 0) - (b.year ?? 0) || cmpText(titleKey(a), titleKey(b)) || byWatched(a, b)
      })
  }
}

/* ---------- words ---------------------------------------------------------- */

/** "312 films", "4 shows", "1 title" (mixed). */
export function countNoun(n: number, type: ShelfType, items: ShelfEntry[]): string {
  const kind = type !== 'all' ? type : items.length && items.every((i) => i.type === 'tv') ? 'tv' : items.some((i) => i.type === 'tv') ? 'mixed' : 'movie'
  const [one, many] = kind === 'tv' ? ['show', 'shows'] : kind === 'mixed' ? ['title', 'titles'] : ['film', 'films']
  return `${n} ${n === 1 ? one : many}`
}

/** "by last watched", "by rating", … */
export const sortPhrase = (s: ShelfSort) => `by ${SORT_LABELS[s].toLowerCase()}`

/** The edition default for the shelf display: Screening Room shows the archive wall. */
export function resolveStyle(style: ShelfStyle, theme: string): 'library' | 'archive' {
  if (style !== 'auto') return style
  return theme === 'screening' ? 'archive' : 'library'
}

/** Index of the item the archive wall features by default: the most recently watched. */
export function defaultFeatured(items: ShelfEntry[]): number {
  let best = -1
  for (let i = 0; i < items.length; i++) if (best < 0 || byWatched(items[i], items[best]) < 0) best = i
  return Math.max(0, best)
}

/** Cover height for a library row by usable width and density (spec §12.3: 132 / 112 on phones; larger on wide screens so 6–8 covers fit). */
export function shelfCoverHeight(width: number, density: 'comfortable' | 'compact'): number {
  const compact = density === 'compact'
  if (width >= 880) return compact ? 168 : 192
  if (width >= 600) return compact ? 132 : 156
  return compact ? 112 : 132
}

/**
 * How far below the arch's apex the first shelf row may start so its corners
 * clear the curve by `clear` px. `width` is the arch's own (capped) width and
 * its head is a full semicircle (the .arch-wrap rule), so r = width / 2 and
 * the curve's inset at depth d is r − √(r² − (r − d)²).
 */
export function archCapHeight(width: number, clear = 12, min = 96): number {
  const r = width / 2
  if (r <= clear) return min
  return Math.max(min, Math.ceil(r - Math.sqrt(2 * r * clear - clear * clear)))
}
