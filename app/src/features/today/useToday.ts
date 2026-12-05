/**
 * Today's live data: the journal and the watchlist (Dexie live queries), TMDB trending (the deck's wildcards and the
 * first-run pick), tonight's pin (db.meta 'today.tonight', look/filmDay) and the numbers the screen prints.
 * The automatic pick is written back as an unpinned pin, so it holds all film day (04:00 to 04:00).
 */
import { useEffect, useMemo, useRef } from 'react'
import type { Entry, Media, WatchlistItem } from '../../db/db'
import { useEntries } from '../../db/entries'
import { useMediaMap } from '../../db/media'
import { useMeta } from '../../db/meta'
import { useWatchlist } from '../../db/watchlist'
import { addDays } from '../../lib/dates'
import { useTrending, type MediaSummary } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { setTonight, useTonight, type TonightPin } from '../../look/filmDay'
import { useFilmDay } from '../../look/hooks'
import { entriesIn, totals } from '../stats/compute'
import { useDetailedMedia } from '../discover/hooks'
import { becauseYouLiked, tonightPicks } from '../discover/logic'
import { LOVED_SEEDS_KEY } from '../onboarding/logic'
import { dayCounts, infoFromMedia, infoFromSummary, resolveTonight, stubEntry, type DayCounts, type TitleInfo } from './logic'

export interface TodayData {
  /** false until entries, watchlist and the pin have loaded */
  ready: boolean
  /** the pick is still waiting on TMDB trending (empty watchlist, online) */
  pickLoading: boolean
  fd: string
  entries: Entry[]
  watchlist: WatchlistItem[]
  /** no logs and an empty watchlist */
  firstRun: boolean
  counts: DayCounts
  /** everything we know about a key (media cache first, then the trending list) */
  info: (key: string) => TitleInfo | undefined
  /** the TMDB list result for a trending key (to cache it before it's used) */
  summary: (key: string) => MediaSummary | undefined
  /** tonight's pick (the pin, else the day's automatic pick) */
  tonight: { key: string; pinned: boolean; source: 'watchlist' | 'trending' | 'pinned'; addedAt: number | null; done: boolean } | null
  /** where the hero's shuffle picks from, in tonight's order */
  candidates: string[]
  /** deck inputs */
  watchOrder: string[]
  trendingKeys: string[]
  seen: Set<string>
  pin: TonightPin | null
  /** last night's (or today's) log */
  stub: ReturnType<typeof stubEntry<Entry>>
  /** this week's frames (newest first) */
  week: Entry[]
  /** the most recent logs, when the week is empty */
  recent: Entry[]
  /** "because you loved": the seed entry */
  loved: Entry | null
  /** the title "because you loved" starts from: the seed entry, else one of the onboarding picks (meta onboarding.loved) */
  lovedKey: string | null
  year: { year: number; count: number; hours: number }
  media: Map<string, Media> | undefined
}

const EMPTY: Entry[] = []
const EMPTY_W: WatchlistItem[] = []

export function useToday(): TodayData {
  const fd = useFilmDay()
  const online = useOnline()
  const entriesQ = useEntries()
  const watchQ = useWatchlist()
  const pinQ = useTonight()
  const entries = entriesQ ?? EMPTY
  const watchlist = watchQ ?? EMPTY_W
  const trendingQ = useTrending('all', 'week', online)
  const trending = useMemo(() => (trendingQ.data ?? []).filter((s) => s.posterPath), [trendingQ.data])

  const seen = useMemo(() => new Set(entries.map((e) => e.mediaKey)), [entries])
  // when the film day began (04:00 local)
  const dayStart = useMemo(() => {
    const [y, m, dd] = fd.split('-').map(Number)
    return new Date(y, m - 1, dd, 4).getTime()
  }, [fd])
  const loggedTonight = useMemo(() => new Set(entries.filter((e) => e.createdAt >= dayStart).map((e) => e.mediaKey)), [entries, dayStart])

  // the watchlist in tonight's order: seeded by the evening, so it reads differently each night but holds all night
  const watchOrder = useMemo(() => {
    const items = watchlist.map((w) => ({ key: w.mediaKey, addedAt: w.addedAt }))
    return tonightPicks(items, new Date(`${fd}T20:00:00`), items.length).map((x) => x.key)
  }, [watchlist, fd])
  const trendingKeys = useMemo(() => trending.filter((s) => !seen.has(s.key)).slice(0, 12).map((s) => s.key), [trending, seen])

  const wlCandidates = useMemo(() => watchOrder.filter((k) => !seen.has(k)), [watchOrder, seen])
  const candidates = wlCandidates.length ? wlCandidates : trendingKeys

  /* ---- tonight ---- */
  const ready = entriesQ !== undefined && watchQ !== undefined && pinQ !== undefined
  const pin = pinQ ?? null
  const resolved = ready ? resolveTonight(pin, candidates, loggedTonight) : { key: null, write: false }
  const wrote = useRef<string | null>(null)
  useEffect(() => {
    if (!resolved.write || !resolved.key) return
    const id = `${fd}|${resolved.key}`
    if (wrote.current === id) return
    wrote.current = id
    void setTonight(resolved.key, { add: false, pinned: false }).catch(() => undefined)
  }, [resolved.write, resolved.key, fd])

  /* ---- media ---- */
  const week = useMemo(() => {
    const lo = addDays(fd, -6)
    return entries.filter((e) => e.watchedOn >= lo && e.watchedOn <= fd)
  }, [entries, fd])
  const recent = useMemo(() => (week.length ? EMPTY : entries.slice(0, 9)), [week, entries])
  const stub = useMemo(() => stubEntry(entries, fd, dayStart), [entries, fd, dayStart])
  const loved = useMemo(() => becauseYouLiked(entries, fd), [entries, fd])
  // no liked entry yet: start from the films picked in onboarding (a different one each film day)
  const seeds = useMeta<string[]>(LOVED_SEEDS_KEY)
  const lovedKey = useMemo(() => {
    if (loved) return loved.mediaKey
    const list = Array.isArray(seeds) ? seeds.filter((k) => typeof k === 'string' && k) : []
    if (!list.length) return null
    const day = Math.floor(new Date(`${fd}T12:00:00`).getTime() / 864e5)
    return list[day % list.length]
  }, [loved, seeds, fd])
  const yearNo = Number(fd.slice(0, 4))
  const yearEntries = useMemo(() => entriesIn(entries, yearNo), [entries, yearNo])

  const tonightKey = resolved.key
  const keys = useMemo(() => {
    const s = new Set<string>()
    watchOrder.forEach((k) => s.add(k))
    week.forEach((e) => s.add(e.mediaKey))
    recent.forEach((e) => s.add(e.mediaKey))
    if (stub) s.add(stub.entry.mediaKey)
    if (lovedKey) s.add(lovedKey)
    if (tonightKey) s.add(tonightKey)
    return [...s]
  }, [watchOrder, week, recent, stub, lovedKey, tonightKey])
  // full details (runtime, director) for the pick and the first cards; a stub is enough for the rest
  const detailKeys = useMemo(() => [tonightKey, ...wlCandidates.slice(0, 6)].filter((k): k is string => !!k), [tonightKey, wlCandidates])
  const media = useDetailedMedia(keys, detailKeys)
  const yearKeys = useMemo(() => [...new Set(yearEntries.map((e) => e.mediaKey))], [yearEntries])
  const yearMedia = useMediaMap(yearKeys)

  const summaries = useMemo(() => new Map<string, MediaSummary>(trending.map((s) => [s.key, s])), [trending])
  const info = useMemo(() => {
    const cache = new Map<string, TitleInfo>()
    return (key: string) => {
      const hit = cache.get(key)
      if (hit) return hit
      const m = media?.get(key) ?? yearMedia?.get(key)
      const s = summaries.get(key)
      const out = m ? infoFromMedia(m) : s ? infoFromSummary(s) : undefined
      if (out && !out.posterPath && s?.posterPath) out.posterPath = s.posterPath
      if (out) cache.set(key, out)
      return out
    }
  }, [media, yearMedia, summaries])

  const tonight = useMemo(() => {
    if (!tonightKey) return null
    const w = watchlist.find((x) => x.mediaKey === tonightKey)
    const pinned = !!(pin && pin.key === tonightKey && pin.pinned)
    const source: 'watchlist' | 'trending' | 'pinned' = w ? 'watchlist' : pinned ? 'pinned' : 'trending'
    return { key: tonightKey, pinned, source, addedAt: w ? w.addedAt : null, done: loggedTonight.has(tonightKey) }
  }, [tonightKey, watchlist, pin, loggedTonight])

  const year = useMemo(() => ({ year: yearNo, count: yearEntries.length, hours: yearMedia ? totals(yearEntries, yearMedia).hours : 0 }), [yearNo, yearEntries, yearMedia])
  const counts = useMemo(() => dayCounts(entries, fd, dayStart), [entries, fd, dayStart])

  const pickLoading = ready && !tonightKey && online && trendingQ.isLoading

  return {
    ready,
    pickLoading,
    fd,
    entries,
    watchlist,
    firstRun: ready && !entries.length && !watchlist.length,
    counts,
    info,
    summary: (key: string) => summaries.get(key),
    tonight,
    candidates,
    watchOrder,
    trendingKeys,
    seen,
    pin,
    stub,
    week,
    recent,
    loved,
    lovedKey,
    year,
    media,
  }
}
