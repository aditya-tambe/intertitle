/**
 * Search's own TMDB calls. They go through lib/tmdb's `tmdb()` (the proxy, the shared 429 gate), but keep the
 * fields ranking needs that the shared MediaSummary drops: popularity and vote count, plus people from the
 * multi search. Everything comes back as `Hit` / `PersonHit`.
 */
import { tmdb, summaryToMedia, type MediaSummary } from '../../lib/tmdb'
import { mediaKey, type Media, type MediaType } from '../../db/db'
import { genreIdsFromNames, type Genre } from './rank'

/** A film or show in search results. */
export interface Hit {
  key: string
  type: MediaType
  tmdbId: number
  title: string
  originalTitle: string
  year?: number
  releaseDate?: string | null
  posterPath: string | null
  backdropPath: string | null
  overview?: string
  popularity: number
  voteCount: number
  voteAverage: number
  genreIds: number[]
  originalLanguage?: string
}

export interface PersonHit {
  /** TMDB person id; null for a name known only from your diary. */
  id: number | null
  name: string
  profilePath: string | null
  popularity: number
}

interface RawItem {
  id: number
  media_type?: string
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  original_language?: string
  release_date?: string
  first_air_date?: string
  poster_path?: string | null
  backdrop_path?: string | null
  profile_path?: string | null
  overview?: string
  popularity?: number
  vote_count?: number
  vote_average?: number
  genre_ids?: number[]
  character?: string
  job?: string
}
interface RawPage {
  results?: RawItem[]
}

const yearOf = (d?: string | null) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : undefined)

export function toHit(r: RawItem, fallbackType?: MediaType): Hit | null {
  const type = r.media_type === 'movie' || r.media_type === 'tv' ? r.media_type : r.media_type ? undefined : fallbackType
  if (!type) return null
  const title = r.title ?? r.name ?? ''
  const date = r.release_date || r.first_air_date || null
  return {
    key: mediaKey(type, r.id),
    type,
    tmdbId: r.id,
    title,
    originalTitle: r.original_title ?? r.original_name ?? title,
    originalLanguage: r.original_language,
    year: yearOf(date),
    releaseDate: date,
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    overview: r.overview,
    popularity: r.popularity ?? 0,
    voteCount: r.vote_count ?? 0,
    voteAverage: r.vote_average ?? 0,
    genreIds: r.genre_ids ?? [],
  }
}

const hitsOf = (raw: RawPage, type?: MediaType) => (raw.results ?? []).map((r) => toHit(r, type)).filter((x): x is Hit => !!x)

/** A cached Media as a hit (your diary / list, or offline). */
export function mediaToHit(m: Media): Hit {
  return {
    key: m.key,
    type: m.type,
    tmdbId: m.tmdbId,
    title: m.title,
    originalTitle: m.originalTitle ?? m.title,
    originalLanguage: m.originalLanguage,
    year: m.year,
    releaseDate: m.releaseDate ?? null,
    posterPath: m.posterPath ?? null,
    backdropPath: m.backdropPath ?? null,
    overview: m.overview,
    popularity: 0,
    voteCount: 0,
    voteAverage: m.voteAverage ?? 0,
    genreIds: genreIdsFromNames(m.genres ?? []),
  }
}

/** For caching a hit as a Media stub (db/media cacheSummary) before the film page or the log sheet opens. */
export function hitToSummary(h: Hit): MediaSummary {
  return {
    key: h.key,
    type: h.type,
    tmdbId: h.tmdbId,
    title: h.title,
    originalTitle: h.originalTitle,
    originalLanguage: h.originalLanguage,
    year: h.year,
    releaseDate: h.releaseDate ?? null,
    posterPath: h.posterPath,
    backdropPath: h.backdropPath,
    overview: h.overview,
    voteAverage: h.voteAverage || null,
    genreIds: h.genreIds,
  }
}
export const hitToMedia = (h: Hit): Media => summaryToMedia(hitToSummary(h))

/** Films, shows and people for one query (one request). */
export async function multiSearch(query: string): Promise<{ hits: Hit[]; people: PersonHit[] }> {
  const raw = await tmdb<RawPage>('/search/multi', { query, include_adult: 'false' })
  const people = (raw.results ?? [])
    .filter((r) => r.media_type === 'person')
    .map((r) => ({ id: r.id, name: r.name ?? '', profilePath: r.profile_path ?? null, popularity: r.popularity ?? 0 }))
    .filter((p) => p.name)
  return { hits: hitsOf(raw), people }
}

/** Films or shows only, optionally pinned to a year ("dune 2021"). */
export async function typedSearch(type: MediaType, query: string, year?: number, page = 1): Promise<Hit[]> {
  const params: Record<string, string | number | undefined> = { query, include_adult: 'false', page }
  if (year) params[type === 'movie' ? 'primary_release_year' : 'first_air_date_year'] = year
  return hitsOf(await tmdb<RawPage>(`/search/${type}`, params), type)
}

/** A person by name (for people known only from your diary). */
export async function findPerson(name: string): Promise<PersonHit | null> {
  const raw = await tmdb<RawPage>('/search/person', { query: name, include_adult: 'false' })
  const want = name.toLowerCase()
  const list = raw.results ?? []
  const r = list.find((x) => (x.name ?? '').toLowerCase() === want) ?? null
  return r ? { id: r.id, name: r.name ?? name, profilePath: r.profile_path ?? null, popularity: r.popularity ?? 0 } : null
}

// talk shows, news, reality: a director's guest spots aren't their films
const NOT_THEIR_WORK = new Set([10763, 10764, 10767])

/** Everything a person made or appeared in: directing first, then the most widely seen. */
export async function personCredits(id: number): Promise<Hit[]> {
  const raw = await tmdb<{ cast?: RawItem[]; crew?: RawItem[] }>(`/person/${id}/combined_credits`)
  const score = new Map<string, number>()
  const hits = new Map<string, Hit>()
  const add = (r: RawItem, bonus: number) => {
    if (r.media_type !== 'movie' && r.media_type !== 'tv') return
    if (!r.poster_path) return
    if ((r.genre_ids ?? []).some((g) => NOT_THEIR_WORK.has(g))) return
    if (r.character && /\b(self|himself|herself|themselves)\b/i.test(r.character)) return
    const h = toHit(r)
    if (!h) return
    const s = bonus + 25 * Math.log10(1 + h.voteCount) + 10 * Math.log10(1 + h.popularity)
    if ((score.get(h.key) ?? -Infinity) < s) score.set(h.key, s)
    hits.set(h.key, h)
  }
  for (const r of raw.crew ?? []) add(r, r.job === 'Director' || r.job === 'Creator' ? 40 : r.job === 'Screenplay' || r.job === 'Writer' ? 10 : 0)
  for (const r of raw.cast ?? []) add(r, 20)
  return [...hits.values()].sort((a, b) => (score.get(b.key) ?? 0) - (score.get(a.key) ?? 0))
}

/** Well-liked titles by genre and/or decade (filters with no query). */
export async function discoverHits(type: MediaType, f: { genre?: Genre | null; decade?: number | null }, page = 1): Promise<Hit[]> {
  const params: Record<string, string | number> = { sort_by: 'popularity.desc', 'vote_count.gte': type === 'tv' ? 150 : 300, include_adult: 'false', page }
  if (f.genre) params.with_genres = (type === 'tv' ? f.genre.tv : f.genre.movie).join('|')
  if (f.decade) {
    const a = `${f.decade}-01-01`
    const b = `${f.decade + 9}-12-31`
    if (type === 'movie') {
      params['primary_release_date.gte'] = a
      params['primary_release_date.lte'] = b
    } else {
      params['first_air_date.gte'] = a
      params['first_air_date.lte'] = b
    }
  }
  return hitsOf(await tmdb<RawPage>(`/discover/${type}`, params), type).filter((h) => h.posterPath)
}

