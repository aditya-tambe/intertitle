/**
 * Which account the rows on this device belong to (privacy on a shared device).
 *
 * META_LOCAL_OWNER (auth.ts) names the account that owns every row NOT listed
 * here. When a different account signs in, the rows held so far are recorded
 * under their owner in META_FOREIGN_ROWS before the new account takes over, so
 * they are never uploaded into it: not on first sign-in (seeding), not on a
 * later sign-in of the same account, and not when the new account edits one of
 * them. When the owner signs in again, its rows are released back to it.
 * Erasing local data deletes the record along with the rows.
 *
 * Device meta (the `sync.` prefix): never in a backup, never restored.
 */
import { db, type SyncedTable } from '../../db/db'
import { deleteMeta, getMeta, setMeta } from '../../db/meta'

export const META_FOREIGN_ROWS = 'sync.foreignRows'

/** owner account id → that account's rows on this device. */
export type ForeignRows = Record<string, { entries: string[]; watchlist: string[] }>

export async function getForeignRows(): Promise<ForeignRows> {
  const v = await getMeta<ForeignRows>(META_FOREIGN_ROWS)
  return v && typeof v === 'object' ? v : {}
}

async function saveForeignRows(f: ForeignRows): Promise<void> {
  if (Object.keys(f).length) await setMeta(META_FOREIGN_ROWS, f)
  else await deleteMeta(META_FOREIGN_ROWS)
}

/** Every row key held for another account, per table. */
export function foreignSets(f: ForeignRows): Record<SyncedTable, Set<string>> {
  const out: Record<SyncedTable, Set<string>> = { entries: new Set(), watchlist: new Set() }
  for (const o of Object.values(f)) {
    for (const id of o.entries ?? []) out.entries.add(id)
    for (const k of o.watchlist ?? []) out.watchlist.add(k)
  }
  return out
}

/**
 * `userId` takes over this device from `owner` (undefined: rows made while
 * nobody had signed in, which the first account adopts). Records the rows
 * that belong to `owner`, releases the rows held for `userId`, and returns
 * the rows that are now `userId`'s (to seed the outbox with).
 */
export async function handOver(owner: string | undefined, userId: string): Promise<{ entries: string[]; watchlist: string[] }> {
  const f = await getForeignRows()
  const ids = (await db.entries.toCollection().primaryKeys()) as string[]
  const keys = (await db.watchlist.toCollection().primaryKeys()) as string[]
  if (owner && owner !== userId) {
    const held = foreignSets(f)
    const mine = f[owner] ?? { entries: [], watchlist: [] }
    f[owner] = {
      entries: [...mine.entries, ...ids.filter((id) => !held.entries.has(id))],
      watchlist: [...mine.watchlist, ...keys.filter((k) => !held.watchlist.has(k))],
    }
  }
  delete f[userId]
  await saveForeignRows(f)
  const held = foreignSets(f)
  return { entries: ids.filter((id) => !held.entries.has(id)), watchlist: keys.filter((k) => !held.watchlist.has(k)) }
}

/**
 * Rows pulled from the signed-in account replaced these local rows (a pulled
 * watchlist row for a film another account also kept): they are this
 * account's now.
 */
export async function claimRows(table: SyncedTable, keys: string[]): Promise<void> {
  if (!keys.length) return
  const f = await getForeignRows()
  if (!Object.keys(f).length) return
  const drop = new Set(keys)
  let changed = false
  for (const o of Object.values(f)) {
    const before = o[table].length
    o[table] = o[table].filter((k) => !drop.has(k))
    changed ||= o[table].length !== before
  }
  if (changed) await saveForeignRows(f)
}

/**
 * Sign-out with "keep a copy here": every row on this device not already held for someone else is recorded
 * as `owner`'s. Rows logged after this (signed out) belong to nobody, so the next account to sign in adopts
 * them, instead of them being filed under the account that just left.
 */
export async function holdForOwner(owner: string): Promise<void> {
  const f = await getForeignRows()
  const held = foreignSets(f)
  const ids = (await db.entries.toCollection().primaryKeys()) as string[]
  const keys = (await db.watchlist.toCollection().primaryKeys()) as string[]
  const mine = f[owner] ?? { entries: [], watchlist: [] }
  f[owner] = {
    entries: [...mine.entries, ...ids.filter((id) => !held.entries.has(id))],
    watchlist: [...mine.watchlist, ...keys.filter((k) => !held.watchlist.has(k))],
  }
  await saveForeignRows(f)
}

/** Live: how many rows this device holds for other accounts. */
export function countForeign(f: ForeignRows): { entries: number; watchlist: number } {
  const s = foreignSets(f)
  return { entries: s.entries.size, watchlist: s.watchlist.size }
}

/** Forget every other account's claim on rows here; returns the rows released (to queue for this account). */
export async function releaseAllForeign(): Promise<{ entries: string[]; watchlist: string[] }> {
  const s = foreignSets(await getForeignRows())
  await saveForeignRows({})
  // only rows that still exist here
  const ids = new Set((await db.entries.toCollection().primaryKeys()) as string[])
  const keys = new Set((await db.watchlist.toCollection().primaryKeys()) as string[])
  return { entries: [...s.entries].filter((id) => ids.has(id)), watchlist: [...s.watchlist].filter((k) => keys.has(k)) }
}
