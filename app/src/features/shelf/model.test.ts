import { describe, expect, it } from 'vitest'
import type { Entry, Media } from '../../db/db'
import {
  archCapHeight,
  buildShelf,
  countNoun,
  decadeCounts,
  decadeLabel,
  decadeOf,
  defaultFeatured,
  filterShelf,
  resolveStyle,
  shelfCoverHeight,
  sortShelf,
  type ShelfEntry,
} from './model'

let acc = 0
function entry(mediaKey: string, watchedOn: string, o: Partial<Entry> = {}): Entry {
  acc++
  return {
    id: `e${acc}`,
    mediaKey,
    watchedOn,
    rating: null,
    liked: false,
    rewatch: false,
    review: '',
    spoilers: false,
    tags: [],
    accession: acc,
    createdAt: acc,
    updatedAt: acc,
    deletedAt: null,
    ...o,
  }
}

function media(key: string, title: string, year?: number): Media {
  const [type, id] = key.split(':')
  return { key, type: type as Media['type'], tmdbId: Number(id), title, year, fetchedAt: 1 }
}

const MEDIA = new Map<string, Media>([
  ['movie:1', media('movie:1', 'Ugetsu', 1953)],
  ['movie:2', media('movie:2', 'The Hidden Fortress', 1958)],
  ['movie:3', media('movie:3', 'Adaptation', 2002)],
  ['tv:10', media('tv:10', 'Severance', 2022)],
  ['movie:4', media('movie:4', 'An Undated Film')],
])

describe('buildShelf', () => {
  it('makes one item per media using the latest entry', () => {
    const list = [
      entry('movie:1', '2026-11-01', { rating: 8 }),
      entry('movie:1', '2026-11-20', { rating: 9, rewatch: true }),
      entry('movie:2', '2026-10-05', { rating: 6 }),
    ]
    const shelf = buildShelf(list, MEDIA)
    expect(shelf).toHaveLength(2)
    const ugetsu = shelf.find((s) => s.key === 'movie:1')!
    expect(ugetsu.lastWatched).toBe('2026-11-20')
    expect(ugetsu.rating).toBe(9)
    expect(ugetsu.count).toBe(2)
    expect(ugetsu.rewatches).toBe(1)
    expect(ugetsu.firstAccession).toBe(list[0].accession)
    expect(ugetsu.lastAccession).toBe(list[1].accession)
    expect(ugetsu.media.title).toBe('Ugetsu')
    expect(ugetsu.stub).toBe(false)
  })

  it('shows the newest rating when the latest entry is unrated', () => {
    const shelf = buildShelf([entry('movie:1', '2026-01-01', { rating: 7, liked: true }), entry('movie:1', '2026-02-01')], MEDIA)
    expect(shelf[0].rating).toBe(7)
    expect(shelf[0].liked).toBe(true)
    expect(shelf[0].latest.watchedOn).toBe('2026-02-01')
  })

  it('skips deleted entries and stubs uncached media', () => {
    const shelf = buildShelf([entry('movie:2', '2026-01-01', { deletedAt: 5 }), entry('movie:99', '2026-01-02')], MEDIA)
    expect(shelf).toHaveLength(1)
    expect(shelf[0].key).toBe('movie:99')
    expect(shelf[0].stub).toBe(true)
    expect(shelf[0].type).toBe('movie')
    expect(shelf[0].media.tmdbId).toBe(99)
  })

  it('counts TV episodes under one show', () => {
    const shelf = buildShelf(
      [entry('tv:10', '2026-03-01', { season: 1, episode: 1 }), entry('tv:10', '2026-03-02', { season: 1, episode: 2 }), entry('tv:10', '2026-03-03', { season: 1 })],
      MEDIA,
    )
    expect(shelf).toHaveLength(1)
    expect(shelf[0].type).toBe('tv')
    expect(shelf[0].count).toBe(3)
    expect(shelf[0].episodes).toBe(2)
    expect(shelf[0].rewatches).toBe(0)
  })
})

function sample(): ShelfEntry[] {
  return buildShelf(
    [
      entry('movie:1', '2026-11-20', { rating: 9 }),
      entry('movie:2', '2026-11-25', { rating: 6, liked: true }),
      entry('movie:3', '2026-11-25', { rating: 6 }),
      entry('tv:10', '2026-11-10'),
      entry('movie:4', '2026-09-01', { rating: 10 }),
    ],
    MEDIA,
  )
}

describe('sortShelf', () => {
  it('sorts by last watched, newest accession first on the same day', () => {
    expect(sortShelf(sample(), 'watched').map((s) => s.key)).toEqual(['movie:3', 'movie:2', 'movie:1', 'tv:10', 'movie:4'])
  })
  it('sorts by rating, liked first on ties, unrated last', () => {
    expect(sortShelf(sample(), 'rating').map((s) => s.key)).toEqual(['movie:4', 'movie:1', 'movie:2', 'movie:3', 'tv:10'])
  })
  it('sorts by title ignoring leading articles', () => {
    expect(sortShelf(sample(), 'title').map((s) => s.media.title)).toEqual(['Adaptation', 'The Hidden Fortress', 'Severance', 'Ugetsu', 'An Undated Film'])
  })
  it('sorts by release year, oldest first, undated last', () => {
    expect(sortShelf(sample(), 'year').map((s) => s.year ?? null)).toEqual([1953, 1958, 2002, 2022, null])
  })
  it('does not mutate its input', () => {
    const s = sample()
    const before = s.map((x) => x.key)
    sortShelf(s, 'title')
    expect(s.map((x) => x.key)).toEqual(before)
  })
})

describe('filters and decades', () => {
  it('filters by type and decade', () => {
    const s = sample()
    expect(filterShelf(s, { type: 'tv' }).map((x) => x.key)).toEqual(['tv:10'])
    expect(filterShelf(s, { type: 'movie' })).toHaveLength(4)
    expect(filterShelf(s, { decade: 1950 }).map((x) => x.key).sort()).toEqual(['movie:1', 'movie:2'])
    expect(filterShelf(s, { type: 'tv', decade: 1950 })).toHaveLength(0)
    expect(filterShelf(s, {})).toHaveLength(5)
  })
  it('counts decades oldest first and leaves undated out', () => {
    expect(decadeCounts(sample())).toEqual([
      { decade: 1950, count: 2 },
      { decade: 2000, count: 1 },
      { decade: 2020, count: 1 },
    ])
  })
  it('labels decades without 1920s/2020s collisions', () => {
    expect(decadeOf(1957)).toBe(1950)
    expect(decadeOf(undefined)).toBeNull()
    expect(decadeLabel(1950)).toBe('50s')
    expect(decadeLabel(2020)).toBe('20s')
    expect(decadeLabel(2000)).toBe('00s')
    expect(decadeLabel(1920)).toBe('1920s')
    expect(decadeLabel(2030)).toBe('2030s')
  })
})

describe('words and layout helpers', () => {
  it('names the count by what is on the shelf', () => {
    const s = sample()
    expect(countNoun(5, 'all', s)).toBe('5 titles')
    expect(countNoun(1, 'movie', s)).toBe('1 film')
    expect(countNoun(2, 'tv', s)).toBe('2 shows')
    expect(countNoun(4, 'all', filterShelf(s, { type: 'movie' }))).toBe('4 films')
  })
  it('defaults the shelf style per edition', () => {
    expect(resolveStyle('auto', 'screening')).toBe('archive')
    expect(resolveStyle('auto', 'cyanotype')).toBe('library')
    expect(resolveStyle('library', 'screening')).toBe('library')
    expect(resolveStyle('archive', 'matinee')).toBe('archive')
  })
  it('features the most recently watched item', () => {
    const s = sortShelf(sample(), 'year')
    expect(s[defaultFeatured(s)].key).toBe('movie:3')
    expect(defaultFeatured([])).toBe(0)
  })
  it('sizes covers by width and density', () => {
    expect(shelfCoverHeight(311, 'comfortable')).toBe(132)
    expect(shelfCoverHeight(311, 'compact')).toBe(112)
    expect(shelfCoverHeight(1000, 'comfortable')).toBeGreaterThan(132)
  })
  it('starts the first row below the arch curve', () => {
    // a 343px arch (r = 171.5): the row corners must clear the curve by 12px
    const d = archCapHeight(343)
    const r = 343 / 2
    const inset = r - Math.sqrt(r * r - (r - d) ** 2)
    expect(inset).toBeLessThanOrEqual(12.01)
    expect(archCapHeight(100)).toBe(96)
    expect(archCapHeight(1056)).toBeGreaterThan(archCapHeight(343))
  })
})
