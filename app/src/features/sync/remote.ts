/**
 * The server side of sync, behind a tiny interface so the engine can be
 * tested against an in-memory fake (engine.test.ts). `supabaseRemote` is the
 * real implementation over PostgREST (tables from supabase/migrations/0001_init.sql).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { SyncedTable } from '../../db/db'
import { CONFLICT_TARGET, KEY_COLUMN, type RemoteRecord } from './merge'

/** Keyset position: the last (server_updated_at, key) already read. */
export interface PageAfter {
  ts: string
  key: string
}

export interface RemoteApi {
  /** Insert-or-update records (server keeps the newer updated_at). */
  upsert(table: SyncedTable, records: RemoteRecord[]): Promise<void>
  /**
   * Records with server_updated_at > `since` (ISO), ordered by
   * (server_updated_at, key), strictly after `after` when given.
   */
  pullPage(table: SyncedTable, since: string, after: PageAfter | null, limit: number): Promise<RemoteRecord[]>
}

/** A sync failure with a plain-language message for the Account screen. */
export class SyncError extends Error {
  network: boolean
  /**
   * The server rejected the data itself (a bad uuid, a constraint): sending the
   * same row again can never succeed, unlike a network, auth or server outage.
   */
  permanent: boolean
  constructor(message: string, network = false, permanent = false) {
    super(message)
    this.network = network
    this.permanent = permanent
  }
}

interface PgError {
  message?: string
  code?: string
  details?: string
  hint?: string
}

export function toSyncError(e: unknown): SyncError {
  if (e instanceof SyncError) return e
  const err = (e ?? {}) as PgError
  const msg = String(err.message ?? e ?? '')
  const code = String(err.code ?? '')
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(msg)) return new SyncError("Couldn't reach the sync server.", true)
  if (code === '42P01' || code === 'PGRST205' || /relation .* does not exist|could not find the table/i.test(msg))
    return new SyncError('The sync tables are missing. Run supabase/migrations/0001_init.sql.')
  if (code === '42501' || /row-level security|permission denied/i.test(msg)) return new SyncError('The server refused the change (row-level security). Try signing in again.')
  if (code === 'PGRST301' || code === 'PGRST303' || /jwt/i.test(msg)) return new SyncError('Your session expired. Sign in again.')
  // Postgres class 22 (data exception: invalid uuid, out of range) and 23 (integrity constraint).
  const permanent = /^2[23][0-9A-Z]{3}$/.test(code)
  return new SyncError(msg ? `The server said: ${msg}` : 'Sync failed.', false, permanent)
}

/** Quote a value for a PostgREST logic-tree filter (`or=(...)`). */
const q = (v: string) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

const COLUMNS: Record<SyncedTable, string> = {
  entries: 'id,data,updated_at,deleted_at,server_updated_at',
  watchlist: 'media_key,data,updated_at,deleted_at,server_updated_at',
}

export function supabaseRemote(client: SupabaseClient): RemoteApi {
  return {
    async upsert(table, records) {
      if (!records.length) return
      const { error } = await client.from(table).upsert(records, { onConflict: CONFLICT_TARGET[table], ignoreDuplicates: false, defaultToNull: false })
      if (error) throw toSyncError(error)
    },
    async pullPage(table, since, after, limit) {
      const key = KEY_COLUMN[table]
      let query = client.from(table).select(COLUMNS[table]).gt('server_updated_at', since)
      if (after) query = query.or(`server_updated_at.gt.${q(after.ts)},and(server_updated_at.eq.${q(after.ts)},${key}.gt.${q(after.key)})`)
      const { data, error } = await query.order('server_updated_at', { ascending: true }).order(key, { ascending: true }).limit(limit)
      if (error) throw toSyncError(error)
      return (data ?? []) as unknown as RemoteRecord[]
    },
  }
}
