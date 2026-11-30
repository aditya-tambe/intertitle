import { describe, expect, it } from 'vitest'
import {
  dateProblem,
  defaultUnit,
  entriesForUnit,
  nextEpisode,
  nextInSeason,
  pickTonight,
  pushRecent,
  safeWatchedOn,
  searchLocal,
  unitFields,
  unitFrom,
  watchedEpisodes,
} from './logic'

type E = { season: number | null; episode: number | null; deletedAt: number | null }
const ep = (season: number, episode: number, deletedAt: number | null = null): E => ({ season, episode, deletedAt })
const season = (season: number): E => ({ season, episode: null, deletedAt: null })
const whole: E = { season: null, episode: null, deletedAt: null }

const seasons = [
  { number: 1, episodeCount: 9 },
  { number: 2, episodeCount: 10 },
]

describe('nextEpisode', () => {
  it('starts at S1·E1 when nothing is logged', () => {
    expect(nextEpisode(seasons, [])).toEqual({ season: 1, episode: 1 })
  })

  it('continues after the furthest episode, not the first gap', () => {
    expect(nextEpisode(seasons, [ep(1, 1)])).toEqual({ season: 1, episode: 2 })
    expect(nextEpisode(seasons, [ep(1, 1), ep(1, 4)])).toEqual({ season: 1, episode: 5 })
    expect(nextEpisode(seasons, [ep(1, 4), ep(1, 1)])).toEqual({ season: 1, episode: 5 })
  })

  it('rolls over to the next season after a finale', () => {
    expect(nextEpisode(seasons, [ep(1, 9)])).toEqual({ season: 2, episode: 1 })
  })

  it('counts a season entry as every episode of that season', () => {
    expect(nextEpisode(seasons, [season(1)])).toEqual({ season: 2, episode: 1 })
  })

  it('returns null when caught up', () => {
    expect(nextEpisode(seasons, [ep(2, 10)])).toBeNull()
    expect(nextEpisode(seasons, [season(2)])).toBeNull()
  })

  it('ignores deleted entries and whole-show entries', () => {
    expect(nextEpisode(seasons, [ep(1, 5, 123)])).toEqual({ season: 1, episode: 1 })
    expect(nextEpisode(seasons, [whole])).toEqual({ season: 1, episode: 1 })
  })

  it('skips specials (season 0) and empty seasons', () => {
    const list = [
      { number: 0, episodeCount: 3 },
      { number: 1, episodeCount: 0 },
      { number: 2, episodeCount: 6 },
    ]
    expect(nextEpisode(list, [])).toEqual({ season: 2, episode: 1 })
  })

  it('uses the loaded episode list when it is longer than the count', () => {
    const list = [{ number: 1, episodeCount: 2, episodes: [1, 2, 3].map((n) => ({ number: n, name: `E${n}`, airDate: null, runtime: null })) }]
    expect(nextEpisode(list, [ep(1, 2)])).toEqual({ season: 1, episode: 3 })
  })

  it('does not offer an episode that has not aired yet', () => {
    const list = [
      {
        number: 1,
        episodeCount: 2,
        episodes: [
          { number: 1, name: 'Pilot', airDate: '2026-11-01', runtime: 50 },
          { number: 2, name: 'Next', airDate: '2026-12-10', runtime: 50 },
        ],
      },
    ]
    expect(nextEpisode(list, [ep(1, 1)], '2026-11-30')).toBeNull()
    expect(nextEpisode(list, [ep(1, 1)], '2026-12-10')).toEqual({ season: 1, episode: 2 })
  })

  it('returns null without season data', () => {
    expect(nextEpisode(undefined, [])).toBeNull()
    expect(nextEpisode([], [ep(1, 1)])).toBeNull()
  })
})

describe('units', () => {
  it('round-trips entry fields', () => {
    expect(unitFields(unitFrom(null, null))).toEqual({ season: null, episode: null })
    expect(unitFields(unitFrom(2, null))).toEqual({ season: 2, episode: null })
    expect(unitFields(unitFrom(2, 3))).toEqual({ season: 2, episode: 3 })
  })

  it('defaults films to the whole thing and shows to the next episode', () => {
    expect(defaultUnit({ type: 'movie' }, [])).toEqual({ kind: 'show' })
    expect(defaultUnit({ type: 'tv', seasons: seasons.map((s) => ({ ...s, name: '' })) }, [ep(1, 3)])).toEqual({ kind: 'episode', season: 1, episode: 4 })
    expect(defaultUnit({ type: 'tv', seasons: [] }, [])).toEqual({ kind: 'show' })
  })

  it('finds entries for exactly one unit', () => {
    const list = [ep(1, 1), ep(1, 2), season(1), whole, ep(1, 1, 5)]
    expect(entriesForUnit(list, { kind: 'episode', season: 1, episode: 1 })).toHaveLength(1)
    expect(entriesForUnit(list, { kind: 'season', season: 1 })).toHaveLength(1)
    expect(entriesForUnit(list, { kind: 'show' })).toHaveLength(1)
  })

  it('picks the next episode inside a chosen season', () => {
    expect(nextInSeason({ number: 2, episodeCount: 10 }, [])).toBe(1)
    expect(nextInSeason({ number: 2, episodeCount: 10 }, [ep(2, 4), ep(1, 9)])).toBe(5)
    expect(nextInSeason({ number: 2, episodeCount: 10 }, [ep(2, 10)])).toBe(1)
    expect(nextInSeason({ number: 1, episodeCount: 9 }, [season(1)])).toBe(1)
  })

  it('marks watched episodes per season', () => {
    const w = watchedEpisodes(seasons, [ep(2, 3), season(1)])
    expect(w.get(1)?.size).toBe(9)
    expect([...(w.get(2) ?? [])]).toEqual([3])
  })
})

describe('watched date validation', () => {
  const now = '2026-11-30'
  it('accepts today and past dates', () => {
    expect(dateProblem('2026-11-30', now)).toBeNull()
    expect(dateProblem('2026-11-29', now)).toBeNull()
    expect(dateProblem('1957-01-15', now)).toBeNull()
  })
  it('rejects the future', () => {
    expect(dateProblem('2026-12-01', now)).toBe('future')
    expect(dateProblem('2027-01-01', now)).toBe('future')
  })
  it('rejects malformed and impossible dates', () => {
    expect(dateProblem('', now)).toBe('invalid')
    expect(dateProblem('2026-02-30', now)).toBe('invalid')
    expect(dateProblem('30/11/2026', now)).toBe('invalid')
    expect(dateProblem('2026-13-01', now)).toBe('invalid')
  })
  it('rejects dates before cinema existed', () => {
    expect(dateProblem('1890-05-01', now)).toBe('too-early')
  })
  it('falls back to today when unsafe', () => {
    expect(safeWatchedOn('2026-12-24', now)).toBe(now)
    expect(safeWatchedOn(undefined, now)).toBe(now)
    expect(safeWatchedOn('2026-11-02', now)).toBe('2026-11-02')
  })
})

describe('pickTonight', () => {
  const items = [
    { key: 'movie:1', runtime: 190, addedAt: 1 },
    { key: 'movie:2', runtime: 80, addedAt: 2 },
    { key: 'movie:3', runtime: 120, addedAt: 3 },
  ]
  it('is stable for a day', () => {
    const a = pickTonight(items, new Date(2026, 10, 30, 10))
    const b = pickTonight(items, new Date(2026, 10, 30, 15))
    expect(a?.key).toBe(b?.key)
  })
  it('prefers short films late at night', () => {
    const late = pickTonight(items, new Date(2026, 10, 30, 23))
    expect(late?.runtime).toBeLessThan(190)
  })
  it('handles an empty watchlist', () => {
    expect(pickTonight([], new Date())).toBeNull()
  })
})

describe('searchLocal', () => {
  const list = [
    { key: 'movie:1', title: 'Cléo from 5 to 7', originalTitle: 'Cléo de 5 à 7', directors: ['Agnès Varda'], year: 1962 },
    { key: 'movie:2', title: 'Tokyo Story', originalTitle: '東京物語', directors: ['Yasujirō Ozu'], year: 1953 },
    { key: 'movie:3', title: 'Throne of Blood', originalTitle: '蜘蛛巣城', directors: ['Akira Kurosawa'], year: 1957 },
  ]
  it('is diacritic- and case-insensitive', () => {
    expect(searchLocal(list, 'cleo').map((m) => m.key)).toEqual(['movie:1'])
  })
  it('matches director, original script and year', () => {
    expect(searchLocal(list, 'ozu').map((m) => m.key)).toEqual(['movie:2'])
    expect(searchLocal(list, '蜘蛛').map((m) => m.key)).toEqual(['movie:3'])
    expect(searchLocal(list, 'kurosawa 1957').map((m) => m.key)).toEqual(['movie:3'])
  })
  it('returns nothing for an empty query', () => {
    expect(searchLocal(list, '  ')).toEqual([])
  })
})

describe('pushRecent', () => {
  it('dedupes, trims and caps', () => {
    expect(pushRecent(['ugetsu', 'Ozu'], ' ozu ')).toEqual(['ozu', 'ugetsu'])
    expect(pushRecent([], 'a')).toEqual([])
    const many = Array.from({ length: 12 }, (_, i) => `q${i}`)
    expect(pushRecent(many, 'new')).toHaveLength(10)
  })
})
