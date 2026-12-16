/**
 * Media cache: films and shows from TMDB, stored in Dexie so every screen
 * works offline once a title has been seen. Not synced (it's re-fetchable).
 *
 * getMedia(key): Dexie first; fetches full TMDB details on a miss, when only a
 * search stub is cached, or when the cached copy is older than 14 days.
 */
import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, parseMediaKey, type Episode, type Media } from './db'
import { getDetails, getSeason, isRateLimitError, rateLimitWait, summaryToMedia, type MediaSummary } from '../lib/tmdb'

export const MEDIA_TTL = 14 * 24 * 60 * 60 * 1000

const inflight = new Map<string, Promise<Media>>()

const isFresh = (m: Media | undefined, now = Date.now()): m is Media => !!m && !!m.detailed && now - m.fetchedAt < MEDIA_TTL

/** Merge a freshly fetched Media over a cached one, keeping lazily-loaded episodes. */
function mergeFetched(fresh: Media, cached?: Media): Media {
  if (!cached?.seasons || !fresh.seasons) return { ...cached, ...fresh, shortTitle: cached?.shortTitle ?? fresh.shortTitle }
  const seasons = fresh.seasons.map((s) => {
    const old = cached.seasons!.find((o) => o.number === s.number)
    return old?.episodes && old.episodes.length >= s.episodeCount ? { ...s, episodes: old.episodes } : s
  })
  return { ...cached, ...fresh, seasons, shortTitle: cached.shortTitle ?? fresh.shortTitle }
}

/** Cache-first full details. Throws only when nothing is cached AND the fetch fails. */
export async function getMedia(key: string): Promise<Media> {
  const cached = await db.media.get(key)
  if (isFresh(cached)) return cached
  const running = inflight.get(key)
  if (running) return running
  const parsed = parseMediaKey(key)
  if (!parsed) {
    if (cached) return cached
    throw new Error(`Bad media key: ${key}`)
  }
  const p = (async () => {
    try {
      const fresh = await getDetails(parsed.type, parsed.tmdbId)
      const merged = mergeFetched(fresh, await db.media.get(key))
      await db.media.put(merged)
      return merged
    } catch (err) {
      if (cached) return cached // offline or TMDB down: stale is fine
      throw err
    } finally {
      inflight.delete(key)
    }
  })()
  inflight.set(key, p)
  return p
}

/** Cache a search/list result as a stub, without overwriting richer data. */
export async function cacheSummary(s: MediaSummary): Promise<void> {
  const cur = await db.media.get(s.key)
  if (cur) return
  await db.media.put(summaryToMedia(s))
}

/** cacheSummary for many results: one read and one write, not two per title. */
export async function cacheSummaries(list: MediaSummary[]): Promise<void> {
  const uniq = [...new Map(list.map((s) => [s.key, s])).values()]
  if (!uniq.length) return
  await db.transaction('rw', db.media, async () => {
    const cur = await db.media.bulkGet(uniq.map((s) => s.key))
    const add = uniq.filter((_, i) => !cur[i]).map(summaryToMedia)
    if (add.length) await db.media.bulkAdd(add)
  })
}

/** Put a Media, merging over anything cached (episodes are kept). */
export async function putMedia(m: Media): Promise<void> {
  await db.media.put(mergeFetched(m, await db.media.get(m.key)))
}

/** Patch a cached Media (e.g. a catalogue short title). */
export async function patchMedia(key: string, changes: Partial<Omit<Media, 'key'>>): Promise<void> {
  await db.media.update(key, changes)
}

/**
 * TV: load (and cache) one season's episodes. Returns the episodes, from the
 * cache when they are already there. Throws offline when not cached.
 */
export async function getSeasonEpisodes(key: string, season: number): Promise<Episode[]> {
  const m = await getMedia(key)
  const s = m.seasons?.find((x) => x.number === season)
  if (s?.episodes && s.episodes.length >= s.episodeCount && s.episodeCount > 0) return s.episodes
  const details = await getSeason(m.tmdbId, season)
  await db.transaction('rw', db.media, async () => {
    const cur = await db.media.get(key)
    if (!cur) return
    const seasons = (cur.seasons ?? []).slice()
    const i = seasons.findIndex((x) => x.number === season)
    if (i >= 0) seasons[i] = { ...seasons[i], episodes: details.episodes }
    else seasons.push({ number: season, name: details.name, episodeCount: details.episodes.length, airDate: details.airDate, posterPath: details.posterPath, episodes: details.episodes })
    seasons.sort((a, b) => a.number - b.number)
    await db.media.update(key, { seasons })
  })
  return details.episodes
}

/** Write fetched details in one transaction, merged over whatever is cached by then. */
async function flushFetched(batch: Media[]): Promise<void> {
  if (!batch.length) return
  await db.transaction('rw', db.media, async () => {
    const cur = await db.media.bulkGet(batch.map((m) => m.key))
    await db.media.bulkPut(batch.map((m, i) => mergeFetched(m, cur[i])))
  })
}

/**
 * Fetch (and cache) several keys, 4 at a time. Failures are skipped.
 * Fresh rows are written in batches (one bulkPut per `batch` results, and at
 * the end), not one put per title: after a big import every write would
 * otherwise re-run each live query over the whole media table (Stats, Shelf).
 */
export async function ensureMedia(keys: string[], opts: { batch?: number } = {}): Promise<void> {
  const size = Math.max(1, opts.batch ?? 24)
  const want = [...new Set(keys)]
  const cached = await db.media.bulkGet(want)
  const queue = want.filter((_, i) => !isFresh(cached[i]))
  const tries = new Map<string, number>()
  let pending: Media[] = []
  let flushing: Promise<void> = Promise.resolve()
  const flush = () => {
    const batch = pending
    pending = []
    flushing = flushing.then(() => flushFetched(batch)).catch(() => undefined)
    return flushing
  }
  const work = async () => {
    for (let k = queue.shift(); k; k = queue.shift()) {
      const running = inflight.get(k)
      if (running) {
        await running.catch(() => undefined)
        continue
      }
      const parsed = parseMediaKey(k)
      if (!parsed) continue
      try {
        pending.push(await getDetails(parsed.type, parsed.tmdbId))
      } catch (err) {
        // Rate-limited: wait for the Worker's window to reopen and ask again later.
        const n = tries.get(k) ?? 0
        if (isRateLimitError(err) && n < 10) {
          tries.set(k, n + 1)
          queue.push(k)
          await rateLimitWait()
        }
        continue // offline, 404 or TMDB down: what's cached stays
      }
      if (pending.length >= size) void flush()
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, work))
  await flush()
}

/**
 * Live Media from Dexie, with a background fetch when missing or stale.
 * undefined while loading or when nothing is cached yet (offline + never seen).
 */
export function useMedia(key?: string): Media | undefined {
  const m = useLiveQuery(() => (key ? db.media.get(key) : undefined), [key])
  useEffect(() => {
    if (!key) return
    let off = false
    db.media.get(key).then((cached) => {
      if (!off && !isFresh(cached)) getMedia(key).catch(() => undefined)
    })
    return () => {
      off = true
    }
  }, [key])
  return m
}

/** When useMediaMap last asked TMDB for a missing key (per session). */
const askedMissing = new Map<string, number>()
const RETRY_MISSING_MS = 10 * 60 * 1000

/**
 * Live map of key → Media for many keys (shelf, diary, stats). Reads Dexie only,
 * unless `fetchMissing` is set, in which case missing keys are fetched in the background.
 * Undefined until the map for *these* keys has been read: while the keys change (the entries just arrived), the
 * map for the old keys would make every new row look like it has no media ("untitled" flashes, AUDIT-PLAN E10).
 */
export function useMediaMap(keys: string[], opts: { fetchMissing?: boolean } = {}): Map<string, Media> | undefined {
  const sig = [...new Set(keys)].sort().join('|')
  const res = useLiveQuery(async () => {
    const list = sig ? sig.split('|') : []
    const rows = await db.media.bulkGet(list)
    const out = new Map<string, Media>()
    rows.forEach((r) => r && out.set(r.key, r))
    return { sig, map: out }
  }, [sig])
  const map = res && res.sig === sig ? res.map : undefined
  const fetchMissing = !!opts.fetchMissing
  useEffect(() => {
    if (!fetchMissing || !map) return
    const list = sig ? sig.split('|') : []
    const now = Date.now()
    // A key that keeps failing (a TMDB 404, a flaky network) is asked again only after a
    // pause, not every time the map changes for some other reason.
    const missing = list.filter((k) => !map.has(k) && now - (askedMissing.get(k) ?? 0) > RETRY_MISSING_MS)
    for (const k of missing) askedMissing.set(k, now)
    if (missing.length) void ensureMedia(missing)
  }, [fetchMissing, map, sig])
  return map
}

/** Every cached media (for stats and the shelf, which need all of them). */
export function useAllMedia(): Map<string, Media> | undefined {
  return useLiveQuery(async () => {
    const out = new Map<string, Media>()
    await db.media.each((m) => out.set(m.key, m))
    return out
  }, [])
}
