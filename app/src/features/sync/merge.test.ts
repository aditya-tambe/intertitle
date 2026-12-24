import { describe, expect, it } from 'vitest'
import type { Entry, WatchlistItem } from '../../db/db'
import {
  chunk,
  entryFromRecord,
  mergeRow,
  nextCursor,
  parseServerTime,
  pullSince,
  PULL_OVERLAP_MS,
  remoteWinners,
  toRecord,
  watchlistFromRecord,
} from './merge'

const entry = (over: Partial<Entry> = {}): Entry => ({
  id: 'e1',
  mediaKey: 'movie:603',
  season: null,
  episode: null,
  watchedOn: '2026-11-30',
  rating: 9,
  liked: false,
  rewatch: false,
  review: '',
  spoilers: false,
  tags: [],
  accession: 1,
  createdAt: 1000,
  updatedAt: 1000,
  deletedAt: null,
  ...over,
})

describe('mergeRow (last write wins)', () => {
  it('takes the remote row when we have none', () => {
    const r = entry()
    expect(mergeRow(undefined, r)).toBe(r)
  })
  it('takes the newer remote row', () => {
    const l = entry({ updatedAt: 1000, rating: 4 })
    const r = entry({ updatedAt: 2000, rating: 8 })
    expect(mergeRow(l, r)).toBe(r)
  })
  it('keeps the newer local row', () => {
    const l = entry({ updatedAt: 3000, rating: 4 })
    const r = entry({ updatedAt: 2000, rating: 8 })
    expect(mergeRow(l, r)).toBe(l)
  })
  it('keeps local on a tie', () => {
    const l = entry({ updatedAt: 2000, rating: 4 })
    const r = entry({ updatedAt: 2000, rating: 8 })
    expect(mergeRow(l, r)).toBe(l)
  })
  it('a newer remote tombstone deletes the local row', () => {
    const l = entry({ updatedAt: 1000 })
    const r = entry({ updatedAt: 2000, deletedAt: 2000 })
    expect(mergeRow(l, r).deletedAt).toBe(2000)
  })
  it('an older remote tombstone does not delete a newer local edit', () => {
    const l = entry({ updatedAt: 3000, review: 'still here' })
    const r = entry({ updatedAt: 2000, deletedAt: 2000 })
    expect(mergeRow(l, r)).toBe(l)
  })
  it('a newer local tombstone survives an older remote edit', () => {
    const l = entry({ updatedAt: 3000, deletedAt: 3000 })
    const r = entry({ updatedAt: 2000, rating: 2 })
    expect(mergeRow(l, r).deletedAt).toBe(3000)
  })
  it('a newer remote restore (deletedAt cleared) un-deletes', () => {
    const l = entry({ updatedAt: 2000, deletedAt: 2000 })
    const r = entry({ updatedAt: 2500, deletedAt: null })
    expect(mergeRow(l, r).deletedAt).toBeNull()
  })
})

describe('remoteWinners', () => {
  it('returns only rows where the remote wins', () => {
    const locals = [entry({ id: 'a', updatedAt: 5 }), entry({ id: 'b', updatedAt: 5 }), undefined]
    const remotes = [entry({ id: 'a', updatedAt: 9 }), entry({ id: 'b', updatedAt: 5 }), entry({ id: 'c', updatedAt: 1 })]
    expect(remoteWinners(locals, remotes, (r) => r.id).map((r) => r.id)).toEqual(['a', 'c'])
  })
  it('dedupes a key pulled twice, keeping the newest', () => {
    const remotes = [entry({ id: 'a', updatedAt: 9, rating: 2 }), entry({ id: 'a', updatedAt: 7, rating: 4 }), entry({ id: 'a', updatedAt: 11, rating: 6 })]
    const out = remoteWinners([undefined, undefined, undefined], remotes, (r) => r.id)
    expect(out).toHaveLength(1)
    expect(out[0]!.rating).toBe(6)
  })
})

describe('wire shape', () => {
  it('round-trips an entry', () => {
    const e = entry({ season: 1, episode: 3, tags: ['tv'], deletedAt: 1500, updatedAt: 1500 })
    const rec = toRecord('entries', e, 'user-1')
    expect(rec).toMatchObject({ id: 'e1', user_id: 'user-1', updated_at: 1500, deleted_at: 1500 })
    expect(entryFromRecord(rec)).toEqual(e)
  })
  it('round-trips a watchlist item with a note', () => {
    const w: WatchlistItem = { mediaKey: 'tv:95396', addedAt: 10, note: 'with Sam', updatedAt: 20, deletedAt: null }
    const rec = toRecord('watchlist', w, 'u')
    expect(rec).toMatchObject({ media_key: 'tv:95396', updated_at: 20, deleted_at: null })
    expect(watchlistFromRecord(rec)).toEqual(w)
  })
  it('carries where an entry came from and when it was exported, and nothing made up', () => {
    const e = entry({ source: 'letterboxd', exportedAt: 1234 })
    expect(entryFromRecord(toRecord('entries', e, 'u'))).toEqual(e)
    const odd = entryFromRecord({ id: 'x', data: { mediaKey: 'movie:1', watchedOn: '2026-01-02', source: 'imdb', exportedAt: 'soon' }, updated_at: 1, deleted_at: null })!
    expect('source' in odd || 'exportedAt' in odd).toBe(false)
  })
  it('columns win over data, and missing fields get defaults', () => {
    const out = entryFromRecord({ id: 'x', data: { mediaKey: 'movie:1', watchedOn: '2026-01-02', updatedAt: 1, rating: 14 }, updated_at: 99, deleted_at: null })
    expect(out).toMatchObject({ id: 'x', updatedAt: 99, deletedAt: null, rating: 10, tags: [], liked: false, review: '' })
  })
  it('drops unusable records', () => {
    expect(entryFromRecord({ id: 'x', data: { mediaKey: 'movie:1' }, updated_at: 1, deleted_at: null })).toBeNull()
    expect(entryFromRecord({ id: 'x', data: null, updated_at: 1, deleted_at: null })).toBeNull()
    expect(entryFromRecord({ id: 'x', data: { mediaKey: 'movie:1', watchedOn: '2026-02-30' }, updated_at: 1, deleted_at: null })).toBeNull()
    expect(watchlistFromRecord({ media_key: '', data: {}, updated_at: 1, deleted_at: null })).toBeNull()
  })
})

describe('server time and cursor', () => {
  it('parses PostgREST timestamps', () => {
    const ms = Date.UTC(2026, 10, 30, 14, 2, 0, 123)
    expect(parseServerTime('2026-11-30T14:02:00.123456+00:00')).toBe(ms)
    expect(parseServerTime('2026-11-30 14:02:00.123+00')).toBe(ms)
    expect(parseServerTime('2026-11-30T15:02:00.123+01:00')).toBe(ms)
    expect(parseServerTime('2026-11-30T14:02:00.123')).toBe(ms)
    expect(parseServerTime('nope')).toBeNaN()
    expect(parseServerTime(undefined)).toBeNaN()
  })
  it('pulls from the cursor minus the overlap', () => {
    expect(pullSince(null)).toBe(new Date(0).toISOString())
    const c = Date.UTC(2026, 10, 30, 14, 0, 0)
    expect(pullSince(c)).toBe(new Date(c - PULL_OVERLAP_MS).toISOString())
  })
  it('advances to the max server time and never goes back', () => {
    const a = '2026-11-30T14:00:00.000+00:00'
    const b = '2026-11-30T14:05:00.000+00:00'
    expect(nextCursor(null, [a, b])).toBe(Date.parse('2026-11-30T14:05:00Z'))
    const later = Date.parse('2026-12-01T00:00:00Z')
    expect(nextCursor(later, [a, b])).toBe(later)
    expect(nextCursor(null, [])).toBeNull()
  })
  it('chunks', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunk([], 200)).toEqual([])
  })
})
