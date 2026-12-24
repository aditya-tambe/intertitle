/**
 * Pure sync logic (PLAN §3.3), unit-tested in merge.test.ts:
 *  - mergeRow: last-write-wins on updatedAt, the LOCAL row wins ties,
 *    tombstones (deletedAt) are ordinary writes and merge the same way.
 *  - the wire shape: local rows <-> server records (`data jsonb` + columns).
 *  - server-time parsing, pull cursors and batching.
 * No Dexie, no Supabase, no DOM.
 */
import type { Entry, Synced, SyncedTable, WatchlistItem } from '../../db/db'
import { clampRating } from '../../lib/rating'
import { isValidLocalDate } from '../../lib/dates'

/** Rows per upsert request. */
export const PUSH_BATCH = 200
/** Rows per pull page (PostgREST's default max-rows is 1000). */
export const PULL_PAGE = 1000
/** Pull re-reads this much before the cursor, for transactions that committed late. */
export const PULL_OVERLAP_MS = 5000

/* ---------- Merge ------------------------------------------------------------ */

/** The row to keep. `local` undefined = we don't have it yet. Ties go to local. */
export function mergeRow<T extends Synced>(local: T | undefined, remote: T): T {
  if (!local) return remote
  return remote.updatedAt > local.updatedAt ? remote : local
}

/**
 * Of the pulled `remotes`, the ones that should be written locally
 * (`locals[i]` is the current local row for `remotes[i]`, or undefined).
 * Rows where the local copy wins are left out, so nothing is rewritten needlessly.
 * When the same key appears twice in one pull (page overlap), the newest wins.
 */
export function remoteWinners<T extends Synced>(locals: (T | undefined)[], remotes: T[], keyOf: (r: T) => string): T[] {
  const out = new Map<string, T>()
  remotes.forEach((remote, i) => {
    const k = keyOf(remote)
    const local = out.get(k) ?? locals[i]
    const kept = mergeRow(local, remote)
    if (kept === remote) out.set(k, remote)
  })
  return [...out.values()]
}

/* ---------- Wire shape ------------------------------------------------------- */

/** A row as stored on the server (PLAN §3.3 SQL). */
export interface EntryRecord {
  id: string
  user_id?: string
  data: unknown
  updated_at: number
  deleted_at: number | null
  server_updated_at?: string
}
export interface WatchlistRecord {
  user_id?: string
  media_key: string
  data: unknown
  updated_at: number
  deleted_at: number | null
  server_updated_at?: string
}
export type RemoteRecord = EntryRecord | WatchlistRecord

/** Primary-key column of each table (besides user_id). */
export const KEY_COLUMN: Record<SyncedTable, 'id' | 'media_key'> = { entries: 'id', watchlist: 'media_key' }
/** `onConflict` target for upserts. */
// Both tables are keyed per user (supabase/migrations 0001, 0002), so one device can push the
// same local rows to a second account without colliding with the first account's rows.
export const CONFLICT_TARGET: Record<SyncedTable, string> = { entries: 'user_id,id', watchlist: 'user_id,media_key' }

export function rowKey(table: 'entries', row: Entry): string
export function rowKey(table: 'watchlist', row: WatchlistItem): string
export function rowKey(table: SyncedTable, row: Entry | WatchlistItem): string
export function rowKey(table: SyncedTable, row: Entry | WatchlistItem): string {
  return table === 'entries' ? (row as Entry).id : (row as WatchlistItem).mediaKey
}

export function recordKey(table: SyncedTable, rec: RemoteRecord): string {
  return table === 'entries' ? (rec as EntryRecord).id : (rec as WatchlistRecord).media_key
}

/** Local row -> server record. The whole row travels in `data`. */
export function toRecord(table: 'entries', row: Entry, userId: string): EntryRecord
export function toRecord(table: 'watchlist', row: WatchlistItem, userId: string): WatchlistRecord
export function toRecord(table: SyncedTable, row: Entry | WatchlistItem, userId: string): RemoteRecord
export function toRecord(table: SyncedTable, row: Entry | WatchlistItem, userId: string): RemoteRecord {
  const base = { user_id: userId, data: row, updated_at: Math.round(row.updatedAt), deleted_at: row.deletedAt == null ? null : Math.round(row.deletedAt) }
  return table === 'entries' ? { id: (row as Entry).id, ...base } : { media_key: (row as WatchlistItem).mediaKey, ...base }
}

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const str = (x: unknown, d = '') => (typeof x === 'string' ? x : d)
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d)
const numOrNull = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)

/**
 * Server record -> local Entry. The columns (id, updated_at, deleted_at) are
 * authoritative over `data`; missing fields get safe defaults so a row written
 * by an older or newer app version can't break the UI. Returns null when the
 * record is unusable (no media key or date).
 */
export function entryFromRecord(rec: EntryRecord): Entry | null {
  const d = isObj(rec.data) ? rec.data : {}
  const mediaKey = str(d.mediaKey)
  const watchedOn = str(d.watchedOn)
  if (!rec.id || !mediaKey || !isValidLocalDate(watchedOn)) return null
  return {
    id: rec.id,
    mediaKey,
    season: numOrNull(d.season),
    episode: numOrNull(d.episode),
    watchedOn,
    // 0 (or anything below half a star) is "unrated", as everywhere else.
    rating: clampRating(numOrNull(d.rating)),
    liked: d.liked === true,
    rewatch: d.rewatch === true,
    review: str(d.review),
    spoilers: d.spoilers === true,
    tags: Array.isArray(d.tags) ? d.tags.filter((t): t is string => typeof t === 'string') : [],
    accession: num(d.accession, 0),
    createdAt: num(d.createdAt, Number(rec.updated_at) || 0),
    updatedAt: Number(rec.updated_at) || 0,
    deletedAt: rec.deleted_at == null ? null : Number(rec.deleted_at),
    // only when set, so rows without them compare equal to what older versions wrote
    ...(d.source === 'letterboxd' ? { source: 'letterboxd' as const } : {}),
    ...(numOrNull(d.exportedAt) != null ? { exportedAt: numOrNull(d.exportedAt)! } : {}),
  }
}

/** Server record -> local WatchlistItem (see entryFromRecord). */
export function watchlistFromRecord(rec: WatchlistRecord): WatchlistItem | null {
  const d = isObj(rec.data) ? rec.data : {}
  if (!rec.media_key) return null
  const item: WatchlistItem = {
    mediaKey: rec.media_key,
    addedAt: num(d.addedAt, Number(rec.updated_at) || 0),
    updatedAt: Number(rec.updated_at) || 0,
    deletedAt: rec.deleted_at == null ? null : Number(rec.deleted_at),
  }
  if (typeof d.note === 'string' && d.note) item.note = d.note
  return item
}

/* ---------- Server time + cursor -------------------------------------------- */

/**
 * Parse a Postgres timestamptz as PostgREST returns it
 * ("2026-11-30T14:02:00.123456+00:00", or "2026-11-30 14:02:00+00") to ms.
 * Fractions beyond milliseconds are truncated. NaN when unparseable.
 */
export function parseServerTime(s: string | null | undefined): number {
  if (!s) return NaN
  let t = s.trim().replace(' ', 'T')
  t = t.replace(/(\.\d{3})\d+/, '$1')
  t = t.replace(/([+-]\d{2})$/, '$1:00')
  if (!/[zZ]|[+-]\d{2}:\d{2}$/.test(t)) t += 'Z'
  return Date.parse(t)
}

/** ISO lower bound for a pull: the cursor minus the overlap (epoch when unset). */
export function pullSince(cursor: number | null | undefined): string {
  const ms = typeof cursor === 'number' && Number.isFinite(cursor) ? Math.max(0, cursor - PULL_OVERLAP_MS) : 0
  return new Date(ms).toISOString()
}

/** The new cursor: the max server time seen, never moving backwards. */
export function nextCursor(cursor: number | null | undefined, serverTimes: (string | undefined)[]): number | null {
  let max = typeof cursor === 'number' && Number.isFinite(cursor) ? cursor : null
  for (const s of serverTimes) {
    const ms = parseServerTime(s)
    if (Number.isFinite(ms) && (max == null || ms > max)) max = ms
  }
  return max
}

/** Split into batches of `size`. */
export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}
