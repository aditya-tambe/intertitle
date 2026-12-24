/**
 * Engine against an in-memory fake server (same rules as the SQL: LWW guard
 * on updated_at, server_updated_at stamped per statement, RLS-free).
 * Dexie runs on fake-indexeddb (src/test/setup.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { eraseLocalData } from '../../db/backup'
import { db, type Entry, type SyncedTable, type WatchlistItem } from '../../db/db'
import { deleteEntry, logEntries, logEntry, updateEntry } from '../../db/entries'
import { getMeta, MetaKeys, pullCursorKey, setMeta } from '../../db/meta'
import { dedupeOutbox, pendingCount, readOutbox } from '../../db/outbox'
import { toggleWatchlist } from '../../db/watchlist'
import { resetDb } from '../../test/db'
import { adoptForeignRows, applyPulled, META_SYNC_REJECTED, prepareForUser, pullAll, pushOutbox, retryRejected, syncOnce } from './engine'
import { SyncError } from './remote'
import { holdForOwner } from './owners'
import { recordKey, toRecord, type RemoteRecord } from './merge'
import type { PageAfter, RemoteApi } from './remote'

const USER = 'user-1'

/** Microsecond ISO like PostgREST returns. */
const iso = (ms: number) => new Date(ms).toISOString().replace('Z', '123+00:00')

class FakeServer implements RemoteApi {
  tables: Record<SyncedTable, Map<string, RemoteRecord>> = { entries: new Map(), watchlist: new Map() }
  clock = Date.UTC(2026, 10, 30, 12, 0, 0)
  upserts: { table: SyncedTable; count: number }[] = []
  onUpsert?: () => Promise<void>

  /** One statement = one transaction = one now(). */
  write(table: SyncedTable, records: RemoteRecord[], at = (this.clock += 1000)) {
    for (const r of records) {
      const key = recordKey(table, r)
      const old = this.tables[table].get(key)
      if (old && r.updated_at < old.updated_at) continue // the SQL trigger's LWW guard
      this.tables[table].set(key, { ...r, server_updated_at: iso(at) })
    }
  }

  async upsert(table: SyncedTable, records: RemoteRecord[]) {
    this.upserts.push({ table, count: records.length })
    await this.onUpsert?.()
    this.write(table, JSON.parse(JSON.stringify(records)) as RemoteRecord[])
  }

  async pullPage(table: SyncedTable, since: string, after: PageAfter | null, limit: number) {
    const sinceMs = Date.parse(since)
    const t = (r: RemoteRecord) => r.server_updated_at!
    return [...this.tables[table].values()]
      .filter((r) => Date.parse(t(r).replace('123+00:00', 'Z')) > sinceMs)
      .filter((r) => !after || t(r) > after.ts || (t(r) === after.ts && recordKey(table, r) > after.key))
      .sort((a, b) => (t(a) < t(b) ? -1 : t(a) > t(b) ? 1 : recordKey(table, a) < recordKey(table, b) ? -1 : 1))
      .slice(0, limit)
      .map((r) => JSON.parse(JSON.stringify(r)) as RemoteRecord)
  }
}

// Distinct accession numbers: a pull renumbers duplicates (fixAccessionCollisions), which would queue ops.
let nextNo = 1
const entry = (over: Partial<Entry> = {}): Entry => ({
  id: crypto.randomUUID(),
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
  accession: nextNo++,
  createdAt: 1000,
  updatedAt: 1000,
  deletedAt: null,
  ...over,
})

let server: FakeServer
beforeEach(async () => {
  await resetDb()
  server = new FakeServer()
})

describe('outbox dedupe', () => {
  it('collapses ops per (table, rowKey) and keeps every id and the newest time', async () => {
    const e = await logEntry({ mediaKey: 'movie:1' })
    await updateEntry(e.id, { rating: 6 })
    await updateEntry(e.id, { review: 'Mist on the lake.' })
    await toggleWatchlist('movie:1')
    await toggleWatchlist('movie:1')
    const ops = await readOutbox()
    expect(ops).toHaveLength(5)
    const d = dedupeOutbox(ops)
    expect(d).toHaveLength(2)
    const en = d.find((o) => o.table === 'entries')!
    expect(en.rowKey).toBe(e.id)
    expect(en.ids).toHaveLength(3)
    expect(en.at).toBe(Math.max(...ops.filter((o) => o.table === 'entries').map((o) => o.at)))
    expect(d.find((o) => o.table === 'watchlist')!.ids).toHaveLength(2)
    expect(await pendingCount()).toBe(2)
  })

  it('treats the same key in different tables as different rows', () => {
    const d = dedupeOutbox([
      { id: 1, table: 'entries', rowKey: 'k', at: 1 },
      { id: 2, table: 'watchlist', rowKey: 'k', at: 2 },
      { id: 3, table: 'entries', rowKey: 'k', at: 3 },
    ])
    expect(d).toEqual([
      { table: 'entries', rowKey: 'k', at: 3, ids: [1, 3] },
      { table: 'watchlist', rowKey: 'k', at: 2, ids: [2] },
    ])
  })
})

describe('push', () => {
  it('sends each changed row once (current version) and empties the outbox', async () => {
    const e = await logEntry({ mediaKey: 'movie:1' })
    await updateEntry(e.id, { rating: 7 })
    await toggleWatchlist('tv:95396')
    expect(await pushOutbox(server, USER)).toBe(2)
    expect(await readOutbox()).toHaveLength(0)
    const rec = server.tables.entries.get(e.id)!
    expect((rec.data as Entry).rating).toBe(7)
    expect(rec.user_id).toBe(USER)
    expect(server.tables.watchlist.get('tv:95396')).toBeTruthy()
  })

  it('pushes deletes as tombstones', async () => {
    const e = await logEntry({ mediaKey: 'movie:2' })
    await deleteEntry(e.id)
    await pushOutbox(server, USER)
    expect(server.tables.entries.get(e.id)!.deleted_at).toBeTypeOf('number')
  })

  it('batches 200 rows per upsert', async () => {
    const rows = Array.from({ length: 450 }, (_, i) => entry({ id: `id-${String(i).padStart(4, '0')}` }))
    await db.entries.bulkAdd(rows)
    await db.outbox.bulkAdd(rows.map((r) => ({ table: 'entries' as const, rowKey: r.id, at: 1 })))
    await pushOutbox(server, USER)
    expect(server.upserts.map((u) => u.count)).toEqual([200, 200, 50])
    expect(server.tables.entries.size).toBe(450)
  })

  it('keeps an op that was added while its batch was in flight', async () => {
    const e = await logEntry({ mediaKey: 'movie:3' })
    server.onUpsert = async () => {
      server.onUpsert = undefined
      await updateEntry(e.id, { rating: 2 })
    }
    await pushOutbox(server, USER)
    expect(await pendingCount()).toBe(1)
    await pushOutbox(server, USER)
    expect(await pendingCount()).toBe(0)
    expect((server.tables.entries.get(e.id)!.data as Entry).rating).toBe(2)
  })

  it('acks ops for rows that no longer exist locally', async () => {
    await db.outbox.add({ table: 'entries', rowKey: 'gone', at: 1 })
    await pushOutbox(server, USER)
    expect(server.upserts).toHaveLength(0)
    expect(await pendingCount()).toBe(0)
  })

  it('leaves the outbox alone when the server fails', async () => {
    await logEntry({ mediaKey: 'movie:4' })
    server.onUpsert = async () => {
      throw new Error('Failed to fetch')
    }
    await expect(pushOutbox(server, USER)).rejects.toThrow()
    expect(await pendingCount()).toBe(1)
  })
})

describe('pull + merge', () => {
  it('applies newer remote rows, keeps newer and tied local rows, and never queues an echo', async () => {
    const older = entry({ id: 'a', updatedAt: 1000, rating: 2 })
    const newer = entry({ id: 'b', updatedAt: 9000, rating: 4 })
    const tied = entry({ id: 'c', updatedAt: 5000, rating: 6 })
    await db.entries.bulkAdd([older, newer, tied])
    server.write('entries', [
      toRecord('entries', { ...older, updatedAt: 2000, rating: 10 }, USER),
      toRecord('entries', { ...newer, updatedAt: 3000, rating: 1 }, USER),
      toRecord('entries', { ...tied, rating: 1 }, USER),
      toRecord('entries', entry({ id: 'd', updatedAt: 4000, rating: 8 }), USER),
    ])
    await pullAll(server)
    expect((await db.entries.get('a'))!.rating).toBe(10)
    expect((await db.entries.get('b'))!.rating).toBe(4)
    expect((await db.entries.get('c'))!.rating).toBe(6)
    expect((await db.entries.get('d'))!.rating).toBe(8)
    expect(await readOutbox()).toHaveLength(0)
  })

  it('applies remote tombstones and watchlist rows', async () => {
    const e = entry({ id: 'x', updatedAt: 1000 })
    await db.entries.add(e)
    server.write('entries', [toRecord('entries', { ...e, updatedAt: 2000, deletedAt: 2000 }, USER)])
    const w: WatchlistItem = { mediaKey: 'movie:9', addedAt: 5, note: 'Saturday', updatedAt: 6, deletedAt: null }
    server.write('watchlist', [toRecord('watchlist', w, USER)])
    await pullAll(server)
    expect((await db.entries.get('x'))!.deletedAt).toBe(2000)
    expect(await db.watchlist.get('movie:9')).toEqual(w)
  })

  it('advances the cursor to the max server time and re-reads only the overlap', async () => {
    server.write('entries', [toRecord('entries', entry({ id: 'o' }), USER)])
    server.clock += 60_000
    server.write('entries', [toRecord('entries', entry({ id: 'p' }), USER)])
    await pullAll(server)
    const c1 = (await getMeta<number>(pullCursorKey('entries')))!
    expect(c1).toBe(Date.parse(server.tables.entries.get('p')!.server_updated_at!.replace('123+00:00', 'Z')))
    // Ten minutes later, one more row: it comes back with p (inside the 5s overlap), but not o.
    server.clock += 600_000
    server.write('entries', [toRecord('entries', entry({ id: 'q' }), USER)])
    let pulled = 0
    const pull = server.pullPage.bind(server)
    server.pullPage = async (...args) => {
      const page = await pull(...args)
      pulled += page.length
      return page
    }
    await pullAll(server)
    expect(pulled).toBe(2)
    expect(await getMeta<number>(pullCursorKey('entries'))).toBeGreaterThan(c1)
  })

  it('moves from the old shared cursor to one per table', async () => {
    server.write('entries', [toRecord('entries', entry({ id: 'o' }), USER)], Date.UTC(2026, 0, 1))
    await setMeta(MetaKeys.syncLastPulledAt, Date.UTC(2026, 5, 1))
    await pullAll(server)
    expect(await db.entries.get('o')).toBeUndefined() // older than the old cursor: not read again
    expect(await getMeta(MetaKeys.syncLastPulledAt)).toBeUndefined()
    expect(await getMeta(pullCursorKey('entries'))).toBe(Date.UTC(2026, 5, 1))
    expect(await getMeta(pullCursorKey('watchlist'))).toBe(Date.UTC(2026, 5, 1))
  })

  it('keeps a watchlist change made while a long entries pull is still paging', async () => {
    // a first pull of a big diary: the entries pull needs two pages, the watchlist pull is done after one
    const rows = Array.from({ length: 1001 }, (_, i) => toRecord('entries', entry({ id: `r-${String(i).padStart(5, '0')}` }), USER))
    server.write('entries', rows)
    server.write('watchlist', [toRecord('watchlist', { mediaKey: 'movie:129', addedAt: 1, updatedAt: 1, deletedAt: null }, USER)])
    let watchlistDone!: () => void
    const wlDone = new Promise<void>((r) => (watchlistDone = r))
    let injected = false
    const pull = server.pullPage.bind(server)
    server.pullPage = async (table, since, after, limit) => {
      if (table === 'entries' && after && !injected) {
        injected = true
        await wlDone
        // meanwhile phone B takes it off the watchlist, then logs a film 10s later
        server.clock += 60_000
        server.write('watchlist', [toRecord('watchlist', { mediaKey: 'movie:129', addedAt: 1, updatedAt: 5000, deletedAt: 5000 }, USER)])
        server.clock += 10_000
        server.write('entries', [toRecord('entries', entry({ id: 'late' }), USER)])
      }
      const page = await pull(table, since, after, limit)
      if (table === 'watchlist' && !page.length) watchlistDone()
      return page
    }
    await pullAll(server)
    expect(await db.entries.get('late')).toBeDefined()
    await pullAll(server)
    expect((await db.watchlist.get('movie:129'))!.deletedAt).toBe(5000)
  })

  it('pages through more than one page with identical server times (one big transaction)', async () => {
    const rows = Array.from({ length: 1205 }, (_, i) => toRecord('entries', entry({ id: `r-${String(i).padStart(5, '0')}` }), USER))
    server.write('entries', rows, server.clock + 1000)
    await pullAll(server)
    expect(await db.entries.count()).toBe(1205)
  })

  it('skips malformed records', async () => {
    const n = await applyPulled('entries', [{ id: 'bad', data: { mediaKey: '' }, updated_at: 1, deleted_at: null }])
    expect(n).toBe(0)
    expect(await db.entries.count()).toBe(0)
  })
})

describe('full cycle', () => {
  it('two devices converge (last write wins), via push then pull', async () => {
    // Device A logs and syncs.
    const e = await logEntry({ mediaKey: 'movie:5', rating: 6 })
    await syncOnce(server, USER)
    expect(await getMeta<number>(MetaKeys.syncLastSyncedAt)).toBeTypeOf('number')
    // Device B (simulated on the server) edits it later.
    const remote = server.tables.entries.get(e.id)!
    server.write('entries', [{ ...remote, data: { ...(remote.data as Entry), rating: 10, updatedAt: e.updatedAt + 10_000 }, updated_at: e.updatedAt + 10_000 }])
    await syncOnce(server, USER)
    expect((await db.entries.get(e.id))!.rating).toBe(10)
    expect(await pendingCount()).toBe(0)
  })

  it('an older offline edit does not overwrite a newer one on the server', async () => {
    const e = entry({ id: 'z', updatedAt: 1000, rating: 2 })
    await db.entries.add(e)
    await db.outbox.add({ table: 'entries', rowKey: 'z', at: 1000 })
    server.write('entries', [toRecord('entries', { ...e, updatedAt: 5000, rating: 9 }, USER)])
    await syncOnce(server, USER)
    expect((server.tables.entries.get('z')!.data as Entry).rating).toBe(9)
    expect((await db.entries.get('z'))!.rating).toBe(9)
  })
})

describe('first sign-in', () => {
  it('seeds the outbox from every local row and resets the cursor, once per account', async () => {
    await db.entries.bulkAdd([entry({ id: 'l1' }), entry({ id: 'l2', deletedAt: 5, updatedAt: 5 })])
    await db.watchlist.add({ mediaKey: 'movie:7', addedAt: 1, updatedAt: 1, deletedAt: null })
    await setMeta(MetaKeys.syncLastPulledAt, 123)
    await setMeta(pullCursorKey('watchlist'), 123)
    expect(await prepareForUser(USER)).toBe(true)
    expect(await pendingCount()).toBe(3)
    expect(await getMeta(MetaKeys.syncLastPulledAt)).toBeUndefined()
    expect(await getMeta(pullCursorKey('watchlist'))).toBeUndefined()
    await syncOnce(server, USER)
    expect(server.tables.entries.size).toBe(2)
    expect(server.tables.watchlist.size).toBe(1)
    expect(await prepareForUser(USER)).toBe(false)
    expect(await pendingCount()).toBe(0)
    // A different account on the same device: the rows belong to the first account, so they
    // are not uploaded into this one (privacy on shared devices) and nothing is queued.
    expect(await prepareForUser('user-2')).toBe(true)
    expect(await pendingCount()).toBe(0)
    expect(await getMeta(MetaKeys.syncLastPulledAt)).toBeUndefined()
  })

  it("never uploads another account's kept rows, across sign-outs and edits", async () => {
    // A logs, syncs, signs out with "Keep here" (sync.userId goes, the local owner stays).
    await db.entries.add(entry({ id: 'a1' }))
    await db.watchlist.add({ mediaKey: 'movie:7', addedAt: 1, updatedAt: 1, deletedAt: null })
    await prepareForUser('A')
    await syncOnce(server, 'A')
    await db.meta.delete('sync.userId')
    // B signs in: nothing of A's is queued.
    const bServer = new FakeServer()
    expect(await prepareForUser('B')).toBe(true)
    expect(await pendingCount()).toBe(0)
    // B logs its own film and edits one of A's rows (B can see it in the Diary).
    const b1 = await logEntry({ mediaKey: 'movie:8' })
    await updateEntry('a1', { rating: 3 })
    await syncOnce(bServer, 'B')
    expect([...bServer.tables.entries.keys()]).toEqual([b1.id])
    expect(bServer.tables.watchlist.size).toBe(0)
    // B signs out with "Keep", then signs in again: still only B's rows are seeded.
    await db.meta.delete('sync.userId')
    expect(await prepareForUser('B')).toBe(true)
    expect((await readOutbox()).map((o) => o.rowKey)).toEqual([b1.id])
    await syncOnce(bServer, 'B')
    expect([...bServer.tables.entries.keys()]).toEqual([b1.id])
    // A signs back in: A's rows are A's again and get pushed; B's are now held for B.
    await db.meta.delete('sync.userId')
    expect(await prepareForUser('A')).toBe(true)
    expect(new Set((await readOutbox()).map((o) => o.rowKey))).toEqual(new Set(['a1', 'movie:7']))
  })
})

describe('erasing this device while signed in', () => {
  it("brings the account's copy back without uploading it again", async () => {
    const e = await logEntry({ mediaKey: 'movie:1', rating: 8 })
    await prepareForUser(USER)
    await syncOnce(server, USER)
    const before = server.upserts.length
    await eraseLocalData()
    expect(await db.entries.count()).toBe(0)
    // the cursor is gone, so everything comes down; the device is still this account's, so nothing is re-seeded
    await syncOnce(server, USER)
    expect((await db.entries.get(e.id))?.rating).toBe(8)
    expect(await prepareForUser(USER)).toBe(false)
    await syncOnce(server, USER)
    expect(server.upserts.length).toBe(before)
  })
})

describe('duplicates across devices and accounts', () => {
  const live = async () => (await db.entries.toArray()).filter((e) => !e.deletedAt)
  const serverLive = (s: FakeServer) => [...s.tables.entries.values()].filter((r) => !r.deleted_at).map((r) => r.data as Entry)

  it('a device that imports what the account already has merges it instead of uploading it twice', async () => {
    // The account already has this watch (logged on another phone, random id), without a review.
    const r = entry({ id: 'r1', mediaKey: 'movie:603', watchedOn: '2026-11-30', rating: 8, review: '' })
    server.write('entries', [toRecord('entries', r, USER)])
    // This phone imports Letterboxd before signing in: the same watch (with a review) and a new one.
    await logEntries(
      [
        { mediaKey: 'movie:603', watchedOn: '2026-11-30', rating: 8, review: 'Mist on the lake.' },
        { mediaKey: 'movie:604', watchedOn: '2026-11-29', rating: 6 },
      ],
      { skipExisting: true },
    )
    await prepareForUser(USER)
    await syncOnce(server, USER)
    const onServer = serverLive(server)
    expect(onServer.map((e) => e.mediaKey).sort()).toEqual(['movie:603', 'movie:604'])
    expect(onServer.find((e) => e.mediaKey === 'movie:603')!.review).toBe('Mist on the lake.') // kept what only this phone had
    expect((await live()).map((e) => e.mediaKey).sort()).toEqual(['movie:603', 'movie:604'])
    expect(await pendingCount()).toBe(0)
    // Nothing more happens on the next cycle.
    await syncOnce(server, USER)
    expect(serverLive(server)).toHaveLength(2)
  })

  it('two phones importing the same export store each watch once', async () => {
    const rows = [
      { mediaKey: 'movie:1', watchedOn: '2026-01-02', rating: 7 },
      { mediaKey: 'movie:1', watchedOn: '2026-01-02', rating: 9, rewatch: true }, // a real same-day rewatch
      { mediaKey: 'movie:2', watchedOn: '2026-02-03', rating: 5 },
    ]
    const a = await logEntries(rows, { skipExisting: true })
    await prepareForUser(USER)
    await syncOnce(server, USER)
    // Phone B: a fresh database, the same export, the same account.
    await resetDb()
    const b = await logEntries(rows, { skipExisting: true })
    expect(b.map((e) => e.id)).toEqual(a.map((e) => e.id)) // same rows, same ids
    await prepareForUser(USER)
    await syncOnce(server, USER)
    expect(serverLive(server)).toHaveLength(3)
    expect(await live()).toHaveLength(3)
  })

  it('keeps two real same-day watches when the account has only one of them', async () => {
    server.write('entries', [toRecord('entries', entry({ id: 'r1', mediaKey: 'movie:9', watchedOn: '2026-03-01' }), USER)])
    await db.entries.bulkAdd([entry({ id: 'l1', mediaKey: 'movie:9', watchedOn: '2026-03-01' }), entry({ id: 'l2', mediaKey: 'movie:9', watchedOn: '2026-03-01' })])
    await prepareForUser(USER)
    await syncOnce(server, USER)
    expect(serverLive(server)).toHaveLength(2)
    expect(await live()).toHaveLength(2)
  })

  it('films logged after a "keep a copy here" sign-out go to the next account, and kept ones can be moved over', async () => {
    await db.entries.add(entry({ id: 'a1', mediaKey: 'movie:1' }))
    await prepareForUser('A')
    await syncOnce(server, 'A')
    // A signs out and keeps a copy (auth.signOut): A's rows are held for A; the device has no owner.
    await holdForOwner('A')
    await db.meta.bulkDelete(['sync.localOwner', 'sync.userId'])
    const later = await logEntry({ mediaKey: 'movie:2' }) // logged while signed out
    // B signs in: the film logged while signed out is B's; A's film is not uploaded.
    const bServer = new FakeServer()
    await prepareForUser('B')
    await syncOnce(bServer, 'B')
    expect([...bServer.tables.entries.keys()]).toEqual([later.id])
    // "they're mine, move them here"
    expect(await adoptForeignRows()).toBe(1)
    await syncOnce(bServer, 'B')
    expect(new Set(bServer.tables.entries.keys())).toEqual(new Set([later.id, 'a1']))
    expect(await getMeta('sync.foreignRows')).toBeUndefined()
  })
})

describe('rows the server refuses', () => {
  it('are counted, and "try again" sends them once the server takes them', async () => {
    await prepareForUser(USER)
    const bad = await logEntry({ mediaKey: 'movie:7' })
    const good = await logEntry({ mediaKey: 'movie:8' })
    let refuse = true
    const real = server.upsert.bind(server)
    server.upsert = async (table, records) => {
      if (refuse && records.some((r) => recordKey(table, r) === bad.id)) throw new SyncError('bad row', false, true)
      return real(table, records)
    }
    await syncOnce(server, USER)
    expect([...server.tables.entries.keys()]).toEqual([good.id])
    expect(await getMeta(META_SYNC_REJECTED)).toEqual([`entries:${bad.id}`])
    expect(await pendingCount()).toBe(0) // not stuck in the queue
    refuse = false
    expect(await retryRejected()).toBe(1)
    expect(await getMeta(META_SYNC_REJECTED)).toBeUndefined()
    await syncOnce(server, USER)
    expect(new Set(server.tables.entries.keys())).toEqual(new Set([good.id, bad.id]))
  })
})
