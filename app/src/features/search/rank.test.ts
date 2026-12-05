import { describe, expect, it } from 'vitest'
import { diaryPeople, earnsTop, localMatch, nameHit, parseQuery, passes, peopleIndex, pushRecent, rerank, tmdbPeople, type Rankable } from './rank'

const h = (key: string, title: string, year: number, popularity: number, voteCount: number, extra: Partial<Rankable> = {}): Rankable => ({
  key,
  type: key.startsWith('tv:') ? 'tv' : 'movie',
  title,
  originalTitle: title,
  year,
  popularity,
  voteCount,
  voteAverage: voteCount ? 7 : 0,
  genreIds: [],
  ...extra,
})

// what TMDB's multi search returns for "dune" (Dec 2026), in its order
const DUNE = [
  h('movie:438631', 'Dune', 2021, 58.8, 16122),
  h('movie:1170608', 'Dune: Part Three', 2026, 96.9, 0),
  h('tv:90228', 'Dune: Prophecy', 2024, 25, 697),
  h('movie:693134', 'Dune: Part Two', 2024, 68.3, 9130),
  h('movie:841', 'Dune', 1984, 15.5, 3657),
  h('movie:697620', 'Dune', 2020, 0.5, 37),
]
const ctx = (q: string, mine: string[] = []) => ({ q: parseQuery(q, 2026), mine: new Set(mine) })

describe('parseQuery', () => {
  it('reads a trailing year as a hint', () => {
    expect(parseQuery('dune 2021', 2026)).toEqual({ full: 'dune 2021', text: 'dune', year: 2021 })
    expect(parseQuery('  dune   (1984) ', 2026)).toEqual({ full: 'dune (1984)', text: 'dune', year: 1984 })
  })
  it('leaves bare years and far-future numbers alone', () => {
    expect(parseQuery('1917', 2026).year).toBeUndefined()
    expect(parseQuery('blade runner 2049', 2026).year).toBeUndefined()
  })
})

describe('rerank', () => {
  it('finds the film you mean, not the unreleased sequel', () => {
    const r = rerank(DUNE, ctx('dune'))
    expect(r[0].key).toBe('movie:438631')
    expect(r.findIndex((x) => x.key === 'movie:1170608')).toBeGreaterThan(3)
  })
  it('a year hint pins the year', () => {
    expect(rerank(DUNE, ctx('dune 1984'))[0].key).toBe('movie:841')
    expect(rerank(DUNE, ctx('dune 2021'))[0].key).toBe('movie:438631')
  })
  it('a title with a year in it is still a title', () => {
    const list = [h('movie:1', 'Wonder Woman', 2017, 30, 20000), h('movie:464052', 'Wonder Woman 1984', 2020, 20, 9000)]
    expect(rerank(list, ctx('wonder woman 1984'))[0].key).toBe('movie:464052')
  })
  it('yours rank up; widely seen exact matches beat obscure ones', () => {
    expect(rerank(DUNE, ctx('dune', ['movie:693134']))[0].key).toBe('movie:693134')
    const her = [h('movie:152601', 'Her', 2013, 15, 15920), h('tv:46101', 'Her Own Destiny', 2004, 40, 27)]
    expect(rerank(her, ctx('her'))[0].key).toBe('movie:152601')
  })
  it('dedupes by key', () => {
    expect(rerank([...DUNE, ...DUNE], ctx('dune'))).toHaveLength(DUNE.length)
  })
})

describe('earnsTop', () => {
  it('credible title matches and your own titles earn the card', () => {
    expect(earnsTop(DUNE[0], ctx('dune'))).toBe(true)
    expect(earnsTop(DUNE[5], ctx('dune'))).toBe(false)
    expect(earnsTop(DUNE[5], ctx('dune', ['movie:697620']))).toBe(true)
    expect(earnsTop(h('movie:9', 'Something Else', 2000, 50, 9000), ctx('dune'))).toBe(false)
  })
})

describe('people', () => {
  const idx = peopleIndex([
    { key: 'movie:27205', directors: ['Christopher Nolan'], cast: [{ name: 'Leonardo DiCaprio' }] },
    { key: 'movie:157336', directors: ['Christopher Nolan'], cast: [{ name: 'Matthew McConaughey' }] },
    { key: 'movie:1', directors: ['Nolan Someone'], cast: [] },
  ])
  it('matches any word of a name', () => {
    expect(nameHit('Christopher Nolan', 'nol')).toBe(true)
    expect(nameHit('Christopher Nolan', 'christopher no')).toBe(true)
    expect(nameHit('Christopher Nolan', 'olan')).toBe(false)
  })
  it('your most-present people come first', () => {
    const p = diaryPeople(idx, 'nolan')
    expect(p.map((x) => x.name)).toEqual(['Christopher Nolan', 'Nolan Someone'])
    expect(p[0].dir.size).toBe(2)
    expect(diaryPeople(idx, 'no')).toEqual([])
  })
  it('TMDB people need popularity 5', () => {
    expect(tmdbPeople([{ name: 'Christopher Nolan', popularity: 9 }, { name: 'Jonathan Nolan', popularity: 2.2 }], 'nolan').map((p) => p.name)).toEqual(['Christopher Nolan'])
  })
})

describe('filters', () => {
  it('type, decade and genre (shows use their own genre ids)', () => {
    const f = { type: 'all' as const, decade: null, genre: null }
    const film = h('movie:1', 'X', 1984, 1, 1, { genreIds: [878] })
    const show = h('tv:2', 'Y', 2019, 1, 1, { genreIds: [10765] })
    expect(passes(film, { ...f, type: 'tv' })).toBe(false)
    expect(passes(film, { ...f, decade: 1980 })).toBe(true)
    expect(passes(film, { ...f, decade: 1990 })).toBe(false)
    expect(passes(film, { ...f, genre: 878 })).toBe(true)
    expect(passes(show, { ...f, genre: 878 })).toBe(true)
    expect(passes(show, { ...f, genre: 18 })).toBe(false)
  })
})

describe('localMatch', () => {
  it('titles, then people', () => {
    const m = { title: 'Inception', year: 2010, directors: ['Christopher Nolan'] }
    expect(localMatch(m, parseQuery('incep'))).toBe(35)
    expect(localMatch(m, parseQuery('nolan'))).toBe(5)
    expect(localMatch(m, parseQuery('dune'))).toBe(0)
  })
})

describe('pushRecent', () => {
  it('dedupes and caps', () => {
    expect(pushRecent(['Dune', 'her'], 'dune')).toEqual(['dune', 'her'])
    expect(pushRecent([], 'x')).toEqual([])
    expect(pushRecent(Array.from({ length: 8 }, (_, i) => `q${i}`), 'new')).toHaveLength(8)
  })
})
