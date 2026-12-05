import { describe, expect, it } from 'vitest'
import type { Entry, Media } from '../../db/db'
import { bestPosters, cardLine, defaultStatsYear, genreWord, weekdays, yearsWithEntries } from './year'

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
