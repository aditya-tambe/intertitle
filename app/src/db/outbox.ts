/**
 * The outbox: one row per local change waiting to be pushed to the server.
 * Repos add rows inside their own write transaction (see `queue`). The sync
 * engine (features/sync) reads, dedupes and acknowledges them here.
 */
import type { Transaction } from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type OutboxOp, type SyncedTable } from './db'

/*
 * When nothing will drain the outbox (no Supabase env vars on this copy, or
 * sync configured but no account signed in on this device), it would grow by
 * one row per write forever (5,000+ after an import) and every pending count
 * would scan it. The sync engine turns queueing off then and clears what is
 * there. Nothing is lost: the first sign-in seeds the outbox from every row.
 */
let enabled = true
export function setOutboxEnabled(on: boolean): void {
  enabled = on
  if (!on) void db.outbox.clear().catch(() => undefined)
}
export const outboxEnabled = () => enabled

/** Add an outbox row. Call ONLY inside a db.transaction that includes db.outbox. */
export function queue(table: SyncedTable, rowKey: string, at = Date.now()) {
  if (!enabled) return Promise.resolve(undefined)
  return db.outbox.add({ table, rowKey, at })
}

/** Add many outbox rows (imports, restores). Same rule as queue(). */
export function queueMany(rows: { table: SyncedTable; rowKey: string; at: number }[]) {
  if (!enabled || !rows.length) return Promise.resolve(undefined)
  return db.outbox.bulkAdd(rows)
}

/** Every waiting op, oldest first. */
export function readOutbox(): Promise<OutboxOp[]> {
  return db.outbox.orderBy('at').toArray()
}

/**
 * Collapse ops to one per (table, rowKey), keeping the newest `at`
 * and every op id that the collapsed row stands for (to ack them all).
 */
export function dedupeOutbox(ops: OutboxOp[]): { table: SyncedTable; rowKey: string; at: number; ids: number[] }[] {
  const map = new Map<string, { table: SyncedTable; rowKey: string; at: number; ids: number[] }>()
  for (const op of ops) {
    const k = `${op.table}\u0000${op.rowKey}`
    const cur = map.get(k)
    if (cur) {
      cur.at = Math.max(cur.at, op.at)
      if (op.id != null) cur.ids.push(op.id)
    } else {
      map.set(k, { table: op.table, rowKey: op.rowKey, at: op.at, ids: op.id != null ? [op.id] : [] })
    }
  }
  return [...map.values()]
}

/** Remove acknowledged ops (after a successful push). */
export function ackOutbox(ids: number[]): Promise<void> {
  return db.outbox.bulkDelete(ids)
}

/** Count of distinct rows waiting to sync. */
export async function pendingCount(): Promise<number> {
  return dedupeOutbox(await db.outbox.toArray()).length
}

/** Live count of distinct rows waiting to sync (0 without a query when sync is off). */
export function usePendingCount(): number {
  return useLiveQuery(() => (enabled ? pendingCount() : 0), [], 0)
}

/**
 * First sign-in with local data: queue every entry and watchlist row (deleted
 * ones too), or only the rows in `only` (the ones that belong to the account
 * signing in, see features/sync/owners.ts).
 */
export function seedOutboxFromAll(only?: { entries: string[]; watchlist: string[] }): Promise<void> {
  return db.transaction('rw', db.entries, db.watchlist, db.outbox, async () => {
    const t = Date.now()
    const ids = only ? only.entries : ((await db.entries.toCollection().primaryKeys()) as string[])
    const keys = only ? only.watchlist : ((await db.watchlist.toCollection().primaryKeys()) as string[])
    await db.outbox.bulkAdd([
      ...ids.map((rowKey) => ({ table: 'entries' as const, rowKey, at: t })),
      ...keys.map((rowKey) => ({ table: 'watchlist' as const, rowKey, at: t })),
    ])
  })
}

/**
 * Subscribe to outbox writes (fires after the writing transaction commits).
 * The sync scheduler uses this for its 2s debounced push. Returns unsubscribe.
 */
export function subscribeOutbox(cb: () => void): () => void {
  // One 'complete' listener per transaction, not one per created row: an import
  // writes thousands of outbox rows in a handful of transactions.
  const seen = new WeakSet<Transaction>()
  const listener = (_pk: number | undefined, _obj: OutboxOp, tx: Transaction) => {
    if (seen.has(tx)) return
    seen.add(tx)
    tx.on('complete', () => queueMicrotask(cb))
  }
  db.outbox.hook('creating', listener)
  return () => db.outbox.hook.creating.unsubscribe(listener)
}
