/**
 * Search ranking and filters (pure; rank.test.ts). Port of the mockup's search.js rerank, plus year hints:
 *   yours (diary / list) count a lot; then exact / prefix title matches, discounted hard when hardly anyone has
 *   seen the title; then how widely seen it is. "dune 2021" pins the year: the 2021 film wins, other years drop.
 */
import { fold, matchesQuery, normTitle } from '../../lib/text'
import type { MediaType } from '../../db/db'

/** The bits of a result ranking reads (api.ts Hit satisfies it). */
export interface Rankable {
  key: string
  type: MediaType
  title: string
  originalTitle?: string
  year?: number
  popularity: number
  voteCount: number
  voteAverage: number
  genreIds: number[]
}

/* ---------------- the query ---------------- */

export interface ParsedQuery {
  /** What was typed, trimmed. */
  full: string
  /** Without a trailing year hint ("dune 2021" → "dune"); same as full when there's none. */
  text: string
  /** The year hint, if any. */
  year?: number
}

/** "dune 2021", "dune (1984)" → a year hint. A bare year ("1917") or a far-future number ("2049") is a title. */
export function parseQuery(raw: string, nowYear = new Date().getFullYear()): ParsedQuery {
  const full = raw.trim().replace(/\s+/g, ' ')
  const m = /^(.*\S)\s+\(?(\d{4})\)?$/.exec(full)
  if (m) {
    const y = Number(m[2])
    if (y >= 1874 && y <= nowYear + 3) return { full, text: m[1], year: y }
  }
  return { full, text: full }
}

/* ---------------- matching ---------------- */

export const nrm = (s: string | undefined | null) => normTitle(s ?? '')
/** Names: folded, punctuation gone (no article stripping). */
export const nameNorm = (s: string) =>
  fold(s)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** 60 exact title, 35 title starts with it, 15 every word starts a title word, else 0. */
export function titleMatch(r: Pick<Rankable, 'title' | 'originalTitle'>, n: string): number {
  if (!n) return 0
  const t = nrm(r.title)
  const o = nrm(r.originalTitle)
  if (t === n || o === n) return 60
  if (t.startsWith(n) || (o && o.startsWith(n))) return 35
  if (matchesQuery(t, n) || (o && matchesQuery(o, n))) return 15
  return 0
}

/** Widely seen enough that a title match means it's the one you meant. */
export const credible = (r: Pick<Rankable, 'voteCount' | 'voteAverage' | 'popularity'>) => (r.voteCount ? r.voteCount >= 200 : r.voteAverage > 0 && r.popularity >= 20)

export interface RankContext {
  q: ParsedQuery
  /** Keys on your diary or list. */
  mine: Set<string>
}

/** Match quality for this query, year hint included: { match, year bonus }. */
function matchFor(r: Rankable, q: ParsedQuery): { m: number; yr: number } {
  const full = titleMatch(r, nrm(q.full))
  if (!q.year || q.text === q.full) return { m: full, yr: 0 }
  const text = titleMatch(r, nrm(q.text))
  // "wonder woman 1984" is a title: a full match beats the year reading
  if (full >= text) return { m: full, yr: 0 }
  const yr = r.year === q.year ? 90 : r.year && Math.abs(r.year - q.year) === 1 ? 30 : -40
  return { m: text, yr }
}

export function score(r: Rankable, ctx: RankContext): number {
  const { m, yr } = matchFor(r, ctx.q)
  return (ctx.mine.has(r.key) ? 70 : 0) + m * (credible(r) ? 1 : 0.15) + yr + 25 * Math.log10(1 + r.voteCount) + 10 * Math.log10(1 + r.popularity)
}

/** Best first; ties keep TMDB's order. Deduped by key. */
export function rerank<T extends Rankable>(list: T[], ctx: RankContext): T[] {
  const seen = new Set<string>()
  const uniq = list.filter((r) => (seen.has(r.key) ? false : (seen.add(r.key), true)))
  if (nrm(ctx.q.full).length < 1) return uniq
  return uniq
    .map((r, i) => ({ r, s: score(r, ctx), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.r)
}

/** The big top-result card is earned: it's yours and matches, or a credible title match, or the year you asked for. */
export function earnsTop(r: Rankable | undefined, ctx: RankContext): boolean {
  if (!r || !ctx.q.full) return false
  const { m, yr } = matchFor(r, ctx.q)
  if (ctx.mine.has(r.key) && m > 0) return true
  if (m >= 35 && (credible(r) || yr >= 90)) return true
  return false
}

/* ---------------- people ---------------- */

/** "nol" finds Christopher Nolan: the name or any word in it starts with the query. */
export function nameHit(name: string, q: string): boolean {
  const n = nameNorm(q)
  if (n.length < 2) return false
  const x = nameNorm(name)
  return x.startsWith(n) || x.split(' ').some((w) => w.startsWith(n))
}

export interface DiaryPerson {
  name: string
  /** Keys they directed / created, and keys they're in (your diary + list). */
  dir: Set<string>
  cast: Set<string>
}

interface PeopleSource {
  key: string
  directors?: string[]
  cast?: { name: string }[]
}

/** Everyone in the titles you've logged or listed. */
export function peopleIndex(items: Iterable<PeopleSource>): Map<string, DiaryPerson> {
  const idx = new Map<string, DiaryPerson>()
  const add = (name: string, key: string, role: 'dir' | 'cast') => {
    if (!name) return
    let p = idx.get(name)
    if (!p) idx.set(name, (p = { name, dir: new Set(), cast: new Set() }))
    p[role].add(key)
  }
  for (const m of items) {
    for (const d of m.directors ?? []) add(d, m.key, 'dir')
    for (const c of m.cast ?? []) add(c.name, m.key, 'cast')
  }
  return idx
}

/** People from your own titles whose name matches (3+ characters), most present first. */
export function diaryPeople(idx: Map<string, DiaryPerson>, q: string, limit = 2): DiaryPerson[] {
  if (nameNorm(q).length < 3) return []
  return [...idx.values()]
    .filter((p) => nameHit(p.name, q))
    .sort((a, b) => b.dir.size * 2 + b.cast.size - (a.dir.size * 2 + a.cast.size) || a.name.localeCompare(b.name))
    .slice(0, limit)
}

/** TMDB people worth a row: popularity ≥ 5 and the name matches. */
export const tmdbPeople = <P extends { name: string; popularity: number }>(people: P[], q: string, limit = 2): P[] =>
  people.filter((p) => p.popularity >= 5 && nameHit(p.name, q)).slice(0, limit)

/* ---------------- filters ---------------- */

export interface Genre {
  id: number
  label: string
  /** TMDB genre ids that count, for films and for shows. */
  movie: number[]
  tv: number[]
}

export const GENRES: Genre[] = [
  { id: 18, label: 'drama', movie: [18], tv: [18] },
  { id: 35, label: 'comedy', movie: [35], tv: [35] },
  { id: 878, label: 'sci-fi', movie: [878], tv: [10765] },
  { id: 27, label: 'horror', movie: [27], tv: [9648] },
  { id: 10749, label: 'romance', movie: [10749], tv: [18] },
  { id: 16, label: 'animation', movie: [16], tv: [16] },
  { id: 80, label: 'crime', movie: [80], tv: [80] },
  { id: 53, label: 'thriller', movie: [53], tv: [9648] },
  { id: 99, label: 'docs', movie: [99], tv: [99] },
]
export const genreById = (id: number | null | undefined) => GENRES.find((g) => g.id === id) ?? null

export const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]

/** TMDB's genre names (films and shows) → ids, for cached Media that only stores names. */
const GENRE_NAMES: Record<string, number> = {
  action: 28,
  adventure: 12,
  animation: 16,
  comedy: 35,
  crime: 80,
  documentary: 99,
  drama: 18,
  family: 10751,
  fantasy: 14,
  history: 36,
  horror: 27,
  music: 10402,
  mystery: 9648,
  romance: 10749,
  'science fiction': 878,
  'tv movie': 10770,
  thriller: 53,
  war: 10752,
  western: 37,
  'action & adventure': 10759,
  kids: 10762,
  news: 10763,
  reality: 10764,
  'sci-fi & fantasy': 10765,
  soap: 10766,
  talk: 10767,
  'war & politics': 10768,
}
export const genreIdsFromNames = (names: string[]) => names.map((n) => GENRE_NAMES[n.toLowerCase()]).filter((x): x is number => x != null)

export type TypeFilter = 'all' | MediaType

export interface Filters {
  type: TypeFilter
  decade: number | null
  genre: number | null
}

export function passes(r: Pick<Rankable, 'type' | 'year' | 'genreIds'>, f: Filters): boolean {
  if (f.type !== 'all' && r.type !== f.type) return false
  if (f.decade) {
    if (!r.year || r.year < f.decade || r.year > f.decade + 9) return false
  }
  if (f.genre) {
    const g = genreById(f.genre)
    const ids = g ? (r.type === 'tv' ? g.tv : g.movie) : [f.genre]
    if (!r.genreIds.some((x) => ids.includes(x))) return false
  }
  return true
}

/* ---------------- moods (zero state) ---------------- */

/** The mockup's mood tiles. Art paths from its TMDB snapshot (images are stable), so the zero state costs no calls. */
export const MOODS = [
  { word: 'cry.', genre: 18, art: '/7HR38hMBl23lf38MAN63y4pKsHz.jpg', shape: 'circ' },
  { word: 'laugh.', genre: 35, art: '/fIwiFha3WPu5nHkBeMQ4GzEk0Hv.jpg', shape: 'arch' },
  { word: 'brain|melt.', genre: 878, art: '/tlm8UkiQsitc8rSuIAscQDCnP8d.jpg', shape: 'circ' },
  { word: 'scream.', genre: 27, art: '/tcheoA2nPATCm2vvXw2hVQoaEFD.jpg', shape: 'arch' },
  { word: 'cartoons.', genre: 16, art: '/m4TUa2ciEWSlk37rOsjiSIvZDXE.jpg', shape: 'circ' },
  { word: 'crime.', genre: 80, art: '/ejdD20cdHNFAYAN2DlqPToXKyzx.jpg', shape: 'arch' },
] as const

/* ---------------- local (your titles; offline) ---------------- */

interface LocalSearchable {
  title: string
  originalTitle?: string
  year?: number
  directors?: string[]
  cast?: { name: string }[]
}

/** Your own titles matching a query: title words first, then directors and cast (3+ characters). */
export function localMatch(m: LocalSearchable, q: ParsedQuery): number {
  const n = nrm(q.text)
  if (!n) return 0
  const t = titleMatch(m, n)
  if (t) return t + (q.year && m.year === q.year ? 20 : 0)
  if (n.length >= 3 && [...(m.directors ?? []), ...(m.cast ?? []).map((c) => c.name)].some((p) => nameHit(p, q.text))) return 5
  return 0
}

/* ---------------- recent searches ---------------- */

export const RECENT_MAX = 8

/** Put a query at the front (deduped case- and accent-insensitively). */
export function pushRecent(list: string[], query: string, max = RECENT_MAX): string[] {
  const q = query.trim().replace(/\s+/g, ' ')
  if (q.length < 2) return list
  return [q, ...list.filter((x) => fold(x) !== fold(q))].slice(0, max)
}
