/**
 * Watchlist repo. Like entries, every write queues an outbox row in the same
 * transaction, and removal is a soft delete (deletedAt).
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { alive, db, type WatchlistItem } from './db'
import { queue, queueMany } from './outbox'
import { stampAfter } from './entries'

const now = () => Date.now()

/** Put (add or revive) a watchlist row. Keeps the original addedAt when reviving. */
export async function addToWatchlist(mediaKey: string, opts: { note?: string; addedAt?: number } = {}): Promise<void> {
  await db.transaction('rw', db.watchlist, db.outbox, async () => {
    const cur = await db.watchlist.get(mediaKey)
    // Never older than the stored row, even with a clock behind the device that wrote it.
    const t = stampAfter(cur?.updatedAt)
    const row: WatchlistItem = {
      mediaKey,
      addedAt: opts.addedAt ?? (cur && !cur.deletedAt ? cur.addedAt : t),
      note: opts.note ?? cur?.note,
      updatedAt: t,
      deletedAt: null,
    }
    await db.watchlist.put(row)
    await queue('watchlist', mediaKey, t)
  })
}

/** Soft-remove. Undo with restoreWatchlistItem(mediaKey). */
export async function removeFromWatchlist(mediaKey: string): Promise<void> {
  await db.transaction('rw', db.watchlist, db.outbox, async () => {
    const cur = await db.watchlist.get(mediaKey)
    if (!cur || cur.deletedAt) return
    const t = stampAfter(cur.updatedAt)
    await db.watchlist.update(mediaKey, { deletedAt: t, updatedAt: t })
    await queue('watchlist', mediaKey, t)
  })
}

/** Clears deletedAt, keeping the original addedAt and note (Undo of remove). */
export async function restoreWatchlistItem(mediaKey: string): Promise<void> {
  await db.transaction('rw', db.watchlist, db.outbox, async () => {
    const cur = await db.watchlist.get(mediaKey)
    if (!cur) return
    const t = stampAfter(cur.updatedAt)
    await db.watchlist.update(mediaKey, { deletedAt: null, updatedAt: t })
    await queue('watchlist', mediaKey, t)
  })
}

/** Toggle. Returns the NEW state (true = now on the watchlist). */
export async function toggleWatchlist(mediaKey: string): Promise<boolean> {
  const on = await isOnWatchlist(mediaKey)
  if (on) await removeFromWatchlist(mediaKey)
  else await addToWatchlist(mediaKey)
  return !on
}

export async function setWatchlistNote(mediaKey: string, note: string): Promise<void> {
  await db.transaction('rw', db.watchlist, db.outbox, async () => {
    const cur = await db.watchlist.get(mediaKey)
    if (!cur) return
    const t = stampAfter(cur.updatedAt)
    await db.watchlist.update(mediaKey, { note, updatedAt: t })
    await queue('watchlist', mediaKey, t)
  })
}

/** Bulk add (Letterboxd import). Existing live rows are left untouched. Returns how many were added. */
export async function bulkAddWatchlist(items: { mediaKey: string; addedAt?: number; note?: string }[]): Promise<number> {
  return db.transaction('rw', db.watchlist, db.outbox, async () => {
    const t = now()
    const rows: WatchlistItem[] = []
    for (const it of items) {
      const cur = await db.watchlist.get(it.mediaKey)
      if ((cur && !cur.deletedAt) || rows.some((r) => r.mediaKey === it.mediaKey)) continue
      rows.push({ mediaKey: it.mediaKey, addedAt: it.addedAt ?? t, note: it.note ?? cur?.note, updatedAt: Math.max(t, stampAfter(cur?.updatedAt)), deletedAt: null })
    }
    await db.watchlist.bulkPut(rows)
    await queueMany(rows.map((r) => ({ table: 'watchlist' as const, rowKey: r.mediaKey, at: t })))
    return rows.length
  })
}

export async function isOnWatchlist(mediaKey: string): Promise<boolean> {
  const row = await db.watchlist.get(mediaKey)
  return !!row && !row.deletedAt
}

/** Live: is this media on the watchlist? (false while loading or without a key) */
export function useOnWatchlist(mediaKey: string | undefined): boolean {
  return useLiveQuery(async () => (mediaKey ? isOnWatchlist(mediaKey) : false), [mediaKey], false)
}

/** Live watchlist, newest added first. undefined while loading. */
export function useWatchlist(): WatchlistItem[] | undefined {
  return useLiveQuery(async () => (await db.watchlist.filter(alive).toArray()).sort((a, b) => b.addedAt - a.addedAt), [])
}
