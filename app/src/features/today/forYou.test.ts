import { describe, expect, it } from 'vitest'
import type { MediaSummary } from '../../lib/tmdb'
import { acclaimedQuery, blendSuggestions, hiddenList, pickSeeds, settled, SETTLE_DAYS, withHidden, withoutHidden } from './forYou'

const fd = '2026-12-22'
const film = (id: number, releaseDate: string | null, extra: Partial<MediaSummary> = {}): MediaSummary => ({
  key: `movie:${id}`,
  type: 'movie',
  tmdbId: id,
  title: `Film ${id}`,
  originalTitle: `Film ${id}`,
  releaseDate,
  posterPath: `/p${id}.jpg`,
  voteAverage: 7,
  ...extra,
})
const e = (mediaKey: string, rating: number | null, watchedOn = '2026-12-01', liked = false) => ({ mediaKey, rating, liked, watchedOn, deletedAt: null })

describe('settled', () => {
  it('keeps films in cinemas out', () => {
    expect(settled({ type: 'movie', releaseDate: '2026-12-18' }, fd)).toBe(false) // last week
    expect(settled({ type: 'movie', releaseDate: '2026-09-01' }, fd)).toBe(false) // under six months
    expect(settled({ type: 'movie', releaseDate: '2026-06-01' }, fd)).toBe(true)
    expect(settled({ type: 'movie', releaseDate: '1999-03-31' }, fd)).toBe(true)
  })
  it('lets shows in once they air, and never undated or upcoming titles', () => {
    expect(settled({ type: 'tv', releaseDate: '2026-12-01' }, fd)).toBe(true)
    expect(settled({ type: 'tv', releaseDate: '2027-01-10' }, fd)).toBe(false)
    expect(settled({ type: 'movie', releaseDate: null }, fd)).toBe(false)
    expect(settled({ type: 'movie', releaseDate: '' }, fd)).toBe(false)
  })
  it('is six months by default', () => expect(SETTLE_DAYS).toBe(180))
})

describe('pickSeeds', () => {
  it('starts from what you loved, strongest first', () => {
    const s = pickSeeds([e('movie:1', 7), e('movie:2', 10), e('movie:3', 4), e('movie:4', null, '2026-12-01', true)], [], [], fd)
    expect(s.map((x) => x.key)).toEqual(['movie:2', 'movie:4', 'movie:1']) // a like adds half a star
  })
  it('counts older watches for less, and deleted ones not at all', () => {
    const s = pickSeeds([e('movie:1', 10, '2024-01-01'), e('movie:2', 8), { ...e('movie:3', 10), deletedAt: 5 }], [], [], fd)
    expect(s.map((x) => x.key)).toEqual(['movie:2', 'movie:1'])
  })
  it('fills up with onboarding picks, then the watchlist', () => {
    const s = pickSeeds([e('movie:1', 9)], ['movie:7', 'movie:1'], ['movie:9', 'movie:8'], fd)
    expect(s.map((x) => x.key)).toEqual(['movie:1', 'movie:7', 'movie:9', 'movie:8'])
  })
  it('rotates the other places day by day, keeping the two strongest', () => {
    const many = Array.from({ length: 8 }, (_, i) => e(`movie:${i + 1}`, 10 - (i % 3)))
    const a = pickSeeds(many, [], [], '2026-12-22')
    const b = pickSeeds(many, [], [], '2026-12-23')
    expect(a.slice(0, 2)).toEqual(b.slice(0, 2))
    expect(a.slice(2)).not.toEqual(b.slice(2))
    expect(pickSeeds(many, [], [], fd)).toEqual(a) // same day, same seeds
  })
  it('is empty for a new diary', () => expect(pickSeeds([], [], [], fd)).toEqual([]))
})

describe('blendSuggestions', () => {
  const seedA = { key: 'movie:100', weight: 5 }
  const seedB = { key: 'movie:200', weight: 3 }
  it('never suggests new releases, seen titles or posterless ones', () => {
    const recs = [film(1, '2026-12-18'), film(2, '2015-01-01'), film(3, '2010-01-01'), film(4, '2012-01-01', { posterPath: null })]
    const out = blendSuggestions([{ seed: seedA, recs }], [], { exclude: new Set(['movie:3']), today: fd })
    expect(out.map((s) => s.key)).toEqual(['movie:2'])
    expect(out[0].because).toBe('movie:100')
  })
  it('ranks titles that several loved films point to first, and names the seed that counted most', () => {
    const shared = film(9, '2001-01-01')
    const out = blendSuggestions(
      [
        { seed: seedA, recs: [film(1, '2000-01-01'), film(2, '2000-01-01'), shared] },
        { seed: seedB, recs: [shared] },
      ],
      [],
      { exclude: new Set(), today: fd },
    )
    expect(out[0].key).toBe('movie:9')
    expect(out[0].because).toBe('movie:100') // third in A's list (weight 5) beats first in B's (weight 3)
  })
  it('fills up with well-loved films, without repeats', () => {
    const out = blendSuggestions([{ seed: seedA, recs: [film(1, '2000-01-01')] }], [film(1, '2000-01-01'), film(5, '1994-01-01'), film(6, '2026-12-01')], { exclude: new Set(), today: fd })
    expect(out.map((s) => [s.key, s.because])).toEqual([
      ['movie:1', 'movie:100'],
      ['movie:5', null],
    ])
  })
  it('stops at max', () => {
    const recs = Array.from({ length: 20 }, (_, i) => film(i + 1, '2000-01-01'))
    expect(blendSuggestions([{ seed: seedA, recs }], [], { exclude: new Set(), today: fd, max: 5 })).toHaveLength(5)
  })
})

describe('acclaimedQuery', () => {
  it('asks for well-loved films out at least six months, a different page each day', () => {
    const q = acclaimedQuery(fd)
    expect(q['primary_release_date.lte']).toBe('2026-06-25')
    expect(q['vote_count.gte']).toBe(3000)
    expect(acclaimedQuery('2026-12-23').page).not.toBe(q.page)
  })
})

describe('not for me', () => {
  it('keeps media keys only, adds at the end without doubles, caps, and removes', () => {
    expect(hiddenList(['movie:1', 'nope', 3, 'tv:2'])).toEqual(['movie:1', 'tv:2'])
    expect(hiddenList(undefined)).toEqual([])
    expect(withHidden(['movie:1', 'movie:2'], 'movie:1')).toEqual(['movie:2', 'movie:1'])
    expect(withHidden(['movie:1', 'movie:2'], 'movie:3', 2)).toEqual(['movie:2', 'movie:3'])
    expect(withoutHidden(['movie:1', 'movie:2'], 'movie:1')).toEqual(['movie:2'])
  })
  it('a turned-down title never comes back as a suggestion', () => {
    const out = blendSuggestions([{ seed: { key: 'movie:9', weight: 4 }, recs: [film(1, '2001-01-01'), film(2, '2001-01-01')] }], [film(3, '2001-01-01')], { exclude: new Set(['movie:1', 'movie:3']), today: '2026-12-23' })
    expect(out.map((x) => x.key)).toEqual(['movie:2'])
  })
})
