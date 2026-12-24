import { describe, expect, it } from 'vitest'
import type { Entry, Media } from '../../db/db'
import {
  busiestMonth,
  computeStats,
  decadeLabel,
  decades,
  entriesIn,
  entryMinutes,
  filmGenres,
  longestStreak,
  parseStatsYear,
  perMonth,
  perYear,
  ratingHistogram,
  statYears,
  topCountries,
  topLanguages,
  topShows,
  hoursChange,
  languageName,
  entryEpisodes,
  topDirectors,
  topFilms,
  topGenres,
  totals,
  weekdayIndex,
  yearCalendar,
} from './compute'

let n = 0
function entry(mediaKey: string, watchedOn: string, extra: Partial<Entry> = {}): Entry {
  n++
  return {
    id: `e${n}`,
    mediaKey,
    watchedOn,
    rating: null,
    liked: false,
    rewatch: false,
    review: '',
    spoilers: false,
    tags: [],
    accession: n,
    createdAt: n,
    updatedAt: n,
    deletedAt: null,
    season: null,
    episode: null,
    ...extra,
  }
}

function film(id: number, o: Partial<Media> = {}): Media {
  return { key: `movie:${id}`, type: 'movie', tmdbId: id, title: `Film ${id}`, fetchedAt: 0, ...o }
}

const media = new Map<string, Media>(
  [
    film(1, { title: 'Ugetsu', year: 1953, runtime: 97, directors: ['Kenji Mizoguchi'], genres: ['Drama', 'Fantasy'], countries: ['Japan'] }),
    film(2, { title: 'Tokyo Story', year: 1953, runtime: 136, directors: ['Yasujirō Ozu'], genres: ['Drama'], countries: ['Japan'] }),
    film(3, { title: 'Yi Yi', year: 2000, runtime: 173, directors: ['Edward Yang'], genres: ['Drama'], countries: ['Taiwan', 'Japan'] }),
    film(4, { title: 'Late Spring', year: 1949, runtime: 108, directors: ['Yasujirō Ozu'], genres: ['Drama'], countries: ['Japan'] }),
    {
      key: 'tv:10',
      type: 'tv',
      tmdbId: 10,
      title: 'Severance',
      year: 2022,
      runtime: 50,
      directors: ['Dan Erickson'],
      genres: ['Drama', 'Mystery'],
      countries: ['United States of America'],
      numberOfEpisodes: 19,
      seasons: [
        { number: 1, name: 'Season 1', episodeCount: 9, episodes: [{ number: 1, name: 'Good News About Hell', airDate: null, runtime: 57 }] },
        { number: 2, name: 'Season 2', episodeCount: 10 },
      ],
      fetchedAt: 0,
    } satisfies Media,
  ].map((m) => [m.key, m]),
)

const E = [
  entry('movie:1', '2026-01-03', { rating: 10, liked: true }),
  entry('movie:2', '2026-01-04', { rating: 9 }),
  entry('movie:2', '2026-01-05', { rating: 8, rewatch: true }),
  entry('movie:3', '2026-03-10', { rating: 7, review: 'A whole life.' }),
  entry('movie:4', '2025-12-31', { rating: 8 }),
  entry('tv:10', '2026-03-11', { season: 1, episode: 1, rating: 9 }),
  entry('tv:10', '2026-03-12', { season: 1, episode: 2 }),
  entry('tv:10', '2026-04-01', { season: 2 }),
  entry('movie:3', '2026-05-01', { deletedAt: 5 }),
]

describe('years', () => {
  it('filters by year and ignores deleted entries', () => {
    expect(entriesIn(E, 2026)).toHaveLength(7)
    expect(entriesIn(E, 2025)).toHaveLength(1)
    expect(entriesIn(E, 'all')).toHaveLength(8)
  })
  it('lists years newest first, with the current year', () => {
    expect(statYears(E, '2027-02-01')).toEqual([2027, 2026, 2025])
    expect(statYears([], '2026-11-30')).toEqual([2026])
  })
  it('parses the year param', () => {
    expect(parseStatsYear('all')).toBe('all')
    expect(parseStatsYear('2026')).toBe(2026)
    expect(parseStatsYear('26')).toBeNull()
    expect(parseStatsYear('abcd')).toBeNull()
    expect(parseStatsYear(undefined)).toBeNull()
  })
})

describe('runtime', () => {
  it('counts films, episodes, seasons and whole shows', () => {
    expect(entryMinutes(E[0], media.get('movie:1'))).toBe(97)
    // S1E1 has its own runtime; S1E2 falls back to the show's episode runtime.
    expect(entryMinutes(E[5], media.get('tv:10'))).toBe(57)
    expect(entryMinutes(E[6], media.get('tv:10'))).toBe(50)
    // Season 2: 10 episodes × 50.
    expect(entryMinutes(E[7], media.get('tv:10'))).toBe(500)
    // Whole show: 19 × 50.
    expect(entryMinutes(entry('tv:10', '2026-06-01'), media.get('tv:10'))).toBe(950)
    expect(entryMinutes(E[0], undefined)).toBe(0)
  })
})

describe('totals', () => {
  it('totals films, shows, episodes, hours, rewatches and average', () => {
    const t = totals(entriesIn(E, 2026), media)
    expect(t.logs).toBe(7)
    expect(t.filmLogs).toBe(4)
    expect(t.films).toBe(3)
    expect(t.shows).toBe(1)
    expect(t.episodes).toBe(2)
    expect(t.seasons).toBe(1)
    expect(t.minutes).toBe(97 + 136 + 136 + 173 + 57 + 50 + 500)
    expect(t.hours).toBe(Math.round(1149 / 60))
    expect(t.filmMinutes).toBe(97 + 136 + 136 + 173)
    expect(t.rewatches).toBe(1)
    expect(t.rewatchShare).toBeCloseTo(1 / 7)
    expect(t.average).toBe(8.6)
    expect(t.rated).toBe(5)
    expect(t.liked).toBe(1)
    expect(t.reviews).toBe(1)
    expect(t.directors).toBe(3)
    expect(t.countries).toBe(3)
    expect(t.activeDays).toBe(7)
  })
  it('is all zeros when empty', () => {
    const t = totals([], media)
    expect(t.logs).toBe(0)
    expect(t.rewatchShare).toBe(0)
    expect(t.average).toBeNull()
  })
})

describe('histogram', () => {
  it('bins half stars', () => {
    const h = ratingHistogram(E)
    expect(h).toHaveLength(10)
    expect(h[9]).toBe(1) // one 5★
    expect(h[8]).toBe(2) // two 4½
    expect(h[7]).toBe(2)
    expect(h[6]).toBe(1)
    expect(h.reduce((a, b) => a + b, 0)).toBe(6)
  })
})

describe('calendar', () => {
  it('lays out 2026 with a Sunday or Monday week start', () => {
    // 1 Jan 2026 is a Thursday.
    expect(weekdayIndex('2026-01-01', 'sun')).toBe(4)
    expect(weekdayIndex('2026-01-01', 'mon')).toBe(3)
    const c = yearCalendar(E, 2026, { now: '2026-11-30' })
    expect(c.days).toHaveLength(365)
    expect(c.offset).toBe(4)
    expect(c.columns).toBe(53)
    expect(c.monthColumns).toHaveLength(12)
    expect(c.monthColumns[0]).toBe(0)
    expect(c.monthColumns[1]).toBe(Math.floor((4 + 31) / 7))
  })
  it('marks watched, rewatch-only and 5-star days', () => {
    const c = yearCalendar(E, 2026, { now: '2026-11-30' })
    const day = (d: string) => c.days.find((x) => x.date === d)!
    expect(day('2026-01-03').kind).toBe('five')
    expect(day('2026-01-04').kind).toBe('watched')
    expect(day('2026-01-05').kind).toBe('rewatch')
    expect(day('2026-01-06').kind).toBe('none')
    expect(day('2026-05-01').kind).toBe('none') // deleted
    expect(day('2026-12-01').future).toBe(true)
    expect(c.watchedDays).toBe(7)
    expect(c.fiveStarDays).toBe(1)
  })
  it('handles leap years that need a 54th column', () => {
    // 2028 is a leap year starting on a Saturday: 6 + 366 = 372 cells.
    const c = yearCalendar([], 2028, { weekStart: 'sun', now: '2026-01-01' })
    expect(c.days).toHaveLength(366)
    expect(c.columns).toBe(54)
  })
})

describe('per month / per year', () => {
  it('counts months', () => {
    const m = perMonth(E, 2026)
    expect(m).toEqual([3, 0, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(busiestMonth(m)).toBe(0)
    expect(busiestMonth(Array(12).fill(0))).toBe(-1)
  })
  it('counts years without gaps', () => {
    const y = perYear([...E, entry('movie:1', '2023-02-02')])
    expect(y).toEqual([
      { year: 2023, count: 1 },
      { year: 2024, count: 0 },
      { year: 2025, count: 1 },
      { year: 2026, count: 7 },
    ])
    expect(perYear([])).toEqual([])
  })
})

describe('leaders', () => {
  it('ranks directors by distinct films (films only)', () => {
    const d = topDirectors(E, media)
    expect(d[0]).toEqual({ name: 'Yasujirō Ozu', count: 2 })
    expect(d.map((x) => x.name)).not.toContain('Dan Erickson')
    expect(d).toHaveLength(3)
  })
  it('ranks genres and countries by distinct titles', () => {
    expect(topGenres(E, media)[0]).toEqual({ name: 'Drama', count: 5 })
    expect(topCountries(E, media)[0]).toEqual({ name: 'Japan', count: 4 })
    expect(topGenres(E, media, 1)).toHaveLength(1)
  })
  it("counts a show's paired genres under the film words, once per title", () => {
    expect(filmGenres(['Action & Adventure', 'Action', 'Sci-Fi & Fantasy', 'War & Politics'])).toEqual(['Action', 'Adventure', 'Science Fiction', 'Fantasy', 'War'])
    expect(filmGenres(undefined)).toEqual([])
    const m = new Map<string, Media>([
      ['movie:1', film(1, { genres: ['Action', 'Adventure'] })],
      ['tv:2', { ...film(2, { genres: ['Action & Adventure', 'Drama'] }), key: 'tv:2', type: 'tv' }],
    ])
    const g = topGenres([entry('movie:1', '2026-01-01'), entry('tv:2', '2026-01-02')], m)
    expect(g).toEqual([
      { name: 'Action', count: 2 },
      { name: 'Adventure', count: 2 },
      { name: 'Drama', count: 1 },
    ])
  })
  it('groups decades', () => {
    expect(decades(E, media)).toEqual([
      { decade: 1940, label: '40s', count: 1 },
      { decade: 1950, label: '50s', count: 2 },
      { decade: 2000, label: '00s', count: 1 },
      { decade: 2020, label: '20s', count: 1 },
    ])
    expect(decadeLabel(1920)).toBe('1920s')
    expect(decadeLabel(2030)).toBe('2030s')
  })
})

describe('streak', () => {
  it('finds the longest run of days', () => {
    // Two 3-day runs (3–5 Jan, 10–12 Mar): the later one wins the tie.
    expect(longestStreak(E)).toEqual({ days: 3, start: '2026-03-10', end: '2026-03-12' })
    // Filling 1–2 Jan joins 31 Dec → 5 Jan across the new year: 6 days.
    const more = [...E, entry('movie:1', '2026-01-01'), entry('movie:2', '2026-01-02'), entry('movie:2', '2026-01-02')]
    expect(longestStreak(more)).toEqual({ days: 6, start: '2025-12-31', end: '2026-01-05' })
    expect(longestStreak([])).toEqual({ days: 0, start: null, end: null })
  })
})

describe('top films', () => {
  it('ranks by best rating, then liked', () => {
    const t = topFilms(entriesIn(E, 2026), media, 5)
    expect(t.map((x) => x.mediaKey)).toEqual(['movie:1', 'movie:2', 'movie:3'])
    expect(t[1].rating).toBe(9)
    expect(t[1].watches).toBe(2)
  })
  it('falls back to shows when no film was logged', () => {
    const t = topFilms([entry('tv:10', '2026-03-11')], media)
    expect(t[0].mediaKey).toBe('tv:10')
  })
})

describe('computeStats', () => {
  it('summarises a year', () => {
    const s = computeStats(E, media, 2026, { now: '2026-11-30' })
    expect(s.totals.logs).toBe(7)
    expect(s.calendar?.year).toBe(2026)
    expect(s.months).toHaveLength(12)
    expect(s.years).toBeNull()
    expect(s.previousHours).toBe(Math.round(108 / 60))
    expect(s.since).toBe(2025)
    expect(s.archive).toBe(8)
  })
  it('summarises all time', () => {
    const s = computeStats(E, media, 'all')
    expect(s.totals.logs).toBe(8)
    expect(s.calendar).toBeNull()
    expect(s.months).toBeNull()
    expect(s.years).toEqual([
      { year: 2025, count: 1 },
      { year: 2026, count: 7 },
    ])
    expect(s.previousHours).toBeNull()
  })
  it('skips malformed dates instead of throwing', () => {
    const s = computeStats([...E, entry('movie:1', 'not-a-date')], media, 'all')
    expect(s.totals.logs).toBe(8)
  })
})

describe('undated Letterboxd imports', () => {
  it('count all-time but never on the calendar, months, streaks or a single year', () => {
    const bulk = Array.from({ length: 30 }, (_, i) => entry(`movie:${900 + i}`, '2021-05-01', { tags: ['letterboxd-watched'] }))
    const real = [entry('movie:1', '2021-05-01'), entry('movie:2', '2021-05-02')]
    const all = [...bulk, ...real]
    expect(computeStats(all, new Map(), 'all').totals.logs).toBe(32)
    const y = computeStats(all, new Map(), 2021)
    expect(y.totals.logs).toBe(2)
    expect(y.calendar?.days.find((d) => d.date === '2021-05-01')?.count).toBe(1)
    expect(y.months?.[4]).toBe(2)
    expect(longestStreak(all).days).toBe(2)
    expect(totals(all, new Map()).activeDays).toBe(2)
  })
})

describe('languages', () => {
  it('names TMDB codes in English, with its odd ones', () => {
    expect(languageName('hi')).toBe('Hindi')
    expect(languageName('ml')).toBe('Malayalam')
    expect(languageName('ta')).toBe('Tamil')
    expect(languageName('cn')).toBe('Cantonese')
    expect(languageName('xx')).toBeNull()
    expect(languageName('')).toBeNull()
  })
  it('counts each title once, by its original language, else its first spoken one', () => {
    const m = new Map<string, Media>([
      ['movie:1', film(1, { originalLanguage: 'ml', languages: ['Malayalam', 'English'] })],
      ['movie:2', film(2, { originalLanguage: 'ml' })],
      ['movie:3', film(3, { originalLanguage: 'hi' })],
      ['movie:4', film(4, { languages: ['Tamil'] })],
      ['movie:5', film(5, { originalLanguage: 'xx' })],
    ])
    const list = [entry('movie:1', '2026-01-01'), entry('movie:1', '2026-02-01'), entry('movie:2', '2026-01-02'), entry('movie:3', '2026-01-03'), entry('movie:4', '2026-01-04'), entry('movie:5', '2026-01-05')]
    expect(topLanguages(list, m)).toEqual([
      { name: 'Malayalam', count: 2 },
      { name: 'Hindi', count: 1 },
      { name: 'Tamil', count: 1 },
    ])
  })
})

describe('tv', () => {
  it('counts episodes a season or show entry stands for', () => {
    const sev = media.get('tv:10')
    expect(entryEpisodes(entry('tv:10', '2026-01-01', { season: 1, episode: 3 }), sev)).toBe(1)
    expect(entryEpisodes(entry('tv:10', '2026-01-01', { season: 2 }), sev)).toBe(10)
    expect(entryEpisodes(entry('tv:10', '2026-01-01'), sev)).toBe(19)
    expect(entryEpisodes(entry('tv:10', '2026-01-01', { season: 2 }), undefined)).toBe(0)
  })
  it('ranks shows and totals their episodes and hours', () => {
    const shows = topShows(entriesIn(E, 2026), media)
    expect(shows).toEqual([{ mediaKey: 'tv:10', episodes: 12, minutes: 57 + 50 + 500, logs: 3 }])
    const s = computeStats(E, media, 2026, { now: '2026-11-30' })
    expect(s.tv).toEqual({ episodes: 12, hours: Math.round(607 / 60) })
    expect(computeStats([E[0]], media, 2026).tv).toEqual({ episodes: 0, hours: 0 })
  })
})

describe('hours against last year', () => {
  it('compares a running year with last year up to the same date', () => {
    // 2025's only film is on 31 Dec: nothing to compare with on 30 Nov, the whole of it once 2026 is over
    expect(computeStats(E, media, 2026, { now: '2026-11-30' }).compareHours).toBeNull()
    expect(computeStats(E, media, 2026, { now: '2027-01-10' }).compareHours).toBe(Math.round(108 / 60))
    expect(computeStats(E, media, 'all').compareHours).toBeNull()
  })
  it('works out the change as a whole percentage', () => {
    expect(hoursChange(112, 100)).toBe(12)
    expect(hoursChange(50, 100)).toBe(-50)
    expect(hoursChange(10, null)).toBeNull()
    expect(hoursChange(10, 0)).toBeNull()
  })
})
