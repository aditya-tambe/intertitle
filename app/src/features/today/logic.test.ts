import { describe, expect, it } from 'vitest'
import { cardMeta, dateLine, dayCounts, deckOrder, fmtDay, fmtRuntime, heroQuip, metaFor, monthLine, nextCandidate, resolveTonight, stubEntry, tonightQuip, weekNo } from './logic'

const fd = '2026-12-05'
const start = new Date(2026, 11, 5, 4).getTime()

describe('formatting', () => {
  it('runtime, meta, card meta', () => {
    expect(fmtRuntime(136)).toBe('2h 16m')
    expect(fmtRuntime(120)).toBe('2h')
    expect(fmtRuntime(48)).toBe('48m')
    expect(fmtRuntime(null)).toBe('')
    expect(metaFor({ type: 'movie', year: 1999, runtime: 136, directors: ['Lana Wachowski'] })).toBe('1999 · 2h 16m · Lana Wachowski')
    expect(metaFor({ type: 'tv', year: 2019, numberOfSeasons: 3 })).toBe('2019 · 3 seasons')
    expect(metaFor({ type: 'tv', year: 2019 })).toBe('2019 · series')
    expect(cardMeta({ type: 'tv', year: 2022 })).toBe('2022 · series')
    expect(cardMeta({ type: 'movie', year: 2023, directors: ['Celine Song'] })).toBe('2023 · Celine Song')
  })
  it('dates', () => {
    expect(weekNo(new Date(2026, 11, 5))).toBe(49)
    expect(weekNo(new Date(2027, 0, 1))).toBe(53)
    expect(dateLine(new Date(2026, 11, 5))).toBe('saturday · 5 december · week 49')
    expect(fmtDay('2026-12-05', fd)).toBe('today')
    expect(fmtDay('2026-12-04', fd)).toBe('yesterday')
    expect(fmtDay('2026-12-01', fd)).toBe('tue 1 dec')
  })
})

describe('the numbers', () => {
  const es = [
    { watchedOn: '2026-12-04', createdAt: start - 1000 },
    { watchedOn: '2026-12-04', createdAt: start - 2000 },
    { watchedOn: '2026-11-30', createdAt: start - 9e8 },
    { watchedOn: '2026-11-20', createdAt: start - 9e9 },
  ]
  it('counts the week, last night and today', () => {
    expect(dayCounts(es, fd, start)).toEqual({ week: 3, lastNight: 2, today: 0 })
    expect(dayCounts([...es, { watchedOn: fd, createdAt: start + 10 }], fd, start)).toEqual({ week: 4, lastNight: 2, today: 1 })
  })
  it('hero line', () => {
    expect(heroQuip({ week: 3, lastNight: 2, today: 0 })).toBe('3 this week, 2 last night.')
    expect(heroQuip({ week: 3, lastNight: 0, today: 1 })).toBe('3 this week, one of them today.')
    expect(heroQuip({ week: 2, lastNight: 0, today: 0 })).toBe('2 this week.')
    expect(heroQuip({ week: 0, lastNight: 0, today: 0 })).toMatch(/^quiet week/)
    expect(heroQuip({ week: 0, lastNight: 0, today: 0 }, true)).toMatch(/fresh diary/)
  })
  it('month line wraps the year', () => {
    expect(monthLine(es, new Date(2026, 11, 5))).toBe('2 so far in december. 2 in november.')
    expect(monthLine([{ watchedOn: '2025-12-31' }], new Date(2026, 0, 2))).toBe('0 so far in january. 1 in december.')
  })
  it('tonight line', () => {
    const now = new Date(2026, 11, 5, 20)
    expect(tonightQuip(new Date(2026, 11, 5, 9).getTime(), 'watchlist', now)).toBe('on your watchlist since today.')
    expect(tonightQuip(new Date(2026, 11, 4, 23).getTime(), 'watchlist', now)).toBe('on your watchlist for a day.')
    expect(tonightQuip(new Date(2026, 10, 18).getTime(), 'watchlist', now)).toBe('on your watchlist for 17 days.')
    expect(tonightQuip(null, 'trending', now)).toBe('trending this week.')
    expect(tonightQuip(null, 'pinned', now)).toBe('picked from your deck.')
  })
})

describe('last night', () => {
  const e = (id: string, watchedOn: string, createdAt: number) => ({ id, mediaKey: `movie:${id}`, watchedOn, createdAt, accession: 1 })
  it('prefers what was logged since 04:00, then last night', () => {
    expect(stubEntry([e('a', '2026-12-04', start - 5e6), e('b', '2026-11-01', start + 50)], fd, start)).toEqual({ entry: e('b', '2026-11-01', start + 50), label: 'just logged' })
    expect(stubEntry([e('a', '2026-12-04', start - 5e6), e('c', '2026-12-01', start - 1)], fd, start)?.label).toBe('last night')
    expect(stubEntry([e('a', '2026-12-05', start + 5)], fd, start)?.label).toBe('today')
    expect(stubEntry([e('a', '2026-12-02', start - 5e6)], fd, start)).toBeNull()
  })
})

describe("tonight's pick", () => {
  const none = new Set<string>()
  it('keeps a pin, keeps a valid automatic pick, else takes the first candidate', () => {
    expect(resolveTonight({ key: 'x', date: fd, pinned: true }, ['a', 'b'], none)).toEqual({ key: 'x', write: false })
    expect(resolveTonight({ key: 'b', date: fd, pinned: false }, ['a', 'b'], none)).toEqual({ key: 'b', write: false })
    expect(resolveTonight({ key: 'x', date: fd, pinned: false }, ['a', 'b'], new Set(['x']))).toEqual({ key: 'x', write: false })
    expect(resolveTonight({ key: 'x', date: fd, pinned: false }, ['a', 'b'], none)).toEqual({ key: 'a', write: true })
    expect(resolveTonight(null, ['a'], none)).toEqual({ key: 'a', write: true })
    expect(resolveTonight(null, [], none)).toEqual({ key: null, write: false })
  })
  it('shuffles to the next candidate, wrapping', () => {
    expect(nextCandidate(['a', 'b', 'c'], 'a')).toBe('b')
    expect(nextCandidate(['a', 'b', 'c'], 'c')).toBe('a')
    expect(nextCandidate(['a', 'b'], 'x')).toBe('a')
    expect(nextCandidate(['a'], 'a')).toBeNull()
    expect(nextCandidate([], null)).toBeNull()
  })
})

describe('the deck', () => {
  it('deals two from the watchlist, then a trending wildcard', () => {
    expect(deckOrder({ watchlist: ['w1', 'w2', 'w3', 'w4'], trending: ['t1', 't2', 'w1'], seen: new Set(), removed: new Set() })).toEqual(['w1', 'w2', 't1', 'w3', 'w4', 't2'])
  })
  it('leaves out seen, removed and tonight; brings undone cards to the front', () => {
    expect(deckOrder({ watchlist: ['w1', 'w2', 'w3'], trending: ['t1', 't2'], seen: new Set(['w2']), removed: new Set(['t1']), tonight: 'w3', front: ['t2'] })).toEqual(['t2', 'w1'])
    expect(deckOrder({ watchlist: [], trending: [], seen: new Set(), removed: new Set() })).toEqual([])
  })
})
