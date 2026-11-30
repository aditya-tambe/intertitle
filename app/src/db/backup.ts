/**
 * Whole-database operations: JSON backup / restore, applying rows pulled from
 * the server (no outbox), and erasing local data.
 */
import { db, type Entry, type Media, type Meta, type SyncedTable, type WatchlistItem } from './db'
import { entryFromRecord, watchlistFromRecord } from '../features/sync/merge'
import { queueMany } from './outbox'
import { fixAccessionCollisions } from './entries'

export interface Backup {
  app: 'intertitle'
  version: 1
  exportedAt: number
  entries: Entry[]
  watchlist: WatchlistItem[]
  media: Media[]
  meta: Meta[]
}

/**
 * Meta that describes THIS device's sync state (the pull cursor, last synced,
 * and the account it was prepared for, sync.userId): never put in a backup,
 * never restored. A restored sync.userId would make the next sign-in skip its
 * first full push and cursor reset.
 */
const isDeviceMeta = (key: string) => key.startsWith('sync.')

export async function exportBackup(): Promise<Backup> {
  const [entries, watchlist, media, meta] = await Promise.all([db.entries.toArray(), db.watchlist.toArray(), db.media.toArray(), db.meta.toArray()])
  return { app: 'intertitle', version: 1, exportedAt: Date.now(), entries, watchlist, media, meta: meta.filter((m) => !isDeviceMeta(m.key)) }
}

export function isBackup(x: unknown): x is Backup {
  const b = x as Backup
  return !!b && b.app === 'intertitle' && b.version === 1 && Array.isArray(b.entries) && Array.isArray(b.watchlist)
}

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (s: string) => UUID_RE.test(s)

/**
 * A stable UUID (v4 layout) derived from any string: a backup entry with a
 * non-UUID id (hand-edited, another tool) gets the same new id every time it
 * is restored, so restoring twice still merges instead of duplicating. The
 * server's id column is uuid; a non-UUID id would fail the whole push batch.
 */
export function uuidFromString(s: string): string {
  const words: number[] = []
  for (let seed = 0; seed < 4; seed++) {
    let h = (0x811c9dc5 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0
    words.push(h)
  }
  const hex = words.map((w) => w.toString(16).padStart(8, '0')).join('').split('')
  hex[12] = '4'
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  const h = hex.join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const entryId = (x: unknown) => (typeof x === 'string' && x ? (isUuid(x) ? x.toLowerCase() : uuidFromString(x)) : '')

/**
 * Rows from a backup file go through the same normalisers as rows pulled from
 * the server, so a hand-edited or older file (an entry without tags, a bad
 * date) is repaired or skipped instead of crashing the lists later.
 */
export function normalizeBackup(b: Backup): Backup {
  const entries = b.entries
    .filter(isObj)
    .map((e) => entryFromRecord({ id: entryId(e.id), data: e, updated_at: n(e.updatedAt), deleted_at: e.deletedAt == null ? null : n(e.deletedAt) }))
    .filter((e): e is Entry => !!e)
  const watchlist = b.watchlist
    .filter(isObj)
    .map((w) => watchlistFromRecord({ media_key: typeof w.mediaKey === 'string' ? w.mediaKey : '', data: w, updated_at: n(w.updatedAt), deleted_at: w.deletedAt == null ? null : n(w.deletedAt) }))
    .filter((w): w is WatchlistItem => !!w)
  const media = (Array.isArray(b.media) ? b.media : []).filter((m): m is Media => isObj(m) && typeof m.key === 'string' && typeof m.title === 'string' && (m.type === 'movie' || m.type === 'tv'))
  const meta = (Array.isArray(b.meta) ? b.meta : []).filter((m): m is Meta => isObj(m) && typeof m.key === 'string')
  return { ...b, entries, watchlist, media, meta }
}

/**
 * Restore a backup.
 * - merge (default): a backup row wins only when it is newer (updatedAt) than the local row.
 * - replace: backup rows always win, and live local rows missing from the backup are soft-deleted.
 * Every changed synced row is queued in the outbox. Media and meta are merged in.
 */
export async function restoreBackup(raw: Backup, opts: { mode?: 'merge' | 'replace' } = {}): Promise<{ entries: number; watchlist: number }> {
  const replace = opts.mode === 'replace'
  const b = normalizeBackup(raw)
  return db.transaction('rw', [db.entries, db.watchlist, db.media, db.meta, db.outbox], async () => {
    const t = Date.now()
    const out: { table: SyncedTable; rowKey: string; at: number }[] = []

    const localEntries = new Map((await db.entries.toArray()).map((e) => [e.id, e]))
    const entries: Entry[] = []
    for (const e of b.entries) {
      const cur = localEntries.get(e.id)
      if (!cur || replace || e.updatedAt > cur.updatedAt) entries.push(replace ? { ...e, updatedAt: Math.max(t, e.updatedAt) } : e)
    }
    if (replace) {
      const ids = new Set(b.entries.map((e) => e.id))
      for (const cur of localEntries.values()) if (!ids.has(cur.id) && !cur.deletedAt) entries.push({ ...cur, deletedAt: t, updatedAt: t })
    }
    await db.entries.bulkPut(entries)
    entries.forEach((e) => out.push({ table: 'entries', rowKey: e.id, at: t }))

    const localWl = new Map((await db.watchlist.toArray()).map((w) => [w.mediaKey, w]))
    const wl: WatchlistItem[] = []
    for (const w of b.watchlist) {
      const cur = localWl.get(w.mediaKey)
      if (!cur || replace || w.updatedAt > cur.updatedAt) wl.push(replace ? { ...w, updatedAt: Math.max(t, w.updatedAt) } : w)
    }
    if (replace) {
      const keys = new Set(b.watchlist.map((w) => w.mediaKey))
      for (const cur of localWl.values()) if (!keys.has(cur.mediaKey) && !cur.deletedAt) wl.push({ ...cur, deletedAt: t, updatedAt: t })
    }
    await db.watchlist.bulkPut(wl)
    wl.forEach((w) => out.push({ table: 'watchlist', rowKey: w.mediaKey, at: t }))

    const haveMedia = new Set((await db.media.toCollection().primaryKeys()) as string[])
    await db.media.bulkPut(b.media.filter((m) => !haveMedia.has(m.key)))
    await db.meta.bulkPut(b.meta.filter((m) => !isDeviceMeta(m.key)))
    await queueMany(out)
    // A backup from another device keeps its own accession numbers; make them unique here.
    await fixAccessionCollisions()
    return { entries: entries.length, watchlist: wl.length }
  })
}

/* ---------- Sync engine helpers (features/sync) ---------------------------- */

/** Current local rows for keys (undefined where missing), in the order given. */
export async function getLocalRows(table: 'entries', keys: string[]): Promise<(Entry | undefined)[]>
export async function getLocalRows(table: 'watchlist', keys: string[]): Promise<(WatchlistItem | undefined)[]>
export async function getLocalRows(table: SyncedTable, keys: string[]): Promise<(Entry | WatchlistItem | undefined)[]> {
  return table === 'entries' ? db.entries.bulkGet(keys) : db.watchlist.bulkGet(keys)
}

/**
 * Write rows that came FROM the server (already merged by the caller).
 * No outbox rows are added, so a pull never echoes back as a push.
 */
export async function applyRemote(table: 'entries', rows: Entry[]): Promise<void>
export async function applyRemote(table: 'watchlist', rows: WatchlistItem[]): Promise<void>
export async function applyRemote(table: SyncedTable, rows: Entry[] | WatchlistItem[]): Promise<void> {
  if (!rows.length) return
  if (table === 'entries') await db.entries.bulkPut(rows as Entry[])
  else await db.watchlist.bulkPut(rows as WatchlistItem[])
}

/* ---------- Erase --------------------------------------------------------- */

/**
 * Meta that is a preference, not data: kept by every erase, so erasing the
 * archive doesn't send you back through onboarding or reset how the shelf
 * and watchlist are laid out.
 */
const PREFERENCE_META = /^(onboarding|shelf|watchlist)\./

/**
 * Called before an erase and awaited: the sync engine registers one that stops
 * its in-flight cycle (so pulled rows can't land after the wipe) and holds new
 * cycles off. Resolves to a release function, called once the erase is done.
 */
type EraseGuard = () => Promise<() => void>
let eraseGuard: EraseGuard | null = null
export function setEraseGuard(g: EraseGuard | null): void {
  eraseGuard = g
}

/**
 * Erase everything on this device (Settings → Data danger zone, or sign-out
 * "erase"). This is a LOCAL wipe, not a synced deletion. Preference meta
 * (onboarding flag, shelf and watchlist layout) is always kept; with keepMeta,
 * the whole meta table (recent searches, import history, sync bookkeeping) is
 * kept too.
 */
export async function eraseLocalData(opts: { keepMeta?: boolean } = {}): Promise<void> {
  const release = eraseGuard ? await eraseGuard() : undefined
  try {
    await db.transaction('rw', [db.entries, db.watchlist, db.outbox, db.media, db.meta], async () => {
      await Promise.all([db.entries.clear(), db.watchlist.clear(), db.outbox.clear(), db.media.clear()])
      if (!opts.keepMeta) await db.meta.filter((m) => !PREFERENCE_META.test(m.key)).delete()
    })
  } finally {
    release?.()
  }
}
