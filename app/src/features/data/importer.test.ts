import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { getMeta, MetaKeys } from '../../db/meta'
import { resetDb } from '../../test/db'
import { normTitle } from '../../lib/text'
import { TmdbError, type MediaSummary } from '../../lib/tmdb'
import { collectCsvs } from './files'
import { applyRemote, eraseLocalData } from '../../db/backup'
import { logEntry, markExported } from '../../db/entries'
import { entryFromRecord, toRecord } from '../sync/merge'
import { previewLetterboxdExport } from './exporter'
import { IMPORTED_IDS_KEY, loadMatchCache, matchAll, OfflineError, pool, resolveFilm, runImport } from './importer'
import { buildPlan, parseLetterboxdCsv, toLetterboxdCsv } from './letterboxd'
import diaryCsv from './__fixtures__/letterboxd-sample/diary.csv?raw'
import reviewsCsv from './__fixtures__/letterboxd-sample/reviews.csv?raw'
import watchedCsv from './__fixtures__/letterboxd-sample/watched.csv?raw'
import ratingsCsv from './__fixtures__/letterboxd-sample/ratings.csv?raw'
import watchlistCsv from './__fixtures__/letterboxd-sample/watchlist.csv?raw'
import likesCsv from './__fixtures__/letterboxd-sample/likes/films.csv?raw'

const NOW = '2026-11-30'

const CATALOGUE: Record<string, [number, number]> = {
  ugetsu: [14696, 1953],
  'tokyo story': [18148, 1953],
  'in the mood for love': [843, 2000],
  'seven samurai': [346, 1954],
  'portrait of a lady on fire': [531428, 2019],
  parasite: [496243, 2019],
  'paris texas': [655, 1984],
  'cleo from 5 to 7': [499, 1962],
  'chungking express': [11104, 1994],
  stalker: [1398, 1979],
  'late spring': [20530, 1949],
  'close up': [30017, 1990],
}

let calls = 0
const fakeSearch = async (q: string): Promise<MediaSummary[]> => {
  calls++
  const hit = CATALOGUE[normTitle(q)]
  if (!hit) return []
  return [{ key: `movie:${hit[0]}`, type: 'movie', tmdbId: hit[0], title: q, originalTitle: q, year: hit[1], posterPath: null }]
}

function samplePlan() {
  const { files } = collectCsvs([
    { path: 'diary.csv', text: diaryCsv },
    { path: 'reviews.csv', text: reviewsCsv },
    { path: 'watched.csv', text: watchedCsv },
    { path: 'ratings.csv', text: ratingsCsv },
    { path: 'watchlist.csv', text: watchlistCsv },
    { path: 'likes/films.csv', text: likesCsv },
  ])
  return buildPlan(files, NOW)
}

beforeEach(async () => {
  await resetDb()
  calls = 0
})

describe('runImport', () => {
  it('imports the sample: entries, reviews, watchlist, outbox, one unmatched title', async () => {
    const progress: string[] = []
    const res = await runImport(samplePlan(), { search: fakeSearch, onProgress: (p) => progress.push(p.phase) })
    expect(res.matched).toBe(12)
    expect(res.unmatched.map((f) => f.name)).toEqual(['The Unfindable Reel of Vbqzx Ostrava'])
    expect(res.created).toBe(10)
    expect(res.watchlistAdded).toBe(3)
    expect(progress).toContain('matching')
    expect(progress).toContain('saving')

    const entries = await db.entries.toArray()
    expect(entries).toHaveLength(10)
    expect(entries.filter((e) => e.review)).toHaveLength(2)
    expect(entries.filter((e) => e.mediaKey === 'movie:14696').map((e) => e.rating).sort()).toEqual([10, 9].sort())
    // Accession follows the watch dates.
    const byAcc = [...entries].sort((a, b) => a.accession - b.accession).map((e) => e.watchedOn)
    expect([...byAcc].sort()).toEqual(byAcc)
    expect(await db.watchlist.count()).toBe(3)
    // Every row went through the repos, so the outbox has them all.
    expect(await db.outbox.count()).toBe(13)
    // Films were cached for offline lists.
    expect(await db.media.get('movie:843')).toBeTruthy()
    expect(await getMeta(MetaKeys.importLastRun)).toMatchObject({ created: 10, unmatched: 1 })
    expect((await getMeta<string[]>(IMPORTED_IDS_KEY))?.length).toBe(10)
    // marked on the row, so it travels with sync and backups
    expect(entries.every((e) => e.source === 'letterboxd')).toBe(true)
  })

  it("keeps letterboxd's own and what's been exported out of the export on another device", async () => {
    await runImport(samplePlan(), { search: fakeSearch })
    const own = await logEntry({ mediaKey: 'movie:603', watchedOn: '2026-12-01' })
    const choice = { scope: 'new', skipImported: true } as const
    expect(await previewLetterboxdExport(choice)).toMatchObject({ count: 1, fromLetterboxd: 10, lastAt: null })
    await markExported([own.id], 5000)
    // another device (or this one after an erase): only what sync brings back, no local import list or export date
    const recs = (await db.entries.toArray()).map((e) => toRecord('entries', e, 'u'))
    await eraseLocalData()
    expect(await getMeta(IMPORTED_IDS_KEY)).toBeUndefined()
    await applyRemote('entries', recs.map(entryFromRecord).filter((e) => !!e))
    expect(await previewLetterboxdExport(choice)).toMatchObject({ count: 0, fromLetterboxd: 10, lastAt: 5000 })
    expect(await previewLetterboxdExport({ scope: 'all', skipImported: true })).toMatchObject({ count: 1, fromLetterboxd: 10 })
    expect(await previewLetterboxdExport({ scope: 'all', skipImported: false })).toMatchObject({ count: 11, fromLetterboxd: 10 })
  })

  it('is idempotent: a second run adds nothing and uses the match cache', async () => {
    await runImport(samplePlan(), { search: fakeSearch })
    const firstCalls = calls
    const again = await runImport(samplePlan(), { search: fakeSearch })
    expect(again.created).toBe(0)
    expect(again.duplicates).toBe(10)
    expect(again.watchlistAdded).toBe(0)
    expect(await db.entries.count()).toBe(10)
    expect(await db.watchlist.count()).toBe(3)
    // Only the unmatched film is searched again.
    expect(calls - firstCalls).toBeLessThanOrEqual(3)
  })

  it('a hand-picked match writes just that film and is remembered', async () => {
    const plan = samplePlan()
    const res = await runImport(plan, { search: fakeSearch })
    const film = res.unmatched[0]
    const pick: MediaSummary = { key: 'movie:999', type: 'movie', tmdbId: 999, title: 'Ostrava', originalTitle: 'Ostrava', year: 1971, posterPath: null }
    const w = await resolveFilm(plan, film, pick)
    expect(w.created).toBe(1)
    expect(await db.entries.where('mediaKey').equals('movie:999').count()).toBe(1)
    expect((await loadMatchCache())[film.key]?.key).toBe('movie:999')
    const again = await runImport(plan, { search: fakeSearch })
    expect(again.unmatched).toHaveLength(0)
    expect(again.created).toBe(0)
  })

  it('stops with OfflineError when TMDB cannot be reached', async () => {
    const offline = async () => {
      throw new TmdbError(0, 'network')
    }
    await expect(matchAll(samplePlan().films, { search: offline })).rejects.toBeInstanceOf(OfflineError)
    expect(await db.entries.count()).toBe(0)
  })

  it('keeps the matches made before a cancel', async () => {
    const ctrl = new AbortController()
    let n = 0
    const search = async (q: string) => {
      if (++n === 5) ctrl.abort()
      return fakeSearch(q)
    }
    await expect(matchAll(samplePlan().films, { search, signal: ctrl.signal, concurrency: 1 })).rejects.toThrow('cancelled')
    const kept = Object.keys(await loadMatchCache()).length
    expect(kept).toBeGreaterThan(0)
    expect(kept).toBeLessThan(samplePlan().films.length)
  })

  it('round-trips: imported entries export back in Letterboxd format', async () => {
    await runImport(samplePlan(), { search: fakeSearch })
    const entries = await db.entries.toArray()
    const media = new Map((await db.media.toArray()).map((m) => [m.key, m]))
    const res = toLetterboxdCsv(entries, media)
    expect(res.count).toBe(10)
    const back = parseLetterboxdCsv(res.csv.replace('tmdbID,Title,Year,Rating,WatchedDate,Rewatch,Tags,Review', 'tmdbID,Name,Year,Rating,Watched Date,Rewatch,Tags,Review'))
    expect(back.find((r) => r.name === 'Ugetsu' && r.watchedDate === '2026-01-03')).toMatchObject({ rating: 9, tags: ['mizoguchi', 'criterion'] })
  })
})

describe('pool', () => {
  it('never runs more than the limit at once', async () => {
    let live = 0
    let peak = 0
    await pool([1, 2, 3, 4, 5, 6, 7, 8, 9], 4, async () => {
      live++
      peak = Math.max(peak, live)
      await new Promise((r) => setTimeout(r, 2))
      live--
    })
    expect(peak).toBe(4)
  })
})
