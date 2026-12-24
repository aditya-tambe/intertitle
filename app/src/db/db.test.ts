import { beforeEach, describe, expect, it } from 'vitest'
import { resetDb } from '../test/db'
import { db } from './db'
import { deleteEntry, logEntries, logEntry, markExported, restoreEntry, subscribeEntryLogged, updateEntry, allTags } from './entries'
import { addToWatchlist, bulkAddWatchlist, isOnWatchlist, removeFromWatchlist, restoreWatchlistItem, setWatchlistNote, toggleWatchlist } from './watchlist'
import { getMeta, setMeta, deleteMeta } from './meta'
import { ackOutbox, dedupeOutbox, pendingCount, readOutbox, seedOutboxFromAll } from './outbox'
import { applyRemote, eraseLocalData, exportBackup, restoreBackup } from './backup'
import { cacheSummary, putMedia } from './media'

beforeEach(resetDb)

describe('markExported', () => {
  beforeEach(resetDb)
  it('stamps the rows, newer than before, and queues them to sync', async () => {
    const e = await logEntry({ mediaKey: 'movie:1' })
    await ackOutbox((await readOutbox()).map((o) => o.id!))
    await markExported([e.id, 'gone'], 777)
    const after = (await db.entries.get(e.id))!
    expect(after.exportedAt).toBe(777)
    expect(after.updatedAt).toBeGreaterThan(e.updatedAt - 1)
    expect((await readOutbox()).map((o) => o.rowKey)).toEqual([e.id])
  })
})

describe('entries repo', () => {
  it('logs with accession numbers, rewatch detection and an outbox row', async () => {
    const a = await logEntry({ mediaKey: 'movie:1', rating: 9 })
    const b = await logEntry({ mediaKey: 'movie:1' })
    expect(a.accession).toBe(1)
    expect(b.accession).toBe(2)
    expect(a.rewatch).toBe(false)
    expect(b.rewatch).toBe(true)
    expect((await readOutbox()).length).toBe(2)
  })
  it('TV episodes only count as rewatches of the same episode', async () => {
    await logEntry({ mediaKey: 'tv:9', season: 1, episode: 1 })
    const e2 = await logEntry({ mediaKey: 'tv:9', season: 1, episode: 2 })
    expect(e2.rewatch).toBe(false)
  })
  it('bulk-logging a season marks no episode as a rewatch, but a repeated episode is one', async () => {
    const eps = [1, 2, 3, 4].map((episode) => ({ mediaKey: 'tv:95396', season: 1, episode }))
    expect((await logEntries(eps)).map((e) => e.rewatch)).toEqual([false, false, false, false])
    expect((await logEntries([eps[0], eps[0]])).map((e) => e.rewatch)).toEqual([true, true])
    const fresh = [{ mediaKey: 'tv:1', season: 2, episode: 1 }, { mediaKey: 'tv:1', season: 2, episode: 1 }]
    expect((await logEntries(fresh)).map((e) => e.rewatch)).toEqual([false, true])
  })
  it('stamps an edit after the stored updatedAt even when the clock is behind', async () => {
    const e = await logEntry({ mediaKey: 'movie:30' })
    const ahead = Date.now() + 60_000 // written by a device whose clock is a minute ahead
    await db.entries.update(e.id, { updatedAt: ahead })
    await updateEntry(e.id, { rating: 4 })
    expect((await db.entries.get(e.id))!.updatedAt).toBe(ahead + 1)
    await addToWatchlist('movie:31')
    await db.watchlist.update('movie:31', { updatedAt: ahead })
    await setWatchlistNote('movie:31', 'later')
    expect((await db.watchlist.get('movie:31'))!.updatedAt).toBe(ahead + 1)
  })
  it('soft-deletes and restores', async () => {
    const e = await logEntry({ mediaKey: 'movie:2' })
    await deleteEntry(e.id)
    expect((await db.entries.get(e.id))?.deletedAt).not.toBeNull()
    await restoreEntry(e.id)
    expect((await db.entries.get(e.id))?.deletedAt).toBeNull()
    expect(await db.entries.count()).toBe(1)
  })
  it('updates bump updatedAt and queue', async () => {
    const e = await logEntry({ mediaKey: 'movie:3' })
    await new Promise((r) => setTimeout(r, 2))
    await updateEntry(e.id, { tags: ['cinema'] })
    const u = await db.entries.get(e.id)
    expect(u?.tags).toEqual(['cinema'])
    expect(u!.updatedAt).toBeGreaterThan(e.updatedAt)
    expect(await allTags()).toEqual(['cinema'])
  })
  it('emits the logged event', async () => {
    const seen: string[] = []
    const off = subscribeEntryLogged((e) => seen.push(e.mediaKey))
    await logEntry({ mediaKey: 'movie:4' })
    off()
    await logEntry({ mediaKey: 'movie:5' })
    expect(seen).toEqual(['movie:4'])
  })
  it('bulk logs idempotently with skipExisting', async () => {
    const rows = [
      { mediaKey: 'movie:10', watchedOn: '2026-01-02', rating: 8 },
      { mediaKey: 'movie:11', watchedOn: '2026-01-03' },
      { mediaKey: 'movie:11', watchedOn: '2026-01-03' },
    ]
    const first = await logEntries(rows, { skipExisting: true })
    expect(first.length).toBe(2)
    const again = await logEntries(rows, { skipExisting: true })
    expect(again.length).toBe(0)
    expect(await db.entries.count()).toBe(2)
  })

  it('keeps a same-day rewatch from one import, and still re-imports idempotently', async () => {
    const rows = [
      { mediaKey: 'movie:20', watchedOn: '2026-02-01', rating: 8 },
      { mediaKey: 'movie:20', watchedOn: '2026-02-01', rating: 9, rewatch: true },
    ]
    expect((await logEntries(rows, { skipExisting: true })).length).toBe(2)
    expect((await logEntries(rows, { skipExisting: true })).length).toBe(0)
    expect(await db.entries.where('mediaKey').equals('movie:20').count()).toBe(2)
  })
})

describe('watchlist repo', () => {
  it('toggles and returns the new state', async () => {
    expect(await toggleWatchlist('movie:1')).toBe(true)
    expect(await isOnWatchlist('movie:1')).toBe(true)
    expect(await toggleWatchlist('movie:1')).toBe(false)
    expect(await isOnWatchlist('movie:1')).toBe(false)
    expect(await db.watchlist.count()).toBe(1) // soft
  })
  it('restores with the original addedAt and note', async () => {
    await addToWatchlist('movie:2', { addedAt: 1000, note: 'with Ana' })
    await removeFromWatchlist('movie:2')
    await restoreWatchlistItem('movie:2')
    const row = await db.watchlist.get('movie:2')
    expect(row?.addedAt).toBe(1000)
    expect(row?.note).toBe('with Ana')
    await setWatchlistNote('movie:2', 'solo')
    expect((await db.watchlist.get('movie:2'))?.note).toBe('solo')
  })
  it('bulk adds without duplicates', async () => {
    await addToWatchlist('movie:3')
    expect(await bulkAddWatchlist([{ mediaKey: 'movie:3' }, { mediaKey: 'movie:4' }, { mediaKey: 'movie:4' }])).toBe(1)
  })
})

describe('meta + outbox + backup', () => {
  it('stores meta', async () => {
    await setMeta('x', { a: 1 })
    expect(await getMeta<{ a: number }>('x')).toEqual({ a: 1 })
    await deleteMeta('x')
    expect(await getMeta('x')).toBeUndefined()
  })
  it('dedupes outbox ops per row and acks them', async () => {
    const e = await logEntry({ mediaKey: 'movie:1' })
    await updateEntry(e.id, { rating: 6 })
    await toggleWatchlist('movie:1')
    const d = dedupeOutbox(await readOutbox())
    expect(d.length).toBe(2)
    expect(await pendingCount()).toBe(2)
    await ackOutbox(d.flatMap((x) => x.ids))
    expect(await pendingCount()).toBe(0)
    await seedOutboxFromAll()
    expect(await pendingCount()).toBe(2)
  })
  it('applyRemote writes without queueing', async () => {
    const e = await logEntry({ mediaKey: 'movie:1' })
    await ackOutbox((await readOutbox()).map((o) => o.id!))
    await applyRemote('entries', [{ ...e, rating: 4, updatedAt: e.updatedAt + 10 }])
    expect((await db.entries.get(e.id))?.rating).toBe(4)
    expect(await pendingCount()).toBe(0)
  })
  it('backs up and restores (merge keeps newer local rows)', async () => {
    const e = await logEntry({ mediaKey: 'movie:1', rating: 6 })
    await addToWatchlist('movie:2')
    const b = await exportBackup()
    await setMeta('onboarding.done', true)
    await setMeta('import.lastRun', { at: 1, created: 1 })
    await eraseLocalData()
    expect(await db.entries.count()).toBe(0)
    expect(await getMeta('onboarding.done')).toBe(true) // preferences survive an erase
    expect(await getMeta('import.lastRun')).toBeUndefined()
    const res = await restoreBackup(b)
    expect(res).toEqual({ entries: 1, watchlist: 1 })
    expect((await db.entries.get(e.id))?.rating).toBe(6)
    expect(await pendingCount()).toBe(2)
  })
})

describe('media cache', () => {
  it('caches stubs without overwriting richer rows and keeps episodes on merge', async () => {
    await putMedia({ key: 'tv:1', type: 'tv', tmdbId: 1, title: 'Show', fetchedAt: 1, detailed: true, seasons: [{ number: 1, name: 'S1', episodeCount: 1, episodes: [{ number: 1, name: 'Pilot', airDate: null, runtime: 50 }] }] })
    await cacheSummary({ key: 'tv:1', type: 'tv', tmdbId: 1, title: 'Other', originalTitle: 'Other', posterPath: null })
    expect((await db.media.get('tv:1'))?.title).toBe('Show')
    await putMedia({ key: 'tv:1', type: 'tv', tmdbId: 1, title: 'Show 2', fetchedAt: 2, detailed: true, seasons: [{ number: 1, name: 'S1', episodeCount: 1 }] })
    const m = await db.media.get('tv:1')
    expect(m?.title).toBe('Show 2')
    expect(m?.seasons?.[0].episodes?.[0].name).toBe('Pilot')
  })
})
