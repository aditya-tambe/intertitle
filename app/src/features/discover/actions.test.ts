import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { logEntry, subscribeEntryLogged } from '../../db/entries'
import { addToWatchlist, isOnWatchlist } from '../../db/watchlist'
import { resetDb } from '../../test/db'
import { keepOnWatchlist, logEpisode, takeOffWatchlistAfterLog } from './actions'

beforeEach(resetDb)

describe('watchlist prompt after a log', () => {
  it('takes a logged film off the watchlist, and Undo puts it back with its note', async () => {
    await addToWatchlist('movie:1', { note: 'Ravi says yes', addedAt: 1000 })
    const e = await logEntry({ mediaKey: 'movie:1', rating: 9 })
    expect(await takeOffWatchlistAfterLog(e)).toBe(true)
    expect(await isOnWatchlist('movie:1')).toBe(false)
    const row = await db.watchlist.get('movie:1')
    expect(row?.deletedAt).not.toBeNull() // soft delete, never hard
    await keepOnWatchlist('movie:1')
    const back = await db.watchlist.get('movie:1')
    expect(back).toMatchObject({ deletedAt: null, addedAt: 1000, note: 'Ravi says yes' })
  })

  it('does nothing for films that are not on the watchlist', async () => {
    const e = await logEntry({ mediaKey: 'movie:2' })
    expect(await takeOffWatchlistAfterLog(e)).toBe(false)
    expect(await db.watchlist.count()).toBe(0)
  })

  it('queues every change in the outbox', async () => {
    await addToWatchlist('movie:3')
    const before = await db.outbox.where('table').equals('watchlist').count()
    const e = await logEntry({ mediaKey: 'movie:3' })
    await takeOffWatchlistAfterLog(e)
    expect(await db.outbox.where('table').equals('watchlist').count()).toBe(before + 1)
  })

  it('runs from the logged event', async () => {
    await addToWatchlist('movie:4')
    const done = new Promise<boolean>((resolve) => {
      const off = subscribeEntryLogged((entry) => {
        off()
        void takeOffWatchlistAfterLog(entry).then(resolve)
      })
    })
    await logEntry({ mediaKey: 'movie:4' })
    expect(await done).toBe(true)
    expect(await isOnWatchlist('movie:4')).toBe(false)
  })
})

describe('one-tap episode log', () => {
  it('logs an unrated episode entry for today', async () => {
    const e = await logEpisode('tv:95396', 1, 2)
    expect(e).toMatchObject({ mediaKey: 'tv:95396', season: 1, episode: 2, rating: null, accession: 1 })
    expect(await db.entries.count()).toBe(1)
  })

  it('takes a watch date when given one (Today passes the log sheet\'s default day)', async () => {
    const e = await logEpisode('tv:1399', 1, 4, '2026-12-22')
    expect(e).toMatchObject({ season: 1, episode: 4, watchedOn: '2026-12-22' })
  })
})
