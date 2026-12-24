import { describe, expect, it } from 'vitest'
import type { Entry, Media } from '../../db/db'
import {
  NO_FILTER,
  activeFilterCount,
  defaultYear,
  diaryQuip,
  foldRuns,
  isRunId,
  numberRanges,
  rowEntries,
  rowsPhrase,
  runCount,
  runId,
  runLabel,
  runSummary,
  sectionKeyOf,
  tallyRows,
  UNDATED_KEY,
  diaryParams,
  diaryYears,
  filterEntries,
  groupDiary,
  inScope,
  isEmptyFilter,
  limitThrough,
  matchesRating,
  monthCountLabel,
  parseDiaryParams,
  ratingBucket,
  ratingOptions,
  searchText,
  sliceMonths,
  tagCounts,
} from './filter'
import { UNDATED_TAG } from '../stats/compute'

let n = 0
function entry(p: Partial<Entry> & Pick<Entry, 'mediaKey' | 'watchedOn'>): Entry {
  n += 1
  return {
    id: `e${n}`,
    season: null,
    episode: null,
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
    ...p,
  }
}

function media(key: string, title: string, extra: Partial<Media> = {}): Media {
  const [type, id] = key.split(':')
  return { key, type: type as Media['type'], tmdbId: Number(id), title, fetchedAt: 0, ...extra }
}

const ugetsu = media('movie:1', 'Ugetsu', { originalTitle: '雨月物語', directors: ['Kenji Mizoguchi'], year: 1953 })
const cleo = media('movie:2', 'Cléo from 5 to 7', { directors: ['Agnès Varda'], year: 1962 })
const sev = media('tv:3', 'Severance', { directors: ['Dan Erickson'], year: 2022 })
const map = new Map([ugetsu, cleo, sev].map((m) => [m.key, m]))

// Newest first, as useEntries() returns them.
const E = [
  entry({ mediaKey: 'movie:1', watchedOn: '2026-11-30', rating: 9, tags: ['cinema', 'japan'], review: 'Mist on the lake.' }),
  entry({ mediaKey: 'tv:3', watchedOn: '2026-11-30', season: 1, episode: 3, rating: null, liked: true }),
  entry({ mediaKey: 'movie:2', watchedOn: '2026-11-12', rating: 10, tags: ['cinema'] }),
  entry({ mediaKey: 'movie:1', watchedOn: '2026-10-02', rating: 1, rewatch: true }),
  entry({ mediaKey: 'movie:2', watchedOn: '2025-03-04', rating: 6, liked: true }),
]

describe('rating buckets', () => {
  it('maps 1–10 to whole stars, ½ joining the 1-star bucket', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(ratingBucket)).toEqual(['b1', 'b1', 'b1', 'b2', 'b2', 'b3', 'b3', 'b4', 'b4', 'b5'])
    expect(ratingBucket(null)).toBeNull()
    expect(ratingBucket(0)).toBeNull()
  })

  it('matches rating filters', () => {
    const rated = { rating: 9, liked: false }
    const unrated = { rating: null, liked: true }
    expect(matchesRating(rated, 'any')).toBe(true)
    expect(matchesRating(rated, 'b4')).toBe(true)
    expect(matchesRating(rated, 'b5')).toBe(false)
    expect(matchesRating(unrated, 'unrated')).toBe(true)
    expect(matchesRating(rated, 'unrated')).toBe(false)
    expect(matchesRating(unrated, 'liked')).toBe(true)
    expect(matchesRating(rated, 'notliked')).toBe(true)
  })

  it('offers cells per rating style', () => {
    expect(ratingOptions('stars').map((o) => o.label)).toEqual(['Any', '5', '4', '3', '2', '1', 'None'])
    expect(ratingOptions('ten').map((o) => o.label)).toEqual(['Any', '10', '8–9', '6–7', '4–5', '1–3', 'None'])
    expect(ratingOptions('like').map((o) => o.value)).toEqual(['any', 'liked', 'notliked'])
    expect(ratingOptions('stars')[2].ariaLabel).toBe('4 to 4½ stars')
  })
})

describe('filters and search', () => {
  it('passes everything through with no filter', () => {
    expect(isEmptyFilter(NO_FILTER)).toBe(true)
    expect(filterEntries(E, map, NO_FILTER)).toBe(E)
  })

  it('filters by type', () => {
    expect(filterEntries(E, map, { ...NO_FILTER, type: 'tv' }).map((e) => e.mediaKey)).toEqual(['tv:3'])
    expect(filterEntries(E, map, { ...NO_FILTER, type: 'movie' })).toHaveLength(4)
  })

  it('filters by rating bucket', () => {
    expect(filterEntries(E, map, { ...NO_FILTER, rating: 'b5' }).map((e) => e.rating)).toEqual([10])
    expect(filterEntries(E, map, { ...NO_FILTER, rating: 'unrated' })).toHaveLength(1)
  })

  it('requires every selected tag', () => {
    expect(filterEntries(E, map, { ...NO_FILTER, tags: ['cinema'] })).toHaveLength(2)
    expect(filterEntries(E, map, { ...NO_FILTER, tags: ['cinema', 'japan'] })).toHaveLength(1)
    expect(filterEntries(E, map, { ...NO_FILTER, tags: ['nope'] })).toHaveLength(0)
  })

  it('searches titles diacritic-insensitively, original titles, directors, tags, reviews and units', () => {
    const q = (query: string) => filterEntries(E, map, { ...NO_FILTER, query }).map((e) => e.id)
    expect(q('cleo')).toEqual([E[2].id, E[4].id])
    expect(q('雨月')).toEqual([E[0].id, E[3].id])
    expect(q('varda')).toHaveLength(2)
    expect(q('japan')).toEqual([E[0].id])
    expect(q('lake')).toEqual([E[0].id])
    expect(q('S1·E3')).toEqual([E[1].id])
    expect(q('1953')).toHaveLength(2)
    expect(q('  ')).toHaveLength(E.length)
  })

  it('still searches tags and reviews when media is not cached', () => {
    expect(searchText(E[0])).toContain('cinema')
    expect(filterEntries(E, undefined, { ...NO_FILTER, query: 'mist' })).toHaveLength(1)
  })

  it('combines filters', () => {
    expect(filterEntries(E, map, { type: 'movie', rating: 'b4', tags: ['cinema'], query: 'ugetsu' })).toEqual([E[0]])
    expect(activeFilterCount({ type: 'movie', rating: 'b4', tags: ['a', 'b'], query: 'x' })).toBe(4)
  })

  it('counts tags, most used first', () => {
    expect(tagCounts(E)).toEqual([
      { tag: 'cinema', count: 2 },
      { tag: 'japan', count: 1 },
    ])
  })
})

describe('years', () => {
  it('lists years newest first with counts', () => {
    expect(diaryYears(E)).toEqual([
      { year: 2026, count: 4 },
      { year: 2025, count: 1 },
    ])
  })

  it('opens on the newest year with entries, else the current year', () => {
    expect(defaultYear(diaryYears(E), 2030)).toBe(2026)
    expect(defaultYear([], 2030)).toBe(2030)
  })

  it('scopes to a year or all', () => {
    expect(E.filter((e) => inScope(e, 2025))).toHaveLength(1)
    expect(E.filter((e) => inScope(e, 'all'))).toHaveLength(5)
  })
})

describe('grouping', () => {
  it('groups by month, newest first, omitting repeated day numerals', () => {
    const g = groupDiary(E)
    expect(g.map((m) => m.key)).toEqual(['2026-11', '2026-10', '2025-03'])
    expect(g[0].month).toBe(10)
    expect(g[0].items.map((i) => i.repeatDay)).toEqual([false, true, false])
    expect(g[1].items[0].repeatDay).toBe(false)
  })

  it('labels month counts', () => {
    expect(monthCountLabel([E[0], E[2]])).toBe('2 films')
    expect(monthCountLabel([E[1]])).toBe('1 show')
    expect(monthCountLabel(E.slice(0, 3))).toBe('3 entries')
  })

  it('slices months for progressive render', () => {
    const g = groupDiary(E)
    const s = sliceMonths(g, 2)
    expect(s.rows).toBe(5)
    expect(s.shown).toBe(2)
    expect(s.months).toHaveLength(1)
    expect(s.months[0].items).toHaveLength(2)
    const all = sliceMonths(g, 100)
    expect(all.months).toBe(g)
    expect(all.shown).toBe(5)
    expect(limitThrough(g, '2026-10')).toBe(4)
  })

  it('handles 5,000 entries quickly', () => {
    const many: Entry[] = []
    for (let i = 0; i < 5000; i++) {
      const d = new Date(Date.UTC(2026, 11, 31) - i * 36e5 * 7)
      many.push(entry({ mediaKey: `movie:${i % 300}`, watchedOn: d.toISOString().slice(0, 10), rating: (i % 10) + 1, tags: i % 3 ? [] : ['t'] }))
    }
    const t0 = performance.now()
    const months = groupDiary(filterEntries(many, undefined, { ...NO_FILTER, rating: 'b3', tags: ['t'] }))
    sliceMonths(months, 150)
    expect(performance.now() - t0).toBeLessThan(250)
    expect(months.length).toBeGreaterThan(1)
  })
})

describe('URL state', () => {
  it('round-trips', () => {
    const s = { year: 2025, type: 'tv' as const, rating: 'b4' as const, tags: ['cinema', 'japan'], query: 'ozu' }
    const p = diaryParams(s)
    expect(p.toString()).toBe('y=2025&t=tv&r=b4&tag=cinema&tag=japan&q=ozu')
    expect(parseDiaryParams(p)).toEqual(s)
  })

  it('ignores junk and keeps defaults out of the URL', () => {
    expect(parseDiaryParams(new URLSearchParams('y=nope&t=book&r=b9'))).toEqual({ year: undefined, ...NO_FILTER })
    expect(parseDiaryParams(new URLSearchParams('y=all')).year).toBe('all')
    expect(diaryParams({ ...NO_FILTER }).toString()).toBe('')
  })
})

describe('binges and the no-date section', () => {
  const ep = (season: number, episode: number, p: Partial<Entry> = {}) => entry({ mediaKey: 'tv:9', watchedOn: '2026-12-22', season, episode, rating: 7, ...p })

  it('folds a show’s entries on one day into one run, where its newest entry was', () => {
    const film = entry({ mediaKey: 'movie:1', watchedOn: '2026-12-22' })
    const list = [ep(2, 10), film, ep(2, 9), ep(2, 8), entry({ mediaKey: 'tv:9', watchedOn: '2026-12-21', season: 2, episode: 7 })]
    const rows = foldRuns(list)
    expect(rows.map((r) => r.kind)).toEqual(['run', 'entry', 'entry'])
    const run = rows[0]
    expect(run.kind === 'run' && run.entries.map((e) => e.episode)).toEqual([10, 9, 8])
    expect(run.id).toBe(runId('tv:9', '2026-12-22'))
    expect(isRunId(run.id)).toBe(true)
    expect(rowEntries(rows[1])).toEqual([film])
  })

  it('leaves films and a lone episode alone', () => {
    const rows = foldRuns([entry({ mediaKey: 'movie:1', watchedOn: '2026-12-22' }), entry({ mediaKey: 'movie:1', watchedOn: '2026-12-22' }), ep(1, 1)])
    expect(rows.every((r) => r.kind === 'entry')).toBe(true)
  })

  it('says what a run covers', () => {
    const eps = (s: number, ns: number[]) => ns.map((n) => ({ season: s, episode: n }))
    expect(runLabel(eps(2, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]))).toBe('S2·E1–E10')
    expect(runLabel(eps(2, [1, 2, 3, 5]))).toBe('S2·E1–E3, E5')
    expect(runLabel([...eps(1, [9, 10]), ...eps(2, [1])])).toBe('S1·E9–E10, S2·E1')
    expect(runLabel(eps(3, [1, 3, 5, 7, 9]))).toBe('S3·E1–E9')
    expect(runLabel([{ season: 1, episode: null }, { season: 2, episode: null }])).toBe('season 1, season 2')
    expect(runLabel([{ season: null, episode: null }, { season: 1, episode: 2 }])).toBe('series, S1·E2')
    expect(numberRanges([5, 1, 2, 3, 3])).toEqual([[1, 3], [5, 5]])
    expect(runCount(eps(1, [1, 2]))).toBe('2 episodes')
    expect(runCount([{ season: 1, episode: null }, { season: 2, episode: null }])).toBe('2 seasons')
    expect(runCount([{ season: 1, episode: null }, { season: 2, episode: 1 }])).toBe('2 logs')
  })

  it('sums a run up: best rating, loved, rewatch', () => {
    expect(runSummary([{ rating: 7, liked: false, rewatch: false }, { rating: 10, liked: true, rewatch: false }, { rating: null, liked: true, rewatch: true }])).toEqual({
      best: 10,
      allLiked: false,
      anyLiked: true,
      anyRewatch: true,
    })
    expect(runSummary([{ rating: null, liked: true, rewatch: false }]).best).toBeNull()
    expect(runSummary([{ rating: null, liked: true, rewatch: false }]).allLiked).toBe(true)
  })

  it('puts undated entries in a "no date" section at the end, out of the months', () => {
    const undated = entry({ mediaKey: 'movie:5', watchedOn: '2026-12-23', tags: [UNDATED_TAG] })
    const g = groupDiary([undated, ...E])
    expect(g.map((m) => m.key)).toEqual(['2026-11', '2026-10', '2025-03', UNDATED_KEY])
    expect(g[g.length - 1].undated).toBe(true)
    expect(g[g.length - 1].rows.map((r) => r.id)).toEqual([undated.id])
    expect(g.find((m) => m.key === '2026-12')).toBeUndefined()
    expect(sectionKeyOf(undated)).toBe(UNDATED_KEY)
    expect(sectionKeyOf(E[0])).toBe('2026-11')
  })

  it('counts a binge once in the header', () => {
    const rows = foldRuns([ep(2, 3, { rating: 10 }), ep(2, 2, { rewatch: true }), ep(2, 1), entry({ mediaKey: 'movie:1', watchedOn: '2026-12-20', rating: 10 })])
    const t = tallyRows(rows)
    expect(t).toEqual({ rows: 2, runs: 1, inRuns: 3, runsAreEpisodes: true, rewatches: 1, fives: 2 })
    expect(rowsPhrase(t)).toBe('2 entries (3 episodes in 1 binge)')
    expect(diaryQuip(t)).toBe('2 entries (3 episodes in 1 binge). 1 rewatch. 2 five-stars.')
    expect(diaryQuip(tallyRows([]))).toBe('nothing logged. the night is young.')
    expect(diaryQuip(tallyRows(foldRuns([entry({ mediaKey: 'movie:1', watchedOn: '2026-12-20', rating: 6 })])))).toBe('1 entry. no five-stars yet.')
  })
})
