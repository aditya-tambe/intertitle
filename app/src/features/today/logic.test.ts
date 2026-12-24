import { describe, expect, it } from 'vitest'
import { UNDATED_TAG } from '../stats/compute'
import { cardMeta, dateLine, dayCounts, deckOrder, epCode, fitsLength, fmtDay, fmtRuntime, heroQuip, lengthFor, lengthLimit, metaFor, monthLine, nextCandidate, onThisDay, pickCaption, resolveTonight, reviewSnippet, stubEntry, tonightQuip, weekNo, yearsAgo } from './logic'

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
    expect(dayCounts(es, fd)).toEqual({ week: 3, lastNight: 2, today: 0 })
    expect(dayCounts([...es, { watchedOn: fd, createdAt: start + 10 }], fd)).toEqual({ week: 4, lastNight: 2, today: 1 })
  })
  it('goes by the watch date, not when it was logged (imports, backdated logs)', () => {
    const backdated = [
      { watchedOn: '2026-11-21', createdAt: start + 10 },
      { watchedOn: '2024-03-02', createdAt: start + 10 },
    ]
    expect(dayCounts(backdated, fd)).toEqual({ week: 0, lastNight: 0, today: 0 })
    expect(heroQuip(dayCounts(backdated, fd))).toMatch(/^quiet week/)
    const two = [...es, { watchedOn: fd, createdAt: start - 9e9 }, { watchedOn: fd, createdAt: start + 5 }]
    expect(dayCounts(two, fd)).toEqual({ week: 5, lastNight: 2, today: 2 })
  })
  it('leaves undated logs out of every count', () => {
    const undated = [{ watchedOn: fd, createdAt: start + 1, tags: [UNDATED_TAG] }, { watchedOn: '2026-12-04', createdAt: start + 2, tags: ['cinema', UNDATED_TAG] }]
    expect(dayCounts([...es, ...undated], fd)).toEqual({ week: 3, lastNight: 2, today: 0 })
    expect(monthLine([...es, ...undated], new Date(2026, 11, 5))).toBe('2 so far in december. 2 in november.')
  })
  it('hero line', () => {
    expect(heroQuip({ week: 3, lastNight: 2, today: 0 })).toBe('3 this week, 2 last night.')
    expect(heroQuip({ week: 3, lastNight: 0, today: 1 })).toBe('3 this week, one of them today.')
    expect(heroQuip({ week: 5, lastNight: 0, today: 2 })).toBe('5 this week, 2 of them today.')
    expect(heroQuip({ week: 1, lastNight: 0, today: 1 })).toBe('1 this week, and it was today.')
    expect(heroQuip({ week: 3, lastNight: 0, today: 3 })).toBe('3 this week, all of them today.')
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
    expect(tonightQuip(null, 'foryou', now, 'Heat')).toBe('because you loved heat.')
    expect(tonightQuip(null, 'foryou', now)).toBe('well loved, and new to you.')
    expect(tonightQuip(null, 'pinned', now)).toBe('picked from your deck.')
  })
})

describe('last night', () => {
  const e = (id: string, watchedOn: string, createdAt: number, tags: string[] = []) => ({ id, mediaKey: `movie:${id}`, watchedOn, createdAt, accession: 1, tags })
  it('prefers what was watched today or last night, then a backdated log from since 04:00', () => {
    expect(stubEntry([e('a', '2026-12-04', start - 5e6), e('b', '2026-11-01', start + 50)], fd, start)?.entry.id).toBe('a')
    expect(stubEntry([e('a', '2026-12-02', start - 5e6), e('b', '2026-11-01', start + 50)], fd, start)).toEqual({ entry: e('b', '2026-11-01', start + 50), label: 'just logged' })
    expect(stubEntry([e('a', '2026-12-04', start - 5e6), e('c', '2026-12-01', start - 1)], fd, start)?.label).toBe('last night')
    expect(stubEntry([e('a', '2026-12-05', start + 5), e('b', '2026-12-04', start + 9)], fd, start)?.label).toBe('last night')
    expect(stubEntry([e('a', '2026-12-05', start + 5)], fd, start)?.label).toBe('today')
    expect(stubEntry([e('a', '2026-12-02', start - 5e6)], fd, start)).toBeNull()
  })
  it('skips undated logs and rows written in one go (an import)', () => {
    expect(stubEntry([e('a', fd, start + 5, [UNDATED_TAG])], fd, start)).toBeNull()
    expect(stubEntry([e('a', '2019-04-01', start + 7), e('b', '2020-05-01', start + 7)], fd, start)).toBeNull()
    expect(stubEntry([e('a', '2019-04-01', start + 7), e('b', '2020-05-01', start + 7), e('c', '2021-01-01', start + 9)], fd, start)?.entry.id).toBe('c')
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
  it('deals two from the watchlist, then a suggestion', () => {
    expect(deckOrder({ watchlist: ['w1', 'w2', 'w3', 'w4'], suggested: ['t1', 't2', 'w1'], seen: new Set(), removed: new Set() })).toEqual(['w1', 'w2', 't1', 'w3', 'w4', 't2'])
  })
  it('leaves out seen, removed and tonight; brings undone cards to the front', () => {
    expect(deckOrder({ watchlist: ['w1', 'w2', 'w3'], suggested: ['t1', 't2'], seen: new Set(['w2']), removed: new Set(['t1']), tonight: 'w3', front: ['t2'] })).toEqual(['t2', 'w1'])
    expect(deckOrder({ watchlist: [], suggested: [], seen: new Set(), removed: new Set() })).toEqual([])
  })
})

describe('on this day', () => {
  const base = { rating: null as number | null, liked: false, review: '', spoilers: false, accession: 1, tags: [] as string[] }
  const e = (id: string, watchedOn: string, x: Partial<typeof base> = {}) => ({ id, mediaKey: `movie:${id}`, watchedOn, ...base, ...x })
  it('finds the same day in an earlier year, preferring a review, then a rating, then the nearest year', () => {
    const list = [
      e('a', '2026-12-23'), // today: not a memory
      e('b', '2025-12-23', { rating: 6 }),
      e('c', '2023-12-23', { review: 'an opera of a film' }),
      e('d', '2024-12-22', { rating: 10, review: 'wrong day' }),
    ]
    expect(onThisDay(list, '2026-12-23')).toMatchObject({ entry: { id: 'c' }, years: 3 })
    expect(onThisDay(list.filter((x) => x.id !== 'c'), '2026-12-23')).toMatchObject({ entry: { id: 'b' }, years: 1 })
    // a tie goes to the nearest year
    expect(onThisDay([e('x', '2020-06-01'), e('y', '2024-06-01')], '2026-06-01')?.entry.id).toBe('y')
  })
  it('skips undated logs and deleted ones; null when there is nothing', () => {
    expect(onThisDay([e('u', '2025-12-23', { tags: [UNDATED_TAG], rating: 10 })], '2026-12-23')).toBeNull()
    expect(onThisDay([{ ...e('z', '2025-12-23'), deletedAt: 5 }], '2026-12-23')).toBeNull()
    expect(onThisDay([], '2026-12-23')).toBeNull()
  })
  it('lets 29 february count on 28 february outside a leap year', () => {
    expect(onThisDay([e('l', '2024-02-29')], '2026-02-28')?.years).toBe(2)
    expect(onThisDay([e('l', '2024-02-29')], '2028-02-28')).toBeNull()
  })
  it('words and quotes', () => {
    expect(yearsAgo(1, 'tonight')).toBe('1 year ago tonight')
    expect(yearsAgo(3, 'today')).toBe('3 years ago today')
    expect(reviewSnippet('  short and\nsweet ')).toBe('short and sweet')
    expect(reviewSnippet('An opera of a film. The baptism sequence still floors me, every single time.', 40)).toBe('An opera of a film. The baptism sequence…')
  })
})

describe("tonight's pick by length", () => {
  it('holds the chip for its film day only', () => {
    expect(lengthFor({ date: fd, len: '100m' }, fd)).toBe('100m')
    expect(lengthFor({ date: '2026-12-04', len: '100m' }, fd)).toBe('any')
    expect(lengthFor({ date: fd, len: 'nonsense' }, fd)).toBe('any')
    expect(lengthFor(null, fd)).toBe('any')
  })
  it('fits by runtime, strictly under the limit; unknown until the runtime is known', () => {
    expect(fitsLength(95, '100m')).toBe(true)
    expect(fitsLength(100, '100m')).toBe(false)
    expect(fitsLength(119, '2h')).toBe(true)
    expect(fitsLength(120, '2h')).toBe(false)
    expect(fitsLength(null, '2h')).toBe(false)
    expect(fitsLength(undefined, '2h')).toBeUndefined()
    expect(fitsLength(undefined, 'any')).toBe(true)
    expect(lengthLimit('ep')).toBeNull()
  })
  it('captions: logged, then your note, then the episode, then why it fits, then where it came from', () => {
    const p = { done: false, word: 'tonight', len: 'any' as const, quip: 'on your watchlist for 3 days.' }
    expect(pickCaption(p)).toBe('on your watchlist for 3 days.')
    expect(pickCaption({ ...p, note: ' rahul said: lights off ' })).toBe('“rahul said: lights off”')
    expect(pickCaption({ ...p, note: 'x', done: true })).toBe('logged tonight.')
    expect(pickCaption({ ...p, episode: { season: 1, episode: 4, episodeName: 'Cripples, Bastards, and Broken Things' } })).toBe('s1 e4 · cripples, bastards, and broken things.')
    expect(pickCaption({ ...p, episode: { season: 2, episode: 1 } })).toBe('s2 e1.')
    expect(pickCaption({ ...p, episode: { season: 2, episode: 2 }, again: true })).toBe('one more? s2 e2.')
    expect(pickCaption({ ...p, len: '100m', runtime: 95 })).toBe('short enough for tonight · 95 min.')
    expect(pickCaption({ ...p, len: 'any', runtime: 95 })).toBe(p.quip)
    expect(epCode(3, 12)).toBe('s3 e12')
  })
})
