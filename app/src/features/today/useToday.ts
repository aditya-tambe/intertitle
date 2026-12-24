/**
 * Today's live data: the journal and the watchlist (Dexie live queries), suggestions built from what you loved
 * (forYou.ts: the deck's wildcards and the pick when the watchlist is empty), tonight's pin (db.meta 'today.tonight', look/filmDay) and the numbers the screen prints.
 * The automatic pick is written back as an unpinned pin, so it holds all film day (04:00 to 04:00).
 * Also: up next (the next episode of each show in progress, discover/logic continueWatching), the length chips on the
 * pick (meta 'today.length', for the film day), suggestions turned down on the deck (hidden.ts) and on this day.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { parseMediaKey, type Entry, type Media, type WatchlistItem } from '../../db/db'
import { useEntries } from '../../db/entries'
import { useMediaMap } from '../../db/media'
import { setMeta, useMeta } from '../../db/meta'
import { useWatchlist } from '../../db/watchlist'
import { addDays } from '../../lib/dates'
import { discoverQuery, recommendationsQuery, type MediaSummary } from '../../lib/tmdb'
import { clearTonight, setTonight, useTonight, type TonightPin } from '../../look/filmDay'
import { useOnline } from '../../lib/useOnline'
import { useFilmDay } from '../../look/hooks'
import { entriesIn, totals } from '../stats/compute'
import { useDetailedMedia, useSeasonEpisodes } from '../discover/hooks'
import { becauseYouLiked, continueWatching, showsInProgress, tonightPicks, type ContinueItem } from '../discover/logic'
import { LOVED_SEEDS_KEY } from '../onboarding/logic'
import { acclaimedQuery, blendSuggestions, pickSeeds } from './forYou'
import { useHidden } from './hidden'
import {
  dayCounts,
  fitsLength,
  infoFromMedia,
  infoFromSummary,
  isDatedLog,
  LENGTH_KEY,
  lengthFor,
  lengthLimit,
  onThisDay,
  resolveTonight,
  stubEntry,
  type DayCounts,
  type PickEpisode,
  type PickLength,
  type TitleInfo,
} from './logic'

export interface TodayData {
  /** false until entries, watchlist and the pin have loaded */
  ready: boolean
  /** the pick is still waiting on the suggestions (empty watchlist; a few seconds at most once any have arrived) */
  pickLoading: boolean
  fd: string
  entries: Entry[]
  watchlist: WatchlistItem[]
  /** no logs and an empty watchlist */
  firstRun: boolean
  counts: DayCounts
  /** everything we know about a key (media cache first, then the suggestion lists) */
  info: (key: string) => TitleInfo | undefined
  /** the TMDB list result for a suggested key (to cache it before it's used) */
  summary: (key: string) => MediaSummary | undefined
  /** tonight's pick (the pin, else the day's automatic pick) */
  tonight: {
    key: string
    pinned: boolean
    source: 'watchlist' | 'foryou' | 'pinned'
    addedAt: number | null
    done: boolean
    because: string | null
    /** your watchlist note for it */
    note: string | null
    /** "an episode": the episode of a show in progress it stands for */
    episode: PickEpisode | null
    /** "an episode", and you've already watched one of this show tonight */
    again: boolean
    /** minutes, when known (a show: one episode's) */
    runtime: number | null
  } | null
  /** the length chip on the pick, for this film day ('ep' only while a show is in progress) */
  len: PickLength
  /** choose a length chip: re-picks if tonight's pick doesn't fit it */
  chooseLength: (len: PickLength) => void
  /** up next: the next episode of each show in progress, newest activity first */
  upNext: ContinueItem[]
  /** on this day: something watched on this date in an earlier year */
  memory: { entry: Entry; years: number } | null
  /** suggestions turned down on the deck ("not for me") */
  hidden: Set<string>
  /** where the hero's shuffle picks from, in tonight's order */
  candidates: string[]
  /** deck inputs */
  watchOrder: string[]
  /** suggestions (forYou.ts), best first */
  suggestedKeys: string[]
  /** a suggestion's seed: "because you loved" which title (null: a well-loved fallback) */
  because: (key: string) => string | null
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
const DAY_MS = 24 * 3600 * 1000
/** how long the pick waits for every suggestion list before it settles on the ones that have arrived */
const PICK_WAIT_MS = 4000
/** how long a length chip waits for runtimes before it settles on the titles it knows */
const LENGTH_WAIT_MS = 8000
/** how far down tonight's order a length chip looks for something that fits */
const LENGTH_POOL = 40
const NO_UP_NEXT: ContinueItem[] = []

export function useToday(): TodayData {
  const fd = useFilmDay()
  const entriesQ = useEntries()
  const watchQ = useWatchlist()
  const pinQ = useTonight()
  const hiddenQ = useHidden()
  const lenQ = useMeta<unknown>(LENGTH_KEY, null)
  const online = useOnline()
  const entries = entriesQ ?? EMPTY
  const watchlist = watchQ ?? EMPTY_W
  const hidden = useMemo(() => new Set(hiddenQ ?? []), [hiddenQ])
  const seen = useMemo(() => new Set(entries.map((e) => e.mediaKey)), [entries])
  // no liked entry yet: start from the films picked in onboarding (a different one each film day)
  const seeds = useMeta<string[]>(LOVED_SEEDS_KEY)
  const onboardingKeys = useMemo(() => (Array.isArray(seeds) ? seeds.filter((k) => typeof k === 'string' && k) : []), [seeds])

  /* ---- suggestions: recommendations for what you loved, never what's in cinemas ---- */
  const wlByNewest = useMemo(() => watchlist.slice().sort((a, b) => b.addedAt - a.addedAt).map((w) => w.mediaKey), [watchlist])
  const seedList = useMemo(() => pickSeeds(entries, onboardingKeys, wlByNewest, fd), [entries, onboardingKeys, wlByNewest, fd])
  // offlineFirst: offline, the request still goes out once, so the service worker's cached lists can answer
  const recQs = useQueries({
    queries: seedList.map((s) => {
      const p = parseMediaKey(s.key)
      return { ...recommendationsQuery(p?.type, p?.tmdbId), enabled: !!p, staleTime: DAY_MS, networkMode: 'offlineFirst' as const }
    }),
  })
  const acclaimedQ = useQuery({ ...discoverQuery('movie', acclaimedQuery(fd)), networkMode: 'offlineFirst' })
  const recSig = recQs.map((q) => q.dataUpdatedAt).join('|')
  const suggestions = useMemo(() => {
    const exclude = new Set([...seen, ...watchlist.map((w) => w.mediaKey), ...seedList.map((s) => s.key), ...hidden])
    const lists = seedList.map((seed, i) => ({ seed, recs: recQs[i]?.data ?? [] }))
    return blendSuggestions(lists, acclaimedQ.data?.results ?? [], { exclude, today: fd })
    // recSig stands for recQs' data (a new array every render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recSig, acclaimedQ.data, seen, watchlist, seedList, fd, hidden])
  // a list still on its first fetch (a failed or paused one is done: build from what came back)
  const listsPending = recQs.some((q) => q.isLoading) || acclaimedQ.isLoading
  // one slow list mustn't hold the pick for good: after a few seconds it settles on the lists that have arrived
  const [waitedOut, setWaitedOut] = useState(false)
  useEffect(() => {
    if (!listsPending) return
    const t = setTimeout(() => setWaitedOut(true), PICK_WAIT_MS)
    return () => clearTimeout(t)
  }, [listsPending])
  const suggestionsLoading = listsPending && !(waitedOut && suggestions.length)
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
  const suggestedKeys = useMemo(() => suggestions.map((s) => s.key), [suggestions])

  const wlCandidates = useMemo(() => watchOrder.filter((k) => !seen.has(k)), [watchOrder, seen])

  /* ---- up next: shows in progress (their seasons load in the background) ---- */
  const showKeys = useMemo(() => showsInProgress(entries, 8), [entries])

  /* ---- the length chip ---- */
  const lenChosen = lengthFor(lenQ, fd)
  const lim = lengthLimit(lenChosen)

  /* ---- tonight ---- */
  const ready = entriesQ !== undefined && watchQ !== undefined && pinQ !== undefined && hiddenQ !== undefined && lenQ !== undefined
  const pin = pinQ ?? null

  /* ---- media ---- */
  const week = useMemo(() => {
    const lo = addDays(fd, -6)
    return entries.filter((e) => isDatedLog(e) && e.watchedOn >= lo && e.watchedOn <= fd)
  }, [entries, fd])
  // undated logs have no day to print under the frame
  const recent = useMemo(() => (week.length ? EMPTY : entries.filter(isDatedLog).slice(0, 9)), [week, entries])
  const stub = useMemo(() => stubEntry(entries, fd, dayStart), [entries, fd, dayStart])
  const memory = useMemo(() => onThisDay(entries, fd), [entries, fd])
  const loved = useMemo(() => becauseYouLiked(entries, fd), [entries, fd])
  const lovedKey = useMemo(() => {
    if (loved) return loved.mediaKey
    if (!onboardingKeys.length) return null
    const day = Math.floor(new Date(`${fd}T12:00:00`).getTime() / 864e5)
    return onboardingKeys[day % onboardingKeys.length]
  }, [loved, onboardingKeys, fd])
  const yearNo = Number(fd.slice(0, 4))
  const yearEntries = useMemo(() => entriesIn(entries, yearNo), [entries, yearNo])

  const pinKey = pin?.key ?? null
  const becauseMap = useMemo(() => new Map(suggestions.map((s) => [s.key, s.because])), [suggestions])
  // with a length chip on, runtimes are needed further down the list (and for suggestions, which come without them)
  const lengthPool = useMemo(() => (lim ? [...wlCandidates.slice(0, LENGTH_POOL), ...suggestedKeys] : []), [lim, wlCandidates, suggestedKeys])
  const keys = useMemo(() => {
    const s = new Set<string>()
    watchOrder.forEach((k) => s.add(k))
    week.forEach((e) => s.add(e.mediaKey))
    recent.forEach((e) => s.add(e.mediaKey))
    showKeys.forEach((k) => s.add(k))
    lengthPool.forEach((k) => s.add(k))
    // a suggestion's caption names the title it came from
    seedList.forEach((x) => s.add(x.key))
    if (stub) s.add(stub.entry.mediaKey)
    if (memory) s.add(memory.entry.mediaKey)
    if (lovedKey) s.add(lovedKey)
    if (pinKey) s.add(pinKey)
    return [...s]
  }, [watchOrder, week, recent, showKeys, lengthPool, seedList, stub, memory, lovedKey, pinKey])
  // full details (runtime, director; a show's seasons) for the pick, the first cards, shows in progress and the chip's pool
  const detailKeys = useMemo(() => [...new Set([pinKey, ...wlCandidates.slice(0, 6), ...showKeys, ...lengthPool].filter((k): k is string => !!k))], [pinKey, wlCandidates, showKeys, lengthPool])
  const mediaNow = useDetailedMedia(keys, detailKeys)
  // while the keys change (a length chip widens the pool) the map reads again from scratch: keep showing the last one
  // meanwhile, so up next, the pick and the chips don't blink out
  const [mediaKept, setMediaKept] = useState(mediaNow)
  if (mediaNow && mediaNow !== mediaKept) setMediaKept(mediaNow)
  const media = mediaNow ?? mediaKept
  const yearKeys = useMemo(() => [...new Set(yearEntries.map((e) => e.mediaKey))], [yearEntries])
  const yearMedia = useMediaMap(yearKeys)

  const upNext = useMemo(() => (media ? continueWatching(entries, media, fd, 6) : NO_UP_NEXT), [entries, media, fd])
  useSeasonEpisodes(
    upNext.map((u) => ({ key: u.key, season: u.season })),
    media,
  )
  // a chip waits a few seconds for what it needs (runtimes, a show's seasons); offline, it goes with what's cached
  const lenSig = `${fd}|${lenChosen}`
  const [lenWaited, setLenWaited] = useState<string | null>(null)
  const lenPatient = online && lenWaited !== lenSig
  const showsLoading = !media || showKeys.some((k) => !media.get(k)?.seasons)
  // "an episode" needs a show in progress; once the shows have loaded and there's none, it's back to any length
  const len: PickLength = lenChosen === 'ep' && media && !upNext.length && !(showsLoading && lenPatient) ? 'any' : lenChosen

  /** does a title fit a chip? (undefined: its runtime isn't known yet) */
  const fits = (key: string, l: PickLength): boolean | undefined => {
    if (l === 'ep') return upNext.some((u) => u.key === key)
    const m = media?.get(key)
    return fitsLength(m?.detailed || m?.runtime ? (m?.runtime ?? null) : undefined, l)
  }

  // the pick waits for every list, so it doesn't settle on an early arrival and then hold it all day
  let candidates = wlCandidates.length ? wlCandidates : suggestionsLoading ? [] : suggestedKeys.slice(0, 12)
  let lengthUnknown = false
  if (len === 'ep') {
    candidates = upNext.map((u) => u.key)
    lengthUnknown = showsLoading
  } else if (lim) {
    // watchlist titles that fit first; if none do, suggestions that fit
    const wl = wlCandidates.slice(0, LENGTH_POOL)
    const wlFit = wl.map((k) => fits(k, len))
    const sgFit = suggestedKeys.map((k) => fits(k, len))
    const wlOk = wl.filter((_, i) => wlFit[i] === true)
    candidates = wlOk.length ? wlOk : suggestionsLoading ? [] : suggestedKeys.filter((_, i) => sgFit[i] === true)
    lengthUnknown = !media || wlFit.includes(undefined) || (!wlOk.length && (suggestionsLoading || sgFit.includes(undefined)))
  }
  // runtimes still on their way: hold the pick for a few seconds (offline, unknown runtimes just don't fit)
  // (the media map itself is a local read: always worth the wait)
  const lenWaiting = len !== 'any' && (!media || (lengthUnknown && lenPatient))
  useEffect(() => {
    if (!lenWaiting || !lenPatient) return
    const t = setTimeout(() => setLenWaited(lenSig), LENGTH_WAIT_MS)
    return () => clearTimeout(t)
  }, [lenWaiting, lenPatient, lenSig])

  // (a pick that already fits needn't wait for the rest)
  const settledPick = !lenWaiting || (!!pin && (pin.pinned || candidates.includes(pin.key)))
  const resolved = ready && settledPick ? resolveTonight(pin, candidates, loggedTonight) : { key: null, write: false }
  const wrote = useRef<string | null>(null)
  useEffect(() => {
    if (!resolved.write || !resolved.key) return
    const id = `${fd}|${resolved.key}`
    if (wrote.current === id) return
    wrote.current = id
    void setTonight(resolved.key, { add: false, pinned: false }).catch(() => undefined)
  }, [resolved.write, resolved.key, fd])

  const tonightKey = resolved.key
  const tonightBecause = tonightKey ? (becauseMap.get(tonightKey) ?? null) : null

  const summaries = useMemo(() => new Map<string, MediaSummary>(suggestions.map((s) => [s.key, s.summary])), [suggestions])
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
    const source: 'watchlist' | 'foryou' | 'pinned' = w ? 'watchlist' : pinned ? 'pinned' : 'foryou'
    const up = len === 'ep' ? upNext.find((u) => u.key === tonightKey) : undefined
    const episode = up ? { season: up.season, episode: up.episode, episodeName: up.episodeName } : null
    const m = media?.get(tonightKey)
    const epRuntime = up ? m?.seasons?.find((x) => x.number === up.season)?.episodes?.find((x) => x.number === up.episode)?.runtime : undefined
    return {
      key: tonightKey,
      pinned,
      source,
      addedAt: w ? w.addedAt : null,
      // "an episode" moves on to the next one once it's logged: never done, just "one more?"
      done: up ? false : loggedTonight.has(tonightKey),
      again: !!up && loggedTonight.has(tonightKey),
      because: source === 'foryou' ? tonightBecause : null,
      note: w?.note?.trim() || null,
      episode,
      runtime: epRuntime ?? m?.runtime ?? null,
    }
  }, [tonightKey, watchlist, pin, loggedTonight, tonightBecause, len, upNext, media])

  const chooseLength = (next: PickLength) => {
    if (next === len) return
    // the pick holds all film day (even one you chose yourself, even one logged tonight) unless it doesn't fit what
    // you just asked for: then it goes, and the first that fits takes its place
    if (pin) {
      const pool = next === 'ep' ? upNext.some((u) => u.key === pin.key) : wlCandidates.includes(pin.key) || suggestedKeys.includes(pin.key)
      if (!pool || fits(pin.key, next) !== true) void clearTonight().catch(() => undefined)
    }
    void setMeta(LENGTH_KEY, { date: fd, len: next }).catch(() => undefined)
  }

  const year = useMemo(() => ({ year: yearNo, count: yearEntries.length, hours: yearMedia ? totals(yearEntries, yearMedia).hours : 0 }), [yearNo, yearEntries, yearMedia])
  const counts = useMemo(() => dayCounts(entries, fd), [entries, fd])

  const pickLoading = ready && ((!tonightKey && suggestionsLoading) || !settledPick)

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
    suggestedKeys,
    because: (key: string) => becauseMap.get(key) ?? null,
    seen,
    pin,
    stub,
    week,
    recent,
    loved,
    lovedKey,
    year,
    media,
    len,
    chooseLength,
    upNext,
    memory,
    hidden,
  }
}
