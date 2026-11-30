/**
 * Discovery hooks (F6): live data for Today and the Watchlist, read from Dexie
 * via the repos' live queries, with background TMDB fills for what the
 * screens need (runtimes for Tonight, seasons for Continue watching).
 */
import { useEffect, useMemo } from 'react'
import { parseMediaKey, type Media, type MediaType, type WatchlistItem } from '../../db/db'
import { useEntries } from '../../db/entries'
import { ensureMedia, getSeasonEpisodes, useMediaMap } from '../../db/media'
import { setMeta, useMeta } from '../../db/meta'
import { useWatchlist } from '../../db/watchlist'
import { useOnline } from '../../lib/useOnline'
import { WATCHLIST_SORTS, WATCHLIST_TYPES, WATCHLIST_VIEWS, type WatchlistSort, type WatchlistType, type WatchlistView } from './logic'

/** Keys we already asked TMDB to fill this session (no retry loops offline or on errors). */
const asked = new Set<string>()

/**
 * Live media for `keys`, and (online) a one-time background fetch of full
 * details for any of `detailKeys` (default: all keys) that is missing or only
 * a search stub. Other missing keys are fetched too (a stub is enough there).
 */
export function useDetailedMedia(keys: string[], detailKeys: string[] = keys): Map<string, Media> | undefined {
  const map = useMediaMap(keys)
  const online = useOnline()
  const sig = useMemo(() => [...new Set(detailKeys)].join('|'), [detailKeys])
  useEffect(() => {
    if (!map || !online) return
    const detail = new Set(sig ? sig.split('|') : [])
    const need = keys.filter((k) => !asked.has(k) && (detail.has(k) ? !map.get(k)?.detailed : !map.has(k)))
    if (!need.length) return
    need.forEach((k) => asked.add(k))
    void ensureMedia(need)
  }, [map, keys, sig, online])
  return map
}

/** Loads the episode list of (show, season) pairs in the background, once each. */
export function useSeasonEpisodes(pairs: { key: string; season: number }[], media: Map<string, Media> | undefined): void {
  const online = useOnline()
  const sig = pairs.map((p) => `${p.key}#${p.season}`).join('|')
  useEffect(() => {
    if (!online || !media || !sig) return
    for (const id of sig.split('|')) {
      const [key, n] = id.split('#')
      const season = Number(n)
      const s = media.get(key)?.seasons?.find((x) => x.number === season)
      if (!s || (s.episodes && s.episodes.length >= s.episodeCount) || asked.has(`season:${id}`)) continue
      asked.add(`season:${id}`)
      void getSeasonEpisodes(key, season).catch(() => undefined)
    }
  }, [sig, online, media])
}

/** A watchlist item with its media (undefined until cached) and its type from the key. */
export interface WatchlistEntry {
  item: WatchlistItem
  key: string
  type: MediaType
  tmdbId: number
  media?: Media
}

export interface WatchlistData {
  /** undefined while loading. */
  rows: WatchlistEntry[] | undefined
  media: Map<string, Media> | undefined
}

export function useWatchlistData(): WatchlistData {
  const list = useWatchlist()
  const keys = useMemo(() => (list ?? []).map((w) => w.mediaKey), [list])
  const media = useDetailedMedia(keys)
  const rows = useMemo(() => {
    if (!list) return undefined
    const out: WatchlistEntry[] = []
    for (const item of list) {
      const p = parseMediaKey(item.mediaKey)
      if (!p) continue
      out.push({ item, key: item.mediaKey, type: p.type, tmdbId: p.tmdbId, media: media?.get(item.mediaKey) })
    }
    return out
  }, [list, media])
  return { rows, media }
}

/** Media keys you have logged (alive entries), for the watched punch. */
export function useLoggedKeys(): Set<string> | undefined {
  const entries = useEntries()
  return useMemo(() => (entries ? new Set(entries.map((e) => e.mediaKey)) : undefined), [entries])
}

/* ---------- Watchlist screen preferences (meta, local only) ---------------------- */

export const WatchlistMetaKeys = { view: 'watchlist.view', sort: 'watchlist.sort', type: 'watchlist.type' } as const

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

export interface WatchlistPrefs {
  view: WatchlistView
  sort: WatchlistSort
  type: WatchlistType
  ready: boolean
  setView(v: WatchlistView): void
  setSort(s: WatchlistSort): void
  setType(t: WatchlistType): void
}

/** The default view follows Settings → display (list stays list; grid and shelf show the grid). */
export function useWatchlistPrefs(display: string): WatchlistPrefs {
  const view = useMeta<string>(WatchlistMetaKeys.view, '')
  const sort = useMeta<string>(WatchlistMetaKeys.sort, '')
  const type = useMeta<string>(WatchlistMetaKeys.type, '')
  return {
    view: pick(view, WATCHLIST_VIEWS, display === 'list' ? 'list' : 'grid'),
    sort: pick(sort, WATCHLIST_SORTS, 'added'),
    type: pick(type, WATCHLIST_TYPES, 'all'),
    ready: view !== undefined && sort !== undefined && type !== undefined,
    setView: (v) => void setMeta(WatchlistMetaKeys.view, v),
    setSort: (s) => void setMeta(WatchlistMetaKeys.sort, s),
    setType: (t) => void setMeta(WatchlistMetaKeys.type, t),
  }
}
