import { describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import Papa from 'papaparse'
import type { Entry, Media } from '../../db/db'
import type { MediaSummary } from '../../lib/tmdb'
import { collectCsvs, csvsFromZip } from './files'
import {
  buildPlan,
  classifyCsv,
  csvHeader,
  exportableEntries,
  filmKey,
  LB_EXPORT_COLUMNS,
  matchFilm,
  parseLetterboxdCsv,
  pickMatch,
  planToWrites,
  toLetterboxdCsv,
  safeCell,
  WATCHED_NO_DATE_TAG,
} from './letterboxd'
import diaryCsv from './__fixtures__/letterboxd-sample/diary.csv?raw'
import reviewsCsv from './__fixtures__/letterboxd-sample/reviews.csv?raw'
import watchedCsv from './__fixtures__/letterboxd-sample/watched.csv?raw'
import ratingsCsv from './__fixtures__/letterboxd-sample/ratings.csv?raw'
import watchlistCsv from './__fixtures__/letterboxd-sample/watchlist.csv?raw'
import likesCsv from './__fixtures__/letterboxd-sample/likes/films.csv?raw'
import deletedCsv from './__fixtures__/letterboxd-sample/deleted/diary.csv?raw'
import profileCsv from './__fixtures__/letterboxd-sample/profile.csv?raw'

const NOW = '2026-11-30'

/** The sample export, zipped the way Letterboxd ships it. */
function sampleZip(prefix = ''): Uint8Array {
  return zipSync({
    [`${prefix}diary.csv`]: strToU8(diaryCsv),
    [`${prefix}reviews.csv`]: strToU8(reviewsCsv),
    [`${prefix}watched.csv`]: strToU8(watchedCsv),
    [`${prefix}ratings.csv`]: strToU8(ratingsCsv),
    [`${prefix}watchlist.csv`]: strToU8(watchlistCsv),
    [`${prefix}likes/films.csv`]: strToU8(likesCsv),
    [`${prefix}deleted/diary.csv`]: strToU8(deletedCsv),
    [`${prefix}profile.csv`]: strToU8(profileCsv),
  })
}

const summary = (id: number, title: string, year?: number, o: Partial<MediaSummary> = {}): MediaSummary => ({
  key: `movie:${id}`,
  type: 'movie',
  tmdbId: id,
  title,
  originalTitle: title,
  year,
  posterPath: null,
  ...o,
})

describe('parseLetterboxdCsv', () => {
  it('reads the diary columns, ratings ×2, rewatch, tags and quoted names', () => {
    const rows = parseLetterboxdCsv(diaryCsv)
    expect(rows).toHaveLength(10)
    expect(rows[0]).toMatchObject({ name: 'Ugetsu', year: 1953, date: '2026-01-04', watchedDate: '2026-01-03', rating: 9, rewatch: false, tags: ['mizoguchi', 'criterion'] })
    expect(rows[6].name).toBe('Paris, Texas')
    expect(rows[6].rating).toBe(7)
    expect(rows[9]).toMatchObject({ rewatch: true, rating: 10 })
  })

  it('handles a BOM, CRLF, blank lines, missing ratings and multi-line reviews', () => {
    const text = '﻿Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\r\n2026-01-01,Late Spring,1949,u,,,"Line one\r\nline two",,2026-01-01\r\n\r\n,,,,,,,,\r\n'
    const rows = parseLetterboxdCsv(text)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ name: 'Late Spring', rating: null, review: 'Line one\nline two', tags: [] })
  })

  it('drops bad dates and odd years instead of failing', () => {
    const rows = parseLetterboxdCsv('Date,Name,Year,Letterboxd URI\nnot-a-date,Mystery,abc,u\n')
    expect(rows[0]).toMatchObject({ date: null, year: undefined })
  })
})

describe('classifyCsv', () => {
  it('names files by path, ignoring deleted/, orphaned/ and lists/', () => {
    expect(classifyCsv('letterboxd-user-2026/diary.csv')).toBe('diary')
    expect(classifyCsv('reviews.csv')).toBe('reviews')
    expect(classifyCsv('likes/films.csv')).toBe('likes')
    expect(classifyCsv('deleted/diary.csv')).toBeNull()
    expect(classifyCsv('orphaned/diary.csv')).toBeNull()
    expect(classifyCsv('lists/favourites.csv')).toBeNull()
    expect(classifyCsv('profile.csv', csvHeader(profileCsv))).toBeNull()
    expect(classifyCsv('notes.txt')).toBeNull()
  })

  it('guesses a renamed single file from its header', () => {
    expect(classifyCsv('export (1).csv', csvHeader(diaryCsv))).toBe('diary')
    expect(classifyCsv('my reviews.csv', csvHeader(reviewsCsv))).toBe('reviews')
    expect(classifyCsv('stars.csv', csvHeader(ratingsCsv))).toBe('ratings')
    expect(classifyCsv('my-watchlist (2).csv', csvHeader(watchlistCsv))).toBe('watchlist')
    expect(classifyCsv('seen.csv', csvHeader(watchedCsv))).toBe('watched')
  })
})

describe('zip reading', () => {
  it('reads the export zip, nested folder or not, and skips what it should', () => {
    for (const prefix of ['', 'letterboxd-sample-2026-11-30-12-00-utc/']) {
      const res = collectCsvs(csvsFromZip(sampleZip(prefix)))
      expect(res.found.map((f) => f.kind)).toEqual(['diary', 'reviews', 'ratings', 'watched', 'watchlist', 'likes'])
      expect(res.files.diary).toHaveLength(10)
      expect(res.files.watchlist).toHaveLength(3)
      expect(res.files.reviews).toHaveLength(2)
      expect(res.ignored.sort()).toEqual([`${prefix}deleted/diary.csv`, `${prefix}profile.csv`].sort())
    }
  })
})

describe('buildPlan', () => {
  const files = collectCsvs(csvsFromZip(sampleZip())).files
  const plan = buildPlan(files, NOW)

  it('makes one entry per diary row, plus one undated entry per watched-only film', () => {
    expect(plan.entries).toHaveLength(11)
    expect(plan.entries.filter((e) => e.source === 'diary')).toHaveLength(10)
    const chungking = plan.entries.find((e) => e.film === filmKey('Chungking Express', 1994))!
    expect(chungking).toMatchObject({ source: 'watched', watchedOn: '2025-12-20', rating: 8, tags: [WATCHED_NO_DATE_TAG] })
  })

  it('attaches both reviews to their diary rows', () => {
    expect(plan.reviewsAttached).toBe(2)
    const ugetsu = plan.entries.filter((e) => e.film === filmKey('Ugetsu', 1953))
    expect(ugetsu.map((e) => !!e.review)).toEqual([true, false])
    expect(plan.entries.find((e) => e.film === filmKey('Paris, Texas', 1984))!.review).toMatch(/peep-show/)
  })

  it('is chronological, keeps rewatch, and puts likes on the latest entry', () => {
    const days = plan.entries.map((e) => e.watchedOn)
    expect([...days].sort()).toEqual(days)
    const ugetsu = plan.entries.filter((e) => e.film === filmKey('Ugetsu', 1953))
    expect(ugetsu.map((e) => [e.rewatch, e.liked])).toEqual([
      [false, false],
      [true, true],
    ])
    expect(plan.entries.find((e) => e.film === filmKey('Tokyo Story', 1953))!.liked).toBe(true)
  })

  it('lists every film once and the watchlist with its added dates', () => {
    expect(plan.films).toHaveLength(13)
    expect(new Set(plan.films.map((f) => f.key)).size).toBe(13)
    expect(plan.watchlist).toHaveLength(3)
    expect(new Date(plan.watchlist[0].addedAt).getDate()).toBe(14)
  })

  it('makes a review with no diary row its own entry, and clamps future dates', () => {
    const p = buildPlan(
      {
        reviews: parseLetterboxdCsv('Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date\n2026-03-03,Late Spring,1949,u1,4,,Quiet.,,2027-01-01\n'),
      },
      NOW,
    )
    expect(p.entries).toEqual([expect.objectContaining({ source: 'reviews', review: 'Quiet.', rating: 8, watchedOn: NOW })])
  })

  it('treats a lone ratings.csv as watched films', () => {
    const p = buildPlan({ ratings: parseLetterboxdCsv(ratingsCsv) }, NOW)
    expect(p.entries).toHaveLength(3)
    expect(p.entries.every((e) => e.tags.includes(WATCHED_NO_DATE_TAG))).toBe(true)
  })
})

describe('pickMatch / matchFilm', () => {
  it('prefers the exact title in the right year', () => {
    const c = [summary(1, 'Ugetsu Remake', 2021), summary(2, 'Ugetsu', 1953), summary(3, 'Ugetsu', 1990)]
    expect(pickMatch(c, 'Ugetsu', 1953)?.tmdbId).toBe(2)
  })

  it('accepts the original title, punctuation and an off-by-one year', () => {
    expect(pickMatch([summary(4, 'Cleo from 5 to 7', 1962)], 'Cléo from 5 to 7', 1962)?.tmdbId).toBe(4)
    expect(pickMatch([summary(5, 'Tokyo Story', 1953, { originalTitle: '東京物語' })], '東京物語', 1953)?.tmdbId).toBe(5)
    expect(pickMatch([summary(6, 'Close-Up', 1990)], 'Close Up', 1989)?.tmdbId).toBe(6)
  })

  it('refuses a different film and TV shows', () => {
    expect(pickMatch([summary(7, 'Parasite', 1982)], 'Parasite', 2019)).toBeNull()
    expect(pickMatch([summary(8, 'Something Else', 2019)], 'Parasite', 2019)).toBeNull()
    expect(pickMatch([{ ...summary(9, 'Ugetsu', 1953), type: 'tv' }], 'Ugetsu', 1953)).toBeNull()
  })

  it('falls back to no year, then the title before a colon', async () => {
    const calls: [string, number | undefined][] = []
    const search = async (q: string, y?: number) => {
      calls.push([q, y])
      if (q === 'Stalker' && !y) return [summary(10, 'Stalker', 1979)]
      if (q === 'Dune' && y === 2021) return [summary(11, 'Dune', 2021)]
      return []
    }
    expect((await matchFilm({ name: 'Stalker', year: 1979 }, search))?.tmdbId).toBe(10)
    expect((await matchFilm({ name: 'Dune: Part One', year: 2021 }, search))?.tmdbId).toBe(11)
    expect(await matchFilm({ name: 'The Unfindable Reel', year: 1971 }, search)).toBeNull()
    expect(calls.slice(0, 2)).toEqual([
      ['Stalker', 1979],
      ['Stalker', undefined],
    ])
  })
})

describe('planToWrites', () => {
  const plan = buildPlan(collectCsvs(csvsFromZip(sampleZip())).files, NOW)
  const all = new Map(plan.films.filter((f) => !f.name.startsWith('The Unfindable')).map((f, i) => [f.key, `movie:${100 + i}`]))

  it('maps matched rows to repo inputs and lists the unmatched film', () => {
    const w = planToWrites(plan, all)
    expect(w.entries).toHaveLength(10)
    expect(w.watchlist).toHaveLength(3)
    expect(w.unmatched.map((f) => f.name)).toEqual(['The Unfindable Reel of Vbqzx Ostrava'])
    expect(w.entries[0]).toMatchObject({ season: null, episode: null, spoilers: false })
  })

  it('can write a single film', () => {
    const key = filmKey('Ugetsu', 1953)
    const w = planToWrites(plan, all, new Set([key]))
    expect(w.entries).toHaveLength(2)
    expect(w.watchlist).toHaveLength(0)
    expect(w.unmatched).toHaveLength(0)
  })
})

describe('toLetterboxdCsv', () => {
  let n = 0
  const entry = (mediaKey: string, o: Partial<Entry> = {}): Entry => ({
    id: `e${++n}`,
    mediaKey,
    watchedOn: '2026-11-01',
    rating: null,
    liked: false,
    rewatch: false,
    review: '',
    spoilers: false,
    tags: [],
    season: null,
    episode: null,
    accession: n,
    createdAt: 1000 + n,
    updatedAt: 1000 + n,
    deletedAt: null,
    ...o,
  })
  const media = new Map<string, Pick<Media, 'title' | 'year'>>([
    ['movie:603', { title: 'The Matrix', year: 1999 }],
    ['movie:24', { title: 'Paris, Texas', year: 1984 }],
    ['tv:1', { title: 'Severance', year: 2022 }],
  ])

  it('writes the Letterboxd header and rows, films only', () => {
    const entries = [
      entry('movie:603', { rating: 9, watchedOn: '2026-11-02', rewatch: true, tags: ['sci-fi', 'rewatch night'] }),
      entry('movie:24', { rating: 1, review: 'Long, "slow", lovely.\nTwo lines.' }),
      entry('tv:1', { rating: 8 }),
      entry('movie:603', { deletedAt: 5 }),
    ]
    const res = toLetterboxdCsv(entries, media)
    expect(res.count).toBe(2)
    expect(res.skippedTv).toBe(1)
    const lines = res.csv.split('\n')
    expect(lines[0]).toBe(LB_EXPORT_COLUMNS.join(','))
    const parsed = Papa.parse<Record<string, string>>(res.csv, { header: true, skipEmptyLines: true }).data
    expect(parsed).toEqual([
      { tmdbID: '24', Title: 'Paris, Texas', Year: '1984', Rating: '0.5', WatchedDate: '2026-11-01', Rewatch: 'false', Tags: '', Review: 'Long, "slow", lovely.\nTwo lines.' },
      { tmdbID: '603', Title: 'The Matrix', Year: '1999', Rating: '4.5', WatchedDate: '2026-11-02', Rewatch: 'true', Tags: 'sci-fi, rewatch night', Review: '' },
    ])
    expect(res.csv.endsWith('\n')).toBe(true)
  })

  it('leaves the date off "watched, no date" entries and drops the internal tag', () => {
    const res = toLetterboxdCsv([entry('movie:603', { tags: [WATCHED_NO_DATE_TAG, 'ozu'] })], media)
    const row = Papa.parse<Record<string, string>>(res.csv, { header: true, skipEmptyLines: true }).data[0]
    expect(row).toMatchObject({ WatchedDate: '', Tags: 'ozu', Rating: '' })
  })

  it('honours "since the last export" and the exclude list', () => {
    const a = entry('movie:603', { createdAt: 100 })
    const b = entry('movie:24', { createdAt: 200 })
    expect(exportableEntries([a, b], { since: 150 }).films.map((e) => e.id)).toEqual([b.id])
    expect(exportableEntries([a, b], { exclude: new Set([b.id]) }).films.map((e) => e.id)).toEqual([a.id])
  })

  it('reads what was exported and what came from letterboxd off the entries', () => {
    const a = entry('movie:603', { exportedAt: 100 })
    const b = entry('movie:24', { source: 'letterboxd' })
    const c = entry('movie:11')
    expect(exportableEntries([a, b, c], { fresh: true }).films.map((e) => e.id).sort()).toEqual([b.id, c.id].sort())
    expect(exportableEntries([a, b, c], { skipLetterboxd: true }).films.map((e) => e.id).sort()).toEqual([a.id, c.id].sort())
    expect(exportableEntries([a, b, c], { fresh: true, skipLetterboxd: true }).films.map((e) => e.id)).toEqual([c.id])
  })
})

describe('safeCell (CSV formula injection)', () => {
  it('prefixes cells a spreadsheet would run as formulas', () => {
    expect(safeCell('=HYPERLINK("http://x","y")')).toBe(`'=HYPERLINK("http://x","y")`)
    expect(safeCell('+cmd(1)')).toBe("'+cmd(1)")
    expect(safeCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(safeCell('-WEBSERVICE("x")')).toBe(`'-WEBSERVICE("x")`)
    expect(safeCell('=A1')).toBe("'=A1")
    expect(safeCell('\tx')).toBe("'\tx")
  })
  it('leaves ordinary text alone (Letterboxd keeps an apostrophe as text)', () => {
    expect(safeCell('@kurosawa fans: watch this')).toBe('@kurosawa fans: watch this')
    expect(safeCell('-ish, but lovely')).toBe('-ish, but lovely')
    expect(safeCell('--')).toBe('--')
    expect(safeCell('+1 for the score')).toBe('+1 for the score')
    expect(safeCell('- a dash, then a space')).toBe('- a dash, then a space')
    expect(safeCell('A quiet film.')).toBe('A quiet film.')
    expect(safeCell('')).toBe('')
  })
})
