/** Route paths in one place, so links never drift from the router (main.tsx). */
import { parseMediaKey, type MediaType } from '../db/db'

export const paths = {
  today: '/',
  shelf: '/shelf',
  diary: '/diary',
  stats: '/stats',
  search: '/search',
  watchlist: '/watchlist',
  film: (tmdbId: number | string) => `/film/${tmdbId}`,
  show: (tmdbId: number | string) => `/show/${tmdbId}`,
  entry: (id: string) => `/entry/${id}`,
  year: (year: number | string) => `/year/${year}`,
  settings: '/settings',
  appearance: '/settings/appearance',
  account: '/settings/account',
  data: '/settings/data',
  about: '/settings/about',
  welcome: '/welcome',
} as const

/** Detail page for a type + id. */
export const detailPath = (type: MediaType, tmdbId: number) => (type === 'movie' ? paths.film(tmdbId) : paths.show(tmdbId))

/** Detail page for a media key ("movie:603" → "/film/603"); "/" for a malformed key. */
export function detailPathForKey(key: string): string {
  const p = parseMediaKey(key)
  return p ? detailPath(p.type, p.tmdbId) : '/'
}

/** Route `handle` flags read by Layout (see main.tsx). */
export interface RouteHandle {
  /** Pushed screen: no phone tab bar; Header shows a back arrow. */
  pushed?: boolean
  /** No chrome at all (onboarding). */
  bare?: boolean
}
