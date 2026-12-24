/**
 * TMDB client. The app never talks to TMDB directly; it calls our proxy
 * (/api/tmdb/... and /api/img/...): the Worker in production, the Vite plugin
 * in dev (dev/tmdbProxy.ts). The proxy adds the secret key and gets round
 * ISP blocks on TMDB's domains.
 *
 * Every function returns NORMALISED types (camelCase, our own shapes), never
 * raw TMDB JSON. Films and shows come back as `Media` (the Dexie type), so
 * they can be cached as-is by db/media.ts.
 */
import { useCallback, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { mediaKey, type CastMember, type Episode, type Media, type MediaType, type Season } from '../db/db'

// Production: the Worker's URL (VITE_API_URL). Empty or unset → the dev proxy at /api.
const API: string = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')

export class TmdbError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'TmdbError'
    this.status = status
  }
}

/*
 * Rate limiting. The Worker allows a fixed number of uncached TMDB calls per
 * minute per client and answers 429 + Retry-After (up to 60s) past it. One
 * shared gate for the whole app: after a 429 every call waits until the window
 * reopens instead of hammering the Worker. Short waits (≤5s) are waited out
 * inside tmdb(); a longer pause makes tmdb() fail fast with a 429, and bulk
 * callers (the importer, ensureMedia) wait on `rateLimitWait()` and retry.
 */
let pausedUntil = 0
const MAX_PAUSE_S = 60
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Is the shared TMDB gate closed after a 429? */
export const isRateLimited = (now = Date.now()) => now < pausedUntil
/** Resolves when the shared gate reopens (at once when it is open). At least `minMs`. */
export async function rateLimitWait(minMs = 1000): Promise<void> {
  await sleep(Math.max(minMs, pausedUntil - Date.now()))
}
export const isRateLimitError = (err: unknown): err is TmdbError => err instanceof TmdbError && err.status === 429

/*
 * A stalled connection (captive wifi, a flaky train signal) would otherwise leave a request, and every screen
 * waiting on it, hanging for minutes. Each attempt gets this long, body included, then fails as a network error.
 */
export const TMDB_TIMEOUT_MS = 10_000

/** An abort signal that fires after `ms` or when `outer` does. `done()` drops the timer and the listener. */
function deadline(ms: number, outer?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const ctl = new AbortController()
  const abort = () => ctl.abort()
  const timer = setTimeout(abort, ms)
  if (outer?.aborted) abort()
  else outer?.addEventListener('abort', abort, { once: true })
  return {
    signal: ctl.signal,
    done: () => {
      clearTimeout(timer)
      outer?.removeEventListener('abort', abort)
    },
  }
}

/** `signal`: the caller's own cancel (TanStack passes one to a queryFn); a timeout applies either way. */
export async function tmdb<T>(path: string, params: Record<string, string | number | boolean | undefined> = {}, { signal }: { signal?: AbortSignal } = {}): Promise<T> {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') qs.set(k, String(v))
  const q = qs.toString()
  for (let attempt = 0; ; attempt++) {
    const wait = pausedUntil - Date.now()
    if (wait > 5000) throw new TmdbError(429, 'Rate limited; try again shortly')
    if (wait > 0) await sleep(wait)
    const dl = deadline(TMDB_TIMEOUT_MS, signal)
    try {
      let res: Response
      try {
        res = await fetch(`${API}/tmdb${path}${q ? `?${q}` : ''}`, { signal: dl.signal })
      } catch {
        throw new TmdbError(0, dl.signal.aborted ? 'Request timed out' : 'Network unavailable')
      }
      // Rate-limited (the Worker or TMDB): close the gate for as long as asked, then try again (three goes).
      if (res.status === 429 && attempt < 2) {
        const after = Math.min(MAX_PAUSE_S, Math.max(1, Number(res.headers.get('Retry-After')) || 1))
        pausedUntil = Math.max(pausedUntil, Date.now() + after * 1000)
        continue
      }
      if (!res.ok) throw new TmdbError(res.status, `TMDB ${res.status}: ${await res.text().catch(() => '')}`)
      try {
        return (await res.json()) as T
      } catch (err) {
        if (dl.signal.aborted) throw new TmdbError(0, 'Request timed out')
        throw err
      }
    } finally {
      dl.done()
    }
  }
}

/* ---------- Images ---------------------------------------------------------- */

export type PosterSize = 'w92' | 'w154' | 'w185' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original'
export type BackdropSize = 'w300' | 'w780' | 'w1280' | 'original'
export type LogoSize = 'w45' | 'w92' | 'w154' | 'w185' | 'original'

/*
 * Images go through our proxy too (/api/img/<size>/<file> in dev, <VITE_API_URL>/img/… in
 * production), because several Indian ISPs block TMDB's domains, image CDN included. The proxy
 * sends Access-Control-Allow-Origin: *, so canvas drawing (the share card) keeps working.
 * VITE_IMG_DIRECT=1 loads straight from image.tmdb.org instead.
 */
const IMG = import.meta.env.VITE_IMG_DIRECT === '1' ? 'https://image.tmdb.org/t/p/' : `${API}/img/`
/** Any TMDB image path at a given size. */
export const imageUrl = (path: string | null | undefined, size: string) => (path ? `${IMG}${size}${path}` : null)
/** Poster URL at a given width. */
export const posterUrl = (path: string | null | undefined, size: PosterSize = 'w342') => imageUrl(path, size)
export const backdropUrl = (path: string | null | undefined, size: BackdropSize = 'w780') => imageUrl(path, size)
export const logoUrl = (path: string | null | undefined, size: LogoSize = 'w92') => imageUrl(path, size)

/**
 * TMDB images load as CORS requests (crossOrigin="anonymous"; the CDN sends
 * Access-Control-Allow-Origin). An opaque no-CORS response is padded to
 * several MB in the origin's storage quota when the service worker caches it,
 * so a browsed shelf would otherwise count for gigabytes and push the journal
 * (IndexedDB) toward eviction.
 *
 * A CORS load fails when the browser's HTTP cache holds a copy of that URL
 * stored by an earlier plain (no-CORS) load: the CDN sent it without
 * Access-Control-Allow-Origin. Falling back to a plain load would only store
 * another such copy, so the error would come back on every visit. Instead
 * retry() re-fetches the SAME URL in CORS mode with cache: 'reload', which
 * replaces the cached copy with one that carries the header, and then bumps
 * `attempt` (use it as the <img> key) to load it again, still as CORS. The
 * error is healed for good after one failure. A second failure, or a failed
 * re-fetch (offline), calls giveUp (show the placeholder).
 */
const healing = new Map<string, Promise<boolean>>()
function healImage(src: string): Promise<boolean> {
  let p = healing.get(src)
  if (!p) {
    p = fetch(src, { mode: 'cors', cache: 'reload', credentials: 'omit' }).then(
      (res) => res.ok,
      () => false,
    )
    healing.set(src, p)
    // Forget failures so a later visit (back online) may try again.
    void p.then((ok) => {
      if (!ok) healing.delete(src)
    })
  }
  return p
}

export function useImageCors(): { crossOrigin: 'anonymous'; attempt: number; retry: (src: string, giveUp: () => void) => void } {
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(
    (src: string, giveUp: () => void) => {
      if (attempt > 0) return giveUp()
      void healImage(src).then((ok) => (ok ? setAttempt(1) : giveUp()))
    },
    [attempt],
  )
  return { crossOrigin: 'anonymous', attempt, retry }
}

const TALL = [185, 342, 500, 780, 1280]
const WIDE = [300, 780, 1280]

/**
 * The same image at the smallest size that is still sharp in a box of `w` × `h` CSS px (object-fit: cover) on this
 * screen. A URL asked for at w300 or w1280 is a 16:9 still; anything else is a 2:3 poster or portrait. Up to 7%
 * short counts as sharp. A box that isn't laid out yet (0 px) keeps the size it was given.
 */
export function fitImageUrl(url: string, w: number, h: number, dpr = 1): string {
  const m = /\/w(\d+)\/(?=[^/]+$)/.exec(url)
  if (!m || !(w > 0)) return url
  const wide = m[1] === '300' || m[1] === '1280'
  const need = Math.max(w, h * (wide ? 16 / 9 : 2 / 3)) * Math.min(3, Math.max(1, dpr)) * 0.93
  const sizes = wide ? WIDE : TALL
  const size = sizes.find((s) => s >= need) ?? sizes[sizes.length - 1]
  return url.replace(m[0], `/w${size}/`)
}

/* ---------- Normalised types ------------------------------------------------- */

/** A film or show in a list (search, trending, recommendations, discover). */
export interface MediaSummary {
  key: string // "movie:603"
  type: MediaType
  tmdbId: number
  title: string
  originalTitle: string
  originalLanguage?: string
  year?: number
  releaseDate?: string | null
  posterPath: string | null
  backdropPath?: string | null
  overview?: string
  voteAverage?: number | null
  genreIds?: number[]
}
/** Kept for existing imports. */
export type SearchResult = MediaSummary

export interface SeasonDetails {
  showId: number
  number: number
  name: string
  overview: string
  airDate: string | null
  posterPath: string | null
  episodes: Episode[]
}

export interface WatchProvider {
  id: number
  name: string
  logoPath: string | null
  priority: number
}

export interface WatchProviders {
  region: string
  /** TMDB's JustWatch page for this title in this region (attribution link). */
  link: string | null
  flatrate: WatchProvider[]
  rent: WatchProvider[]
  buy: WatchProvider[]
  free: WatchProvider[]
  ads: WatchProvider[]
}

export interface Page<T> {
  results: T[]
  page: number
  totalPages: number
  totalResults: number
}

/* ---------- Raw TMDB shapes (internal) --------------------------------------- */

interface RawListItem {
  id: number
  media_type?: 'movie' | 'tv' | 'person'
  title?: string
  name?: string
  original_title?: string
  original_name?: string
  original_language?: string
  release_date?: string
  first_air_date?: string
  poster_path: string | null
  backdrop_path?: string | null
  overview?: string
  vote_average?: number
  genre_ids?: number[]
}
interface RawPage {
  page: number
  results: RawListItem[]
  total_pages: number
  total_results: number
}
interface RawCredits {
  cast?: { name: string; character?: string; order?: number }[]
  crew?: { name: string; job?: string }[]
}
interface RawNamed {
  name: string
}
interface RawCountry {
  iso_3166_1: string
  name: string
}
interface RawLanguage {
  iso_639_1: string
  english_name?: string
  name?: string
}
interface RawMovie {
  id: number
  title: string
  original_title?: string
  original_language?: string
  release_date?: string
  poster_path: string | null
  backdrop_path: string | null
  runtime?: number | null
  genres?: RawNamed[]
  overview?: string
  tagline?: string
  production_countries?: RawCountry[]
  spoken_languages?: RawLanguage[]
  vote_average?: number
  status?: string
  credits?: RawCredits
}
interface RawShow {
  id: number
  name: string
  original_name?: string
  original_language?: string
  first_air_date?: string
  poster_path: string | null
  backdrop_path: string | null
  episode_run_time?: number[]
  created_by?: RawNamed[]
  genres?: RawNamed[]
  overview?: string
  tagline?: string
  origin_country?: string[]
  production_countries?: RawCountry[]
  spoken_languages?: RawLanguage[]
  number_of_seasons?: number
  number_of_episodes?: number
  seasons?: { season_number: number; name: string; episode_count: number; air_date: string | null; poster_path: string | null }[]
  status?: string
  vote_average?: number
  credits?: RawCredits
  last_episode_to_air?: { runtime?: number | null } | null
}
interface RawSeason {
  season_number: number
  name: string
  overview?: string
  air_date: string | null
  poster_path: string | null
  episodes?: { episode_number: number; name: string; air_date: string | null; runtime: number | null }[]
}
interface RawProviderEntry {
  provider_id: number
  provider_name: string
  logo_path: string | null
  display_priority: number
}
interface RawProviders {
  results: Record<string, { link?: string; flatrate?: RawProviderEntry[]; rent?: RawProviderEntry[]; buy?: RawProviderEntry[]; free?: RawProviderEntry[]; ads?: RawProviderEntry[] }>
}

/* ---------- Normalisers ------------------------------------------------------ */

const yearFrom = (d?: string | null) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : undefined)

let regionNames: Intl.DisplayNames | null = null
function countryName(iso: string): string {
  try {
    regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' })
    return regionNames.of(iso) ?? iso
  } catch {
    return iso
  }
}

function summary(r: RawListItem, fallbackType?: MediaType): MediaSummary | null {
  const type = (r.media_type === 'movie' || r.media_type === 'tv' ? r.media_type : fallbackType) as MediaType | undefined
  if (!type) return null
  const date = r.release_date || r.first_air_date || null
  const title = r.title ?? r.name ?? ''
  return {
    key: mediaKey(type, r.id),
    type,
    tmdbId: r.id,
    title,
    originalTitle: r.original_title ?? r.original_name ?? title,
    originalLanguage: r.original_language,
    year: yearFrom(date),
    releaseDate: date,
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    overview: r.overview,
    voteAverage: r.vote_average ?? null,
    genreIds: r.genre_ids,
  }
}

function page(raw: RawPage, fallbackType?: MediaType): Page<MediaSummary> {
  return {
    results: raw.results.map((r) => summary(r, fallbackType)).filter((x): x is MediaSummary => !!x),
    page: raw.page,
    totalPages: raw.total_pages,
    totalResults: raw.total_results,
  }
}

const topCast = (c?: RawCredits): CastMember[] =>
  (c?.cast ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .slice(0, 8)
    .map((p) => ({ name: p.name, character: p.character ?? '' }))

const languages = (l?: RawLanguage[]) => (l ?? []).map((x) => x.english_name || x.name || x.iso_639_1).filter(Boolean)

/** Raw movie → Media (exported for tests and the import matcher). */
export function normaliseMovie(m: RawMovie): Media {
  return {
    key: mediaKey('movie', m.id),
    type: 'movie',
    tmdbId: m.id,
    title: m.title,
    originalTitle: m.original_title ?? m.title,
    originalLanguage: m.original_language,
    year: yearFrom(m.release_date),
    releaseDate: m.release_date || null,
    posterPath: m.poster_path,
    backdropPath: m.backdrop_path,
    runtime: m.runtime ?? null,
    directors: (m.credits?.crew ?? []).filter((c) => c.job === 'Director').map((c) => c.name),
    genres: (m.genres ?? []).map((g) => g.name),
    overview: m.overview ?? '',
    tagline: m.tagline ?? '',
    cast: topCast(m.credits),
    countries: (m.production_countries ?? []).map((c) => c.name || countryName(c.iso_3166_1)),
    languages: languages(m.spoken_languages),
    voteAverage: m.vote_average ?? null,
    status: m.status,
    detailed: true,
    fetchedAt: Date.now(),
  }
}

export function normaliseShow(s: RawShow): Media {
  const seasons: Season[] = (s.seasons ?? [])
    .filter((x) => x.season_number > 0)
    .map((x) => ({ number: x.season_number, name: x.name, episodeCount: x.episode_count, airDate: x.air_date, posterPath: x.poster_path }))
  const runtime = s.episode_run_time?.length ? s.episode_run_time[0] : (s.last_episode_to_air?.runtime ?? null)
  return {
    key: mediaKey('tv', s.id),
    type: 'tv',
    tmdbId: s.id,
    title: s.name,
    originalTitle: s.original_name ?? s.name,
    originalLanguage: s.original_language,
    year: yearFrom(s.first_air_date),
    releaseDate: s.first_air_date || null,
    posterPath: s.poster_path,
    backdropPath: s.backdrop_path,
    runtime,
    directors: (s.created_by ?? []).map((c) => c.name),
    genres: (s.genres ?? []).map((g) => g.name),
    overview: s.overview ?? '',
    tagline: s.tagline ?? '',
    cast: topCast(s.credits),
    countries: s.origin_country?.length ? s.origin_country.map(countryName) : (s.production_countries ?? []).map((c) => c.name),
    languages: languages(s.spoken_languages),
    voteAverage: s.vote_average ?? null,
    status: s.status,
    numberOfSeasons: s.number_of_seasons ?? seasons.length,
    numberOfEpisodes: s.number_of_episodes,
    seasons,
    detailed: true,
    fetchedAt: Date.now(),
  }
}

/** A list item as a minimal cacheable Media stub (detailed: false). */
export function summaryToMedia(s: MediaSummary): Media {
  return {
    key: s.key,
    type: s.type,
    tmdbId: s.tmdbId,
    title: s.title,
    originalTitle: s.originalTitle,
    originalLanguage: s.originalLanguage,
    year: s.year,
    releaseDate: s.releaseDate ?? null,
    posterPath: s.posterPath,
    backdropPath: s.backdropPath ?? null,
    overview: s.overview,
    voteAverage: s.voteAverage ?? null,
    detailed: false,
    fetchedAt: Date.now(),
  }
}

const providers = (list?: RawProviderEntry[]): WatchProvider[] =>
  (list ?? [])
    .slice()
    .sort((a, b) => a.display_priority - b.display_priority)
    .map((p) => ({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path, priority: p.display_priority }))

/* ---------- API ---------------------------------------------------------------- */

export async function getMovie(id: number): Promise<Media> {
  return normaliseMovie(await tmdb<RawMovie>(`/movie/${id}`, { append_to_response: 'credits' }))
}

export async function getShow(id: number): Promise<Media> {
  return normaliseShow(await tmdb<RawShow>(`/tv/${id}`, { append_to_response: 'credits' }))
}

/** Full details for any media type. */
export const getDetails = (type: MediaType, id: number) => (type === 'movie' ? getMovie(id) : getShow(id))

export async function getSeason(showId: number, n: number): Promise<SeasonDetails> {
  const s = await tmdb<RawSeason>(`/tv/${showId}/season/${n}`)
  return {
    showId,
    number: s.season_number,
    name: s.name,
    overview: s.overview ?? '',
    airDate: s.air_date,
    posterPath: s.poster_path,
    episodes: (s.episodes ?? []).map((e) => ({ number: e.episode_number, name: e.name, airDate: e.air_date, runtime: e.runtime })),
  }
}

export async function getTrending(type: 'movie' | 'tv' | 'all' = 'all', window: 'day' | 'week' = 'week'): Promise<MediaSummary[]> {
  const raw = await tmdb<RawPage>(`/trending/${type}/${window}`)
  return page(raw, type === 'all' ? undefined : type).results
}

export async function getRecommendations(type: MediaType, id: number, signal?: AbortSignal): Promise<MediaSummary[]> {
  return page(await tmdb<RawPage>(`/${type}/${id}/recommendations`, {}, { signal }), type).results
}

/** TMDB discover. `params` are passed through (e.g. { with_genres: 18, sort_by: 'popularity.desc' }). */
export async function discover(type: MediaType, params: Record<string, string | number | boolean> = {}, signal?: AbortSignal): Promise<Page<MediaSummary>> {
  return page(await tmdb<RawPage>(`/discover/${type}`, params, { signal }), type)
}

export async function getWatchProviders(type: MediaType, id: number, region: string): Promise<WatchProviders> {
  const raw = await tmdb<RawProviders>(`/${type}/${id}/watch/providers`)
  const r = raw.results?.[region.toUpperCase()]
  return {
    region: region.toUpperCase(),
    link: r?.link ?? null,
    flatrate: providers(r?.flatrate),
    rent: providers(r?.rent),
    buy: providers(r?.buy),
    free: providers(r?.free),
    ads: providers(r?.ads),
  }
}

/** Films and shows (people are dropped). */
export async function searchMedia(query: string): Promise<MediaSummary[]> {
  const data = await tmdb<RawPage>('/search/multi', { query, include_adult: 'false' })
  return page(data).results
}

/** Films only, optionally by release year (the Letterboxd import matcher). */
export async function searchMovies(query: string, year?: number): Promise<MediaSummary[]> {
  return page(await tmdb<RawPage>('/search/movie', { query, include_adult: 'false', year }), 'movie').results
}

export async function searchShows(query: string, year?: number): Promise<MediaSummary[]> {
  return page(await tmdb<RawPage>('/search/tv', { query, include_adult: 'false', first_air_date_year: year }), 'tv').results
}

/* ---------- React hooks (TanStack Query; cached in memory for an hour) ---------- */

/** const { data, isLoading } = useSearch(text). Waits until 2+ characters. */
export function useSearch(query: string) {
  const q = query.trim()
  return useQuery({
    queryKey: ['search', q],
    queryFn: () => searchMedia(q),
    enabled: q.length >= 2,
    placeholderData: (prev) => prev, // keep old results on screen while typing
  })
}

export function useSeason(showId: number | undefined, n: number | undefined) {
  return useQuery({
    queryKey: ['season', showId, n],
    queryFn: () => getSeason(showId!, n!),
    enabled: showId != null && n != null,
  })
}

export function useTrending(type: 'movie' | 'tv' | 'all' = 'all', window: 'day' | 'week' = 'week', enabled = true) {
  return useQuery({ queryKey: ['trending', type, window], queryFn: () => getTrending(type, window), enabled })
}

/** Key and fetch for a title's recommendations, shared by every screen that asks (one cache entry each). */
export const recommendationsQuery = (type: MediaType | undefined, id: number | undefined) => ({
  queryKey: ['recommendations', type, id] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => getRecommendations(type!, id!, signal),
})

export function useRecommendations(type: MediaType | undefined, id: number | undefined) {
  return useQuery({ ...recommendationsQuery(type, id), enabled: !!type && id != null })
}

export function useWatchProviders(type: MediaType | undefined, id: number | undefined, region: string) {
  return useQuery({
    queryKey: ['providers', type, id, region],
    queryFn: () => getWatchProviders(type!, id!, region),
    enabled: !!type && id != null,
  })
}

/** Key and fetch for a discover list (see recommendationsQuery). */
export const discoverQuery = (type: MediaType, params: Record<string, string | number | boolean>) => ({
  queryKey: ['discover', type, params] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => discover(type, params, signal),
})

export function useDiscover(type: MediaType, params: Record<string, string | number | boolean>, enabled = true) {
  return useQuery({ ...discoverQuery(type, params), enabled })
}
