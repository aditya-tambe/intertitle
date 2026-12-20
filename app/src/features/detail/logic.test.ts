import { beforeEach, describe, expect, it } from 'vitest'
import type { Entry, Episode } from '../../db/db'
import { db } from '../../db/db'
import { logEntry } from '../../db/entries'
import { resetDb } from '../../test/db'
import {
  averageFor,
  detailCaption,
  diffDraft,
  draftOf,
  episodeState,
  episodesToMark,
  indexWatches,
  isShortTitle,
  latestEntry,
  nextEpisode,
  pickMarkerWord,
  providerSections,
  reviewExcerpt,
  scopeOf,
  seasonProgress,
  showProgress,
  splitAround,
  validWatchedOn,
  withScope,
} from './logic'
import { markSeasonWatched, unlogEpisode } from './actions'

let acc = 0
function entry(p: Partial<Entry> = {}): Entry {
  acc++
  return {
    id: `e${acc}`,
    mediaKey: 'tv:1',
    season: null,
    episode: null,
    watchedOn: '2026-11-01',
    rating: null,
    liked: false,
    rewatch: false,
    review: '',
    spoilers: false,
    tags: [],
    accession: acc,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    ...p,
  }
}

const eps = (n: number, airDate: string | null = '2020-01-01'): Episode[] =>
  Array.from({ length: n }, (_, i) => ({ number: i + 1, name: `Ep ${i + 1}`, airDate, runtime: 50 }))

describe('entries summary', () => {
  it('latestEntry picks the newest date, then the higher accession', () => {
    const a = entry({ watchedOn: '2026-01-02' })
    const b = entry({ watchedOn: '2026-03-01' })
    const c = entry({ watchedOn: '2026-03-01' })
    expect(latestEntry([a, b, c])?.id).toBe(c.id)
    expect(latestEntry([])).toBeUndefined()
  })

  it('averageFor ignores unrated entries', () => {
    expect(averageFor([entry({ rating: 8 }), entry({ rating: null }), entry({ rating: 9 })])).toBeCloseTo(8.5)
    expect(averageFor([entry()])).toBeNull()
  })

  it('reviewExcerpt collapses whitespace and cuts on a word', () => {
    expect(reviewExcerpt('  short\n\nreview  ')).toBe('short review')
    const long = 'word '.repeat(60)
    const out = reviewExcerpt(long, 40)
    expect(out.endsWith('…')).toBe(true)
    expect(out.length).toBeLessThanOrEqual(41)
    expect(out).not.toMatch(/ …$/)
  })
})

describe('title + caption', () => {
  it('isShortTitle uses 12 characters', () => {
    expect(isShortTitle('Ugetsu')).toBe(true)
    expect(isShortTitle('Throne of Blood')).toBe(false)
    expect(isShortTitle('蜘蛛巣城')).toBe(true)
  })

  it('detailCaption for films and shows', () => {
    expect(detailCaption({ type: 'movie', year: 1957, runtime: 110, directors: ['Akira Kurosawa'] })).toBe('1957 · 110 min · Akira Kurosawa')
    expect(detailCaption({ type: 'tv', year: 2022, numberOfSeasons: 2, runtime: 50, directors: ['Dan Erickson'] })).toBe('2022 · 2 seasons · Dan Erickson')
    expect(detailCaption({ type: 'tv', numberOfSeasons: 1 })).toBe('1 season')
  })

  it('pickMarkerWord takes the longest word of 4+ letters, without punctuation', () => {
    expect(pickMarkerWord('The sea is a mirror.')).toBe('mirror')
    expect(pickMarkerWord("There's more to work than life.")).toBe('life')
    expect(pickMarkerWord('Believe the unbelievable.')).toBe('unbelievable')
    expect(pickMarkerWord('Go on, ok')).toBeNull()
    expect(pickMarkerWord(undefined)).toBeNull()
    expect(splitAround('The sea is a mirror.', 'mirror')).toEqual(['The sea is a ', 'mirror', '.'])
    expect(splitAround('abc', 'zzz')).toBeNull()
  })
})

describe('where to watch', () => {
  it('merges free and ads into Stream, dedupes and drops empty sections', () => {
    const p = (id: number, priority = id) => ({ id, name: `P${id}`, logoPath: null, priority })
    const out = providerSections({ region: 'IN', link: null, flatrate: [p(2), p(1)], free: [p(1)], ads: [p(3)], rent: [], buy: [p(4)] })
    expect(out.map((s) => s.kind)).toEqual(['stream', 'buy'])
    expect(out[0].providers.map((x) => x.id)).toEqual([1, 2, 3])
    expect(providerSections(undefined)).toEqual([])
  })

  it('merges plan variants and channel resellers into one provider (audit A24)', () => {
    const p = (id: number, name: string) => ({ id, name, logoPath: null, priority: id })
    const out = providerSections({ region: 'US', link: null, flatrate: [p(1, 'Netflix'), p(2, 'Netflix Standard with Ads'), p(3, 'Starz Amazon Channel'), p(4, 'Starz'), p(5, 'Hulu (No Ads)')], free: [], ads: [], rent: [], buy: [] })
    expect(out[0].providers.map((x) => x.name)).toEqual(['netflix', 'starz', 'hulu'])
  })
})

describe('tv progress', () => {
  it('scopeOf reads the entry unit', () => {
    expect(scopeOf({})).toBe('show')
    expect(scopeOf({ season: 1, episode: null })).toBe('season')
    expect(scopeOf({ season: 1, episode: 3 })).toBe('episode')
  })

  it('counts own episodes, and season / show entries cover everything', () => {
    const idx = indexWatches([entry({ season: 1, episode: 1 }), entry({ season: 1, episode: 2 }), entry({ season: 1, episode: 2 }), entry({ season: 2, episode: 1, deletedAt: 5 })])
    expect(seasonProgress(idx, { number: 1, episodeCount: 9 })).toEqual({ watched: 2, total: 9, complete: false })
    expect(seasonProgress(idx, { number: 2, episodeCount: 10 })).toEqual({ watched: 0, total: 10, complete: false })
    expect(episodeState(idx, 1, 2)).toBe('logged')
    expect(episodeState(idx, 1, 3)).toBe('none')

    const covered = indexWatches([entry({ season: 2, episode: null })])
    expect(seasonProgress(covered, { number: 2, episodeCount: 10 }).complete).toBe(true)
    expect(episodeState(covered, 2, 4)).toBe('covered')
    expect(episodeState(covered, 1, 4)).toBe('none')

    const whole = indexWatches([entry()])
    expect(showProgress(whole, [{ number: 1, name: 'S1', episodeCount: 9 }, { number: 2, name: 'S2', episodeCount: 10 }])).toEqual({ watched: 19, total: 19, complete: true })
  })

  it('caps watched at the total', () => {
    const idx = indexWatches([entry({ season: 1, episode: 1 }), entry({ season: 1, episode: 2 }), entry({ season: 1, episode: 3 })])
    expect(seasonProgress(idx, { number: 1, episodeCount: 2 })).toEqual({ watched: 2, total: 2, complete: true })
  })

  it('episodesToMark skips watched and unaired episodes', () => {
    const idx = indexWatches([entry({ season: 1, episode: 2 })])
    const list = [...eps(3), { number: 4, name: 'Soon', airDate: '2030-01-01', runtime: null }]
    expect(episodesToMark(idx, 1, list, '2026-11-30').map((e) => e.number)).toEqual([1, 3])
  })
})

describe('next episode', () => {
  const S = (number: number, episodeCount: number, extra: object = {}) => ({ number, name: `Season ${number}`, episodeCount, ...extra })
  it('finds the first unwatched aired episode across seasons', () => {
    const idx = indexWatches([entry({ season: 1, episode: 1 })])
    expect(nextEpisode(idx, [S(1, 9), S(2, 10)], '2026-11-30')).toEqual({ season: 1, episode: 2 })
    const done = indexWatches([entry({ season: 1, episode: null })])
    expect(nextEpisode(done, [S(1, 9), S(2, 10)], '2026-11-30')).toEqual({ season: 2, episode: 1 })
  })
  it('uses loaded episodes and stops at unaired ones', () => {
    const idx = indexWatches([entry({ season: 1, episode: 1 }), entry({ season: 1, episode: 2 })])
    const list = [...eps(2), { number: 3, name: 'Later', airDate: '2027-01-01', runtime: null }]
    expect(nextEpisode(idx, [S(1, 3, { episodes: list })], '2026-11-30')).toBeNull()
    expect(nextEpisode(indexWatches([entry()]), [S(1, 3)])).toBeNull()
  })
})

describe('entry editor draft', () => {
  it('diffDraft returns only changed fields (arrays by value)', () => {
    const e = entry({ tags: ['a'], rating: 8 })
    const base = draftOf(e)
    expect(diffDraft(base, { ...base, tags: ['a'] })).toEqual({})
    expect(diffDraft(base, { ...base, tags: ['a', 'b'], rating: 9 })).toEqual({ tags: ['a', 'b'], rating: 9 })
    expect(diffDraft(base, { ...base, season: undefined as unknown as null })).toEqual({})
  })

  it('withScope moves between show / season / episode', () => {
    const d = draftOf(entry())
    expect(withScope(d, 'season', 1)).toMatchObject({ season: 1, episode: null })
    expect(withScope(withScope(d, 'season', 2), 'episode')).toMatchObject({ season: 2, episode: 1 })
    expect(withScope({ ...d, season: 3, episode: 4 }, 'show')).toMatchObject({ season: null, episode: null })
  })

  it('validWatchedOn rejects bad and future dates', () => {
    expect(validWatchedOn('2026-11-30', '2026-11-30')).toBe(true)
    expect(validWatchedOn('2026-12-01', '2026-11-30')).toBe(false)
    expect(validWatchedOn('2026-13-01', '2026-11-30')).toBe(false)
    expect(validWatchedOn('2026-02-30', '2026-11-30')).toBe(false)
    expect(validWatchedOn('', '2026-11-30')).toBe(false)
  })
})

describe('show actions (Dexie)', () => {
  beforeEach(resetDb)

  const live = async () => (await db.entries.toArray()).filter((e) => !e.deletedAt)

  it('markSeasonWatched logs only the missing aired episodes, with the outbox filled', async () => {
    await logEntry({ mediaKey: 'tv:9', season: 1, episode: 2 })
    const created = await markSeasonWatched('tv:9', 1, await live(), eps(4))
    expect(created.map((e) => e.episode)).toEqual([1, 3, 4])
    expect(created.every((e) => e.season === 1 && e.rating === null)).toBe(true)
    expect(await db.outbox.count()).toBe(4)
    // Nothing left to mark.
    expect(await markSeasonWatched('tv:9', 1, await live(), eps(4))).toEqual([])
  })

  it('markSeasonWatched without episodes logs one season entry', async () => {
    const created = await markSeasonWatched('tv:9', 2, [], null)
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ season: 2, episode: null })
    expect(await markSeasonWatched('tv:9', 2, await live(), null)).toEqual([])
  })

  it('unlogEpisode soft-deletes the newest own entry only', async () => {
    const first = await logEntry({ mediaKey: 'tv:9', season: 1, episode: 1, watchedOn: '2026-01-01' })
    const second = await logEntry({ mediaKey: 'tv:9', season: 1, episode: 1, watchedOn: '2026-02-01' })
    const id = await unlogEpisode(await live(), 1, 1)
    expect(id).toBe(second.id)
    expect((await db.entries.get(second.id))?.deletedAt).not.toBeNull()
    expect((await db.entries.get(first.id))?.deletedAt).toBeNull()
    expect(await unlogEpisode([], 1, 5)).toBeNull()
  })
})

describe('v2 film page helpers', () => {
  it('wraps titles like the mockup', async () => {
    const { wrapTitle } = await import('./logic')
    expect(wrapTitle('Heat')).toBe('Heat.')
    expect(wrapTitle('Spirited Away')).toBe('Spirited Away.')
    expect(wrapTitle('The Grand Budapest Hotel')).toBe('The Grand|Budapest|Hotel.')
    expect(wrapTitle('Who Framed Roger Rabbit?')).toBe('Who Framed|Roger Rabbit.')
    expect(wrapTitle('a b c d e f g h i j k l m n o p q r s t u v w x y z a b c d e f g h i j k l m n o p').split('|').length).toBeLessThanOrEqual(5)
    expect(wrapTitle('Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb')).toBe('Dr.|Strangelove.')
    expect(wrapTitle('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen')).toMatch(/…$/)
  })
  it('splits a synopsis into quote and body', async () => {
    const { splitSynopsis } = await import('./logic')
    expect(splitSynopsis('Body text here.', 'Every Man Has A Breaking Point!')).toEqual({ quote: 'every man has a breaking point.', body: 'Body text here.' })
    expect(splitSynopsis('A girl moves house. Then spirits appear.', '')).toEqual({ quote: 'a girl moves house.', body: 'Then spirits appear.' })
    expect(splitSynopsis('', '')).toEqual({ quote: '', body: '' })
  })
  it('picks the official YouTube trailer', async () => {
    const { pickTrailer } = await import('./logic')
    expect(pickTrailer([])).toBeNull()
    expect(
      pickTrailer([
        { key: 'teaser', site: 'YouTube', type: 'Teaser', official: true },
        { key: 'fan', site: 'YouTube', type: 'Trailer', official: false },
        { key: 'vimeo', site: 'Vimeo', type: 'Trailer', official: true },
        { key: 'real', site: 'YouTube', type: 'Trailer', official: true },
      ]),
    ).toBe('real')
    expect(pickTrailer([{ key: 'clip', site: 'YouTube', type: 'Clip' }])).toBeNull()
  })
  it('labels TV units', async () => {
    const { unitLabel } = await import('./logic')
    expect(unitLabel({ season: 1, episode: 3 })).toBe('s1 e3')
    expect(unitLabel({ season: 2, episode: null })).toBe('season 2')
    expect(unitLabel({})).toBe('')
  })
})
