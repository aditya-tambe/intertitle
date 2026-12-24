/**
 * Person page logic (pure): a TMDB person with combined credits → the head line ("known for directing · 1970 ·
 * london") and the work in groups (directed, acted, wrote, crew), each card marked with what your diary knows
 * (seen, your stars, loved, on your list), then sorted by how widely seen it is or by year.
 * No React, no Dexie: PersonPage.tsx feeds it the raw TMDB answer and your entries.
 */
import { mediaKey, type Entry, type MediaType } from '../../db/db'
import { snapRating } from '../../look/starText'

/* ---------------- TMDB shapes (only what we read) ---------------- */

export interface RawCredit {
  id: number
  media_type?: string
  title?: string
  name?: string
  release_date?: string
  first_air_date?: string
  poster_path?: string | null
  popularity?: number
  vote_count?: number
  genre_ids?: number[]
  character?: string
  job?: string
  department?: string
  episode_count?: number
}

export interface RawPerson {
  id: number
  name?: string
  profile_path?: string | null
  known_for_department?: string
  birthday?: string | null
  deathday?: string | null
  place_of_birth?: string | null
  combined_credits?: { cast?: RawCredit[]; crew?: RawCredit[] }
}

/* ---------------- our shapes ---------------- */

export type Group = 'directed' | 'acted' | 'wrote' | 'crew'
export const GROUP_WORD: Record<Group, string> = { directed: 'directed.', acted: 'acted.', wrote: 'wrote.', crew: 'crew.' }

export type PersonSort = 'popular' | 'year'
export const PERSON_SORTS: readonly PersonSort[] = ['popular', 'year']

export interface Credit {
  key: string
  type: MediaType
  tmdbId: number
  title: string
  year?: number
  /** "YYYY-MM-DD" or null when TMDB has none (announced, undated). */
  date: string | null
  posterPath: string | null
  /** How widely seen: votes and popularity on a log scale (as search ranks a person's credits). */
  score: number
  /** acted: the part(s) played; other groups: the job(s), lowercase ("producer", "editor"). */
  roles: string[]
  /** TV: episodes they're credited on (largest across the credits merged here). */
  episodes?: number
}

export interface PersonData {
  id: number
  name: string
  profilePath: string | null
  /** TMDB's known_for_department, lowercased ("directing", "acting"); '' when unknown. */
  knownFor: string
  born?: number
  died?: number
  place?: string
  groups: { group: Group; credits: Credit[] }[]
}

/** What your diary knows about one title. */
export interface Mine {
  /** Your latest rating for it, 1–10 (any rated entry, newest first); null when never rated. */
  rating: number | null
  liked: boolean
  logs: number
}

/* ---------------- building ---------------- */

// talk shows, news, reality: a director's guest spots aren't their work
const NOT_THEIR_WORK = new Set([10763, 10764, 10767])
const DOCUMENTARY = 99
const SELF = /\b(self|himself|herself|themselves|narrator \(archive|archive footage)\b/i
const yearOf = (d?: string | null) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : undefined)

const isDirecting = (c: RawCredit) => c.job === 'Director' || c.job === 'Creator' || c.department === 'Creator'
const isWriting = (c: RawCredit) => c.department === 'Writing'

/** The person's own page as a TMDB answer turned into groups. `seen` keeps a posterless credit you've logged. */
export function buildPerson(raw: RawPerson, seen: (key: string) => boolean = () => false): PersonData {
  const groups = new Map<Group, Map<string, Credit>>()
  const add = (group: Group, r: RawCredit, role: string) => {
    const type = r.media_type === 'movie' || r.media_type === 'tv' ? r.media_type : null
    if (!type || !r.id) return
    if ((r.genre_ids ?? []).some((g) => NOT_THEIR_WORK.has(g))) return
    const key = mediaKey(type, r.id)
    if (!r.poster_path && !seen(key)) return
    let g = groups.get(group)
    if (!g) groups.set(group, (g = new Map()))
    const cur = g.get(key)
    const role0 = role.trim().toLowerCase()
    if (cur) {
      if (role0 && !cur.roles.includes(role0)) cur.roles.push(role0)
      if (r.episode_count && r.episode_count > (cur.episodes ?? 0)) cur.episodes = r.episode_count
      return
    }
    const date = r.release_date || r.first_air_date || null
    g.set(key, {
      key,
      type,
      tmdbId: r.id,
      title: r.title ?? r.name ?? '',
      year: yearOf(date),
      date,
      posterPath: r.poster_path ?? null,
      score: 25 * Math.log10(1 + (r.vote_count ?? 0)) + 10 * Math.log10(1 + (r.popularity ?? 0)),
      roles: role0 ? [role0] : [],
      episodes: r.episode_count || undefined,
    })
  }

  const cc = raw.combined_credits ?? {}
  for (const r of cc.cast ?? []) {
    if (r.character && SELF.test(r.character)) continue
    // a documentary with no part named is them being interviewed, not acting
    if (!r.character?.trim() && (r.genre_ids ?? []).includes(DOCUMENTARY)) continue
    add('acted', r, r.character ?? '')
  }
  for (const r of cc.crew ?? []) {
    if (r.job === 'Thanks') continue
    if (isDirecting(r)) add('directed', r, r.job === 'Creator' || r.department === 'Creator' ? 'creator' : 'director')
  }
  const directed = groups.get('directed')
  for (const r of cc.crew ?? []) {
    if (r.job === 'Thanks' || isDirecting(r) || !isWriting(r)) continue
    // what they wrote and also directed is already up there
    if (directed?.has(mediaKey(r.media_type === 'tv' ? 'tv' : 'movie', r.id))) continue
    add('wrote', r, r.job ?? 'writer')
  }
  const wrote = groups.get('wrote')
  const acted = groups.get('acted')
  for (const r of cc.crew ?? []) {
    if (r.job === 'Thanks' || isDirecting(r) || isWriting(r)) continue
    const k = mediaKey(r.media_type === 'tv' ? 'tv' : 'movie', r.id)
    if (directed?.has(k) || wrote?.has(k) || acted?.has(k)) continue
    add('crew', r, r.job ?? r.department ?? '')
  }

  const knownFor = (raw.known_for_department ?? '').toLowerCase()
  const order = groupOrder(knownFor)
  return {
    id: raw.id,
    name: raw.name ?? '',
    profilePath: raw.profile_path ?? null,
    knownFor,
    born: yearOf(raw.birthday),
    died: yearOf(raw.deathday),
    place: shortPlace(raw.place_of_birth),
    groups: order.filter((g) => groups.get(g)?.size).map((g) => ({ group: g, credits: [...groups.get(g)!.values()] })),
  }
}

/** The group they're known for comes first; the rest keep the usual order. */
export function groupOrder(knownFor: string): Group[] {
  const base: Group[] = ['directed', 'acted', 'wrote', 'crew']
  const lead: Group | null = knownFor === 'directing' ? 'directed' : knownFor === 'acting' ? 'acted' : knownFor === 'writing' ? 'wrote' : knownFor && knownFor !== 'creator' ? 'crew' : null
  return lead ? [lead, ...base.filter((g) => g !== lead)] : base
}

/** "Westminster, London, England, UK" → "westminster, london": the first two parts, lowercase. */
export function shortPlace(p: string | null | undefined): string | undefined {
  const parts = (p ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return parts.length ? parts.slice(0, 2).join(', ').toLowerCase() : undefined
}

/** "known for directing · 1970–2012 · westminster, london" (every part optional). */
export function headLine(p: Pick<PersonData, 'knownFor' | 'born' | 'died' | 'place'>): string {
  const life = p.born ? (p.died ? `${p.born}–${p.died}` : `born ${p.born}`) : p.died ? `died ${p.died}` : ''
  return [p.knownFor ? `known for ${p.knownFor}` : '', life, p.place ?? ''].filter(Boolean).join(' · ')
}

/* ---------------- sorting ---------------- */

/**
 * popular: the most widely seen first (ties: newer first). year: newest first, announced-but-undated at the top
 * (they're the newest of all), oldest last.
 */
export function sortCredits(list: Credit[], sort: PersonSort): Credit[] {
  const out = list.slice()
  if (sort === 'popular') out.sort((a, b) => b.score - a.score || (b.date ?? '9999').localeCompare(a.date ?? '9999'))
  else out.sort((a, b) => (b.date ?? '9999').localeCompare(a.date ?? '9999') || b.score - a.score)
  return out
}

/* ---------------- your diary ---------------- */

/** mediaKey → what you've logged. `entries` newest first (as useEntries gives them). */
export function diaryIndex(entries: readonly Entry[]): Map<string, Mine> {
  const out = new Map<string, Mine>()
  for (const e of entries) {
    if (e.deletedAt) continue
    const cur = out.get(e.mediaKey)
    if (!cur) out.set(e.mediaKey, { rating: e.rating ?? null, liked: !!e.liked, logs: 1 })
    else {
      cur.logs++
      if (cur.rating == null && e.rating != null) cur.rating = e.rating
      if (e.liked) cur.liked = true
    }
  }
  return out
}

export interface SeenSummary {
  seen: number
  total: number
  /** Your average for the ones you've rated, in stars snapped to halves (3.5); null when none are rated. */
  avg: number | null
  rated: number
}

/** Seen n of m distinct titles across the groups, and your average for them. */
export function seenSummary(credits: Iterable<Pick<Credit, 'key'>>, mine: Map<string, Mine>): SeenSummary {
  const keys = new Set<string>()
  for (const c of credits) keys.add(c.key)
  let seen = 0
  const ratings: number[] = []
  for (const k of keys) {
    const m = mine.get(k)
    if (!m) continue
    seen++
    if (m.rating != null) ratings.push(m.rating)
  }
  const avg = ratings.length ? snapRating(ratings.reduce((a, b) => a + b, 0) / ratings.length / 2) : null
  return { seen, total: keys.size, avg: avg || null, rated: ratings.length }
}

/** "seen 7 of 23" / "none seen yet, of 23" / "seen all 4". */
export function seenWords(s: Pick<SeenSummary, 'seen' | 'total'>): string {
  if (!s.total) return ''
  if (!s.seen) return `none seen yet, of ${s.total}`
  if (s.seen === s.total) return s.total === 1 ? 'seen it' : `seen all ${s.total}`
  return `seen ${s.seen} of ${s.total}`
}

/** The small line under a card: "1999 · neo" / "2010 · producer, writer" / "2011 · 62 eps · tyrion". */
export function cardSub(c: Credit, group: Group): string {
  const roles = c.roles.filter(Boolean)
  const role = group === 'directed' ? (roles.includes('creator') ? 'creator' : '') : roles.slice(0, 2).join(', ')
  const eps = c.type === 'tv' && c.episodes && role !== 'creator' ? `${c.episodes} ep${c.episodes === 1 ? '' : 's'}` : ''
  return [c.year ? String(c.year) : '', eps, role.toLowerCase()].filter(Boolean).join(' · ')
}
