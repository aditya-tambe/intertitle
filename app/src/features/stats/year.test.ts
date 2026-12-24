import { describe, expect, it } from 'vitest'
import type { Entry, Media } from '../../db/db'
import { bestPosters, busiestLine, cardLine, countryWord, defaultStatsYear, deltaLine, genreWord, runDates, weekdays, yearsWithEntries } from './year'

let n = 0
const e = (watchedOn: string, over: Partial<Entry> = {}): Entry => ({
  id: `e${++n}`,
  mediaKey: 'movie:1',
  watchedOn,
  rating: null,
  liked: false,
  rewatch: false,
  review: '',
  spoilers: false,
  tags: [],
  accession: n,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  ...over,
})
const m = (key: string, over: Partial<Media> = {}): Media => ({ key, type: 'movie', tmdbId: 1, title: key, fetchedAt: 1, posterPath: `/${key}.jpg`, ...over })

describe('your year extras', () => {
  it('opens on this year when it has entries, else the newest year that does', () => {
    expect(defaultStatsYear([e('2026-03-01')], '2026-12-05')).toBe(2026)
    expect(defaultStatsYear([e('2024-03-01'), e('2023-01-01')], '2026-12-05')).toBe(2024)
    expect(defaultStatsYear([], '2026-12-05')).toBe(2026)
    // undated imports never pick the year
    expect(defaultStatsYear([e('2026-01-01', { tags: ['letterboxd-watched'] }), e('2022-05-05')], '2026-12-05')).toBe(2022)
  })
  it('lists only years with dated entries', () => {
    expect(yearsWithEntries([e('2024-03-01'), e('2026-01-01'), e('2024-05-01', { deletedAt: 5 })])).toEqual([2026, 2024])
  })
  it('counts weekdays from dated entries', () => {
    const wd = weekdays([e('2026-12-04'), e('2026-12-04'), e('2026-12-05'), e('2026-12-06', { tags: ['letterboxd-watched'] })])
    expect(wd[5]).toBe(2) // friday
    expect(wd[6]).toBe(1)
    expect(wd[0]).toBe(0)
  })
  it('picks distinct best posters', () => {
    const media = new Map([
      ['movie:1', m('movie:1')],
      ['movie:2', m('movie:2')],
      ['tv:3', m('tv:3', { type: 'tv' })],
    ])
    const list = [e('2026-01-01', { rating: 6 }), e('2026-01-02', { mediaKey: 'movie:2', rating: 10 }), e('2026-01-03', { mediaKey: 'tv:3', rating: 9 }), e('2026-01-04', { rating: 8 })]
    expect(bestPosters(list, media, 4).map((x) => x.key)).toEqual(['movie:2', 'tv:3', 'movie:1'])
    expect(bestPosters(list, media, 4, true).map((x) => x.key)).toEqual(['movie:2', 'movie:1'])
  })
  it('words the card line', () => {
    expect(cardLine([{ name: 'Akira Kurosawa', count: 4 }, { name: 'Ozu', count: 2 }], [0, 0, 0, 0, 0, 5, 1], 10)).toBe('mostly akira kurosawa. mostly fridays.')
    expect(cardLine([{ name: 'A', count: 2 }], [1, 1, 1, 1, 1, 1, 1], 7)).toBe('all over the map.')
  })
  it('names genres like the stickers', () => {
    expect(genreWord('Science Fiction')).toBe('sci-fi')
    expect(genreWord('Sci-Fi & Fantasy')).toBe('sci-fi')
    expect(genreWord('Drama')).toBe('drama')
  })
})

describe('the extra blocks words', () => {
  it('says the hours change quietly', () => {
    expect(deltaLine(12, 2026, true)?.text).toBe('+12% on this time last year')
    expect(deltaLine(-8, 2025, false)).toEqual({ text: '−8% on 2024', spoken: '8% fewer hours than 2024' })
    expect(deltaLine(0, 2025, false)?.text).toBe('level with 2024')
    expect(deltaLine(2500, 2026, false, 4)?.text).toBe('up from 4 hours in 2025')
    expect(deltaLine(null, 2026, true)).toBeNull()
  })
  it('prints a run of dates', () => {
    expect(runDates('2026-12-11', '2026-12-15')).toBe('11–15 dec')
    expect(runDates('2026-11-29', '2026-12-02')).toBe('29 nov – 2 dec')
    expect(runDates('2025-12-30', '2026-01-02')).toBe('30 dec 2025 – 2 jan 2026')
    expect(runDates('2026-12-11', '2026-12-15', true)).toBe('11–15 dec 2026')
    expect(runDates('2026-03-04', '2026-03-04')).toBe('4 mar')
    expect(runDates(null, null)).toBe('')
  })
  it('names the busiest month, ties included', () => {
    const m = ['jan', 'feb', 'mar']
    expect(busiestLine([1, 3, 2], (i) => m[i])).toBe('feb had the most: 3.')
    expect(busiestLine([3, 3, 0], (i) => m[i])).toBe('jan and one other had the most: 3 each.')
    expect(busiestLine([0, 0, 0], (i) => m[i])).toBe('')
  })
  it('shortens country names', () => {
    expect(countryWord('United States of America')).toBe('united states')
    expect(countryWord('India')).toBe('india')
  })
})
