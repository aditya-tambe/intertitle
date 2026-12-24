/**
 * Route paths in one place, so links never drift from the router (main.tsx + components/Layout.tsx).
 * Overlays (search, the log sheet) have URLs too, built by look/overlay.ts overlayPath(); the helpers below are the
 * common cases. Open them with useOverlay() so the screen underneath stays put.
 */
import { parseMediaKey, type MediaType } from '../db/db'

export const paths = {
  today: '/',
  shelf: '/shelf',
  diary: '/diary',
  stats: '/stats',
  /** Overlay: search (?q=…). */
  search: '/search',
  /** Overlay: the log sheet, picking a title. */
  log: '/log',
  /** v1 path; now the shelf's want list (/watchlist redirects here). */
  watchlist: '/shelf?want',
  film: (tmdbId: number | string) => `/film/${tmdbId}`,
  show: (tmdbId: number | string) => `/show/${tmdbId}`,
  /** A person's page: what they made, and what of it you've seen (TMDB person id). */
  person: (tmdbId: number | string) => `/person/${tmdbId}`,
  /** Overlay: the log sheet editing an entry. */
  entry: (id: string) => `/entry/${encodeURIComponent(id)}`,
  year: (year: number | string) => `/year/${year}`,
  settings: '/settings',
  /** v1 section; appearance now lives on /settings itself (/settings/appearance redirects). */
  appearance: '/settings',
  account: '/settings/account',
  data: '/settings/data',
  about: '/settings/about',
  welcome: '/welcome',
} as const

/** Overlay: search with a query. */
export const searchFor = (q: string) => (q ? `/search?q=${encodeURIComponent(q)}` : '/search')

/** Overlay: the log sheet on a title's rating step ("movie:603" → /log/movie/603). */
export function logFor(key: string, ep?: { season?: number; episode?: number }): string {
  const p = parseMediaKey(key)
  if (!p) return '/log'
  const qs = new URLSearchParams()
  if (ep?.season != null) qs.set('season', String(ep.season))
  if (ep?.episode != null) qs.set('episode', String(ep.episode))
  const s = qs.toString()
  return `/log/${p.type}/${p.tmdbId}${s ? `?${s}` : ''}`
}

/** Detail page for a type + id. */
export const detailPath = (type: MediaType, tmdbId: number) => (type === 'movie' ? paths.film(tmdbId) : paths.show(tmdbId))

/** Detail page for a media key ("movie:603" → "/film/603"); "/" for a malformed key. */
export function detailPathForKey(key: string): string {
  const p = parseMediaKey(key)
  return p ? detailPath(p.type, p.tmdbId) : '/'
}

/** Route `handle` flags (main.tsx). */
export interface RouteHandle {
  /** @deprecated v1: pushed screen. v2 chrome shows the tab bar everywhere. */
  pushed?: boolean
  /** No chrome at all (onboarding). */
  bare?: boolean
}
