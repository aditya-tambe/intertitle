import { describe, expect, it } from 'vitest'
import type { Media, Season } from '../../db/db'
import {
  arrangeWatchlist,
  becauseYouLiked,
  continueWatching,
  doubleFeature,
  eveningOf,
  isLate,
  spinPick,
  tonightPicks,
  showsInProgress,
  tonightReason,
  watchlistNoun,
  type WatchlistRow,
} from './logic'

const at = (iso: string) => new Date(iso)

describe('Tonight', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ key: `movie:${i + 1}`, runtime: 80 + i * 15, addedAt: Date.UTC(2026, 0, 1 + i) }))

  it('knows when it is late', () => {
    expect(isLate(at('2026-11-30T20:59:00'))).toBe(false)
    expect(isLate(at('2026-11-30T21:00:00'))).toBe(true)
    expect(isLate(at('2026-12-01T02:30:00'))).toBe(true)
    expect(isLate(at('2026-12-01T04:00:00'))).toBe(false)
  })

  it('treats the small hours as last night', () => {
    expect(eveningOf(at('2026-12-01T01:00:00'))).toBe('2026-11-30')
    expect(eveningOf(at('2026-11-30T19:00:00'))).toBe('2026-11-30')
  })

  it('returns up to three distinct picks, stable through the evening', () => {
    const a = tonightPicks(items, at('2026-11-30T21:30:00'))
    const b = tonightPicks(items, at('2026-12-01T01:15:00'))
    expect(a).toHaveLength(3)
    expect(new Set(a.map((x) => x.key)).size).toBe(3)
    expect(b.map((x) => x.key)).toEqual(a.map((x) => x.key))
    expect(tonightPicks(items.slice(0, 2), at('2026-11-30T12:00:00'))).toHaveLength(2)
    expect(tonightPicks([], at('2026-11-30T12:00:00'))).toEqual([])
  })

  it('favours shorter films late in the evening', () => {
    // Over many evenings, late picks should average a shorter runtime than afternoon picks.
    let late = 0
    let day = 0
    for (let d = 1; d <= 28; d++) {
      const date = `2026-02-${String(d).padStart(2, '0')}`
      late += tonightPicks(items, at(`${date}T22:00:00`), 1)[0].runtime
      day += tonightPicks(items, at(`${date}T15:00:00`), 1)[0].runtime
    }
    expect(late).toBeLessThan(day)
  })

  it('writes the reason caption', () => {
    const now = at('2026-11-30T18:00:00')
    expect(tonightReason({ key: 'a', addedAt: at('2026-11-30T09:00:00').getTime() }, now)).toBe('On your watchlist since today')
    expect(tonightReason({ key: 'a', addedAt: at('2026-11-29T09:00:00').getTime() }, now)).toBe('On your watchlist for 1 day')
    expect(tonightReason({ key: 'a', addedAt: at('2026-05-01T09:00:00').getTime() }, now)).toBe('On your watchlist for 213 days')
    expect(tonightReason({ key: 'a', runtime: 88, addedAt: at('2026-05-01T09:00:00').getTime() }, at('2026-11-30T22:00:00'))).toBe('Short enough for tonight · 88 min')
  })
})

describe('Continue watching', () => {
  const seasons: Season[] = [
    { number: 1, name: 'Season 1', episodeCount: 3, episodes: [
      { number: 1, name: 'Good News About Hell', airDate: '2022-02-18', runtime: 57 },
      { number: 2, name: 'Half Loop', airDate: '2022-02-18', runtime: 53 },
      { number: 3, name: 'In Perpetuity', airDate: '2022-02-25', runtime: 47 },
    ] },
    { number: 2, name: 'Season 2', episodeCount: 2, episodes: [
      { number: 1, name: 'Hello, Ms. Cobel', airDate: '2025-01-17', runtime: 50 },
      { number: 2, name: 'Goodbye, Mrs. Selvig', airDate: '2027-01-24', runtime: 50 },
    ] },
  ]
  const show = { type: 'tv' as const, seasons }
  const media = new Map<string, Pick<Media, 'type' | 'seasons'>>([['tv:1', show], ['movie:9', { type: 'movie' }]])
  let n = 0
  const e = (over: Partial<{ mediaKey: string; season: number | null; episode: number | null; watchedOn: string }>) => ({
    mediaKey: 'tv:1', season: null, episode: null, watchedOn: '2026-11-30', createdAt: ++n, deletedAt: null, ...over,
  })

  it('offers the episode after your furthest progress', () => {
    const got = continueWatching([e({ season: 1, episode: 1 })], media, '2026-11-30')
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ key: 'tv:1', season: 1, episode: 2, episodeName: 'Half Loop', watchedInSeason: 1, seasonEpisodes: 3 })
  })

  it('does not go back to fill a gap', () => {
    const got = continueWatching([e({ season: 1, episode: 1 }), e({ season: 1, episode: 3 })], media, '2026-11-30')
    expect(got[0]).toMatchObject({ season: 2, episode: 1 })
  })

  it('moves to the next season after a season entry', () => {
    expect(continueWatching([e({ season: 1 })], media, '2026-11-30')[0]).toMatchObject({ season: 2, episode: 1, watchedInSeason: 0 })
  })

  it('drops shows that are caught up or whose next episode has not aired', () => {
    expect(continueWatching([e({ season: 2, episode: 1 })], media, '2026-11-30')).toEqual([])
    expect(continueWatching([e({ season: 1, episode: 1 })], new Map([['tv:1', { type: 'tv' as const, seasons: [{ number: 1, name: 'S1', episodeCount: 1 }] }]]), '2026-11-30')).toEqual([])
  })

  it('ignores whole-show entries alone, films, deleted entries and shows without season data', () => {
    expect(continueWatching([e({})], media)).toEqual([])
    expect(continueWatching([e({ mediaKey: 'movie:9' })], media)).toEqual([])
    expect(continueWatching([{ ...e({ season: 1, episode: 1 }), deletedAt: 5 }], media)).toEqual([])
    expect(continueWatching([e({ season: 1, episode: 1 })], new Map([['tv:1', { type: 'tv' as const }]]))).toEqual([])
  })

  it('treats a later whole-show entry as finished', () => {
    const list = [e({ season: 1, episode: 1, watchedOn: '2026-11-01' }), e({ watchedOn: '2026-11-20' })]
    expect(continueWatching(list, media, '2026-11-30')).toEqual([])
    const resumed = [e({ watchedOn: '2026-10-01' }), e({ season: 1, episode: 1, watchedOn: '2026-11-01' })]
    expect(continueWatching(resumed, media, '2026-11-30')).toHaveLength(1)
  })

  it('sorts by latest activity and limits', () => {
    const m2 = new Map(media)
    m2.set('tv:2', show)
    const list = [e({ season: 1, episode: 1, watchedOn: '2026-11-01' }), e({ mediaKey: 'tv:2', season: 1, episode: 1, watchedOn: '2026-11-20' })]
    expect(continueWatching(list, m2, '2026-11-30').map((x) => x.key)).toEqual(['tv:2', 'tv:1'])
    expect(continueWatching(list, m2, '2026-11-30', 1)).toHaveLength(1)
  })
})

describe('Double feature', () => {
  const f = (key: string, year: number, directors: string[], countries: string[]) => ({ key, type: 'movie' as const, year, directors, countries })
  const night = at('2026-11-30T19:00:00')

  it('prefers a shared director', () => {
    const list = [f('movie:1', 1957, ['Akira Kurosawa'], ['Japan']), f('movie:2', 1953, ['Yasujirō Ozu'], ['Japan']), f('movie:3', 1961, ['Akira Kurosawa'], ['Japan'])]
    const got = doubleFeature(list, night)
    expect(got?.reason).toBe('Same director · Akira Kurosawa')
    expect([got?.a.key, got?.b.key]).toEqual(['movie:1', 'movie:3']) // older first
  })

  it('falls back to decade + country', () => {
    const list = [f('movie:1', 1957, ['A'], ['Japan']), f('movie:2', 1953, ['B'], ['Japan']), f('movie:3', 1999, ['C'], ['France'])]
    expect(doubleFeature(list, night)?.reason).toBe('Both 1950s · Japan')
  })

  it('still pairs a short watchlist on country, decade or genre', () => {
    expect(doubleFeature([f('movie:1', 1957, ['A'], ['Japan']), f('movie:2', 1999, ['B'], ['Japan'])], night)?.reason).toBe('Both from Japan')
    expect(doubleFeature([f('movie:1', 1957, ['A'], ['Japan']), f('movie:2', 1953, ['B'], ['France'])], night)?.reason).toBe('Both from the 1950s')
    const g = (key: string, year: number, country: string) => ({ ...f(key, year, [key], [country]), genres: ['Drama'] })
    expect(doubleFeature([g('movie:1', 1957, 'Japan'), g('movie:2', 1999, 'France')], night)?.reason).toBe('Two of a kind · Drama')
  })

  it('returns null when nothing pairs, and ignores shows', () => {
    expect(doubleFeature([f('movie:1', 1957, ['A'], ['Japan']), f('movie:2', 1999, ['B'], ['France'])], night)).toBeNull()
    expect(doubleFeature([{ ...f('tv:1', 1957, ['A'], ['Japan']), type: 'tv' as const }, f('movie:2', 1957, ['A'], ['Japan'])], night)).toBeNull()
  })
})

describe('Because you liked', () => {
  let acc = 0
  const e = (mediaKey: string, rating: number | null, watchedOn: string, liked = false) => ({ mediaKey, rating, liked, watchedOn, accession: ++acc, deletedAt: null })

  it('picks the top-rated recent title, ties to the newest', () => {
    const list = [e('movie:1', 8, '2026-11-01'), e('movie:2', 9, '2026-10-01'), e('movie:3', 9, '2026-11-20'), e('movie:4', 10, '2025-01-01')]
    expect(becauseYouLiked(list, '2026-11-30')?.mediaKey).toBe('movie:3')
  })

  it('counts a like as half a star and accepts liked-but-unrated', () => {
    expect(becauseYouLiked([e('movie:1', 8, '2026-11-01', true), e('movie:2', 8, '2026-11-02')], '2026-11-30')?.mediaKey).toBe('movie:1')
    expect(becauseYouLiked([e('movie:1', null, '2026-11-01', true)], '2026-11-30')?.mediaKey).toBe('movie:1')
  })

  it('falls back to the latest entries when nothing is recent, and needs a good rating', () => {
    expect(becauseYouLiked([e('movie:1', 9, '2024-01-01')], '2026-11-30')?.mediaKey).toBe('movie:1')
    expect(becauseYouLiked([e('movie:1', 6, '2026-11-01'), e('movie:2', null, '2026-11-02')], '2026-11-30')).toBeNull()
    expect(becauseYouLiked([{ ...e('movie:1', 9, '2026-11-01'), deletedAt: 1 }], '2026-11-30')).toBeNull()
  })
})

describe('Watchlist arrangement', () => {
  const row = (mediaKey: string, type: 'movie' | 'tv', addedAt: number, runtime?: number, releaseDate?: string): WatchlistRow => ({
    item: { mediaKey, addedAt },
    type,
    media: { title: mediaKey, runtime, releaseDate, year: releaseDate ? Number(releaseDate.slice(0, 4)) : undefined },
  })
  const rows = [row('movie:1', 'movie', 3, 120, '1957-01-15'), row('movie:2', 'movie', 1, 90, '2001-05-01'), row('tv:3', 'tv', 2, 45, '2022-02-18'), row('movie:4', 'movie', 4)]

  it('sorts by added, newest first', () => {
    expect(arrangeWatchlist(rows.slice(), 'all', 'added').map((r) => r.item.mediaKey)).toEqual(['movie:4', 'movie:1', 'tv:3', 'movie:2'])
  })
  it('sorts by runtime, shortest first, unknown last', () => {
    expect(arrangeWatchlist(rows.slice(), 'all', 'runtime').map((r) => r.item.mediaKey)).toEqual(['tv:3', 'movie:2', 'movie:1', 'movie:4'])
  })
  it('sorts by release, newest first, unknown last', () => {
    expect(arrangeWatchlist(rows.slice(), 'all', 'release').map((r) => r.item.mediaKey)).toEqual(['tv:3', 'movie:2', 'movie:1', 'movie:4'])
  })
  it('filters by type', () => {
    expect(arrangeWatchlist(rows.slice(), 'tv', 'added').map((r) => r.item.mediaKey)).toEqual(['tv:3'])
    expect(arrangeWatchlist(rows.slice(), 'movie', 'added')).toHaveLength(3)
  })
  it('names the count', () => {
    expect(watchlistNoun(rows)).toBe('4 titles')
    expect(watchlistNoun(rows.filter((r) => r.type === 'movie'))).toBe('3 films')
    expect(watchlistNoun([], 'tv')).toBe('0 shows')
  })
})

describe('Spin the reel', () => {
  const rows = [{ item: { mediaKey: 'a' } }, { item: { mediaKey: 'b' } }, { item: { mediaKey: 'c' } }]
  it('picks from the list and never repeats the previous pick', () => {
    expect(spinPick(rows, () => 0)?.item.mediaKey).toBe('a')
    expect(spinPick(rows, () => 0.999)?.item.mediaKey).toBe('c')
    for (let i = 0; i < 20; i++) expect(spinPick(rows, Math.random, 'b')?.item.mediaKey).not.toBe('b')
  })
  it('handles one or no items', () => {
    expect(spinPick([rows[0]], Math.random, 'a')?.item.mediaKey).toBe('a')
    expect(spinPick([], Math.random)).toBeNull()
  })
})

describe('showsInProgress', () => {
  it('lists shows with a season or episode log, newest first, capped', () => {
    const e = (mediaKey: string, watchedOn: string, season: number | null = 1, deletedAt: number | null = null) => ({ mediaKey, watchedOn, season, deletedAt })
    const list = [e('tv:1', '2026-01-01'), e('tv:2', '2026-03-01'), e('tv:1', '2026-04-01'), e('tv:3', '2026-05-01', null), e('movie:4', '2026-06-01'), e('tv:5', '2026-07-01', 1, 9)]
    expect(showsInProgress(list)).toEqual(['tv:1', 'tv:2'])
    expect(showsInProgress(list, 1)).toEqual(['tv:1'])
  })
})
