/**
 * All writes to diary entries go through these functions, never straight to
 * db.entries. Each write also drops a note in the outbox in the SAME
 * transaction, so a change can never be saved without being queued for sync.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { alive, db, type Entry } from './db'
import { uuidFromString } from './ids'
import { queue, queueMany } from './outbox'
import { today } from '../lib/dates'

export { today } from '../lib/dates'
export { alive } from './db'

const now = () => Date.now()

async function nextAccession(): Promise<number> {
  const last = await db.entries.orderBy('accession').last()
  return (last?.accession ?? 0) + 1
}

/**
 * Make accession numbers unique again. They are "local max + 1", so two devices
 * logging offline (or a merge restore of another device's backup) can hand out
 * the same number. Per duplicated number the oldest entry (createdAt, then id)
 * keeps it and the others get fresh numbers after the current maximum, in that
 * same order, so every device that sees the same rows renumbers them the same
 * way. Entries without a number (< 1) are numbered too. Changed rows are queued
 * for sync. Must run inside a rw transaction over db.entries and db.outbox.
 * Returns how many entries were renumbered.
 */
export async function fixAccessionCollisions(): Promise<number> {
  const all = await db.entries.orderBy('accession').toArray()
  let max = 0
  const groups = new Map<number, Entry[]>()
  const fix: Entry[] = []
  for (const e of all) {
    if (!(e.accession >= 1)) {
      fix.push(e)
      continue
    }
    max = Math.max(max, e.accession)
    const g = groups.get(e.accession)
    if (g) g.push(e)
    else groups.set(e.accession, [e])
  }
  const order = (a: Entry, b: Entry) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  for (const g of groups.values()) if (g.length > 1) fix.push(...g.sort(order).slice(1))
  if (!fix.length) return 0
  fix.sort(order)
  const t = now()
  for (const e of fix) await db.entries.update(e.id, { accession: ++max, updatedAt: t })
  await queueMany(fix.map((e) => ({ table: 'entries' as const, rowKey: e.id, at: t })))
  return fix.length
}

/** Do any of these accession numbers now belong to more than one entry (or are unset)? */
export async function hasAccessionCollision(accessions: number[]): Promise<boolean> {
  for (const a of new Set(accessions)) {
    if (!(a >= 1)) return true
    if ((await db.entries.where('accession').equals(a).count()) > 1) return true
  }
  return false
}

export type NewEntry = Pick<Entry, 'mediaKey'> &
  Partial<Omit<Entry, 'id' | 'mediaKey' | 'accession' | 'createdAt' | 'updatedAt' | 'deletedAt'>>

export type EntryChanges = Partial<Omit<Entry, 'id' | 'createdAt' | 'accession'>>

/* ---------- "an entry was logged" event (watchlist prompt, numeral roll) ---- */
export interface LogOptions {
  /**
   * The caller shows its own combined toast (the Log sheet, on close: "Logged ·
   * off the watchlist · Undo" undoes both). The watchlist prompt still takes the
   * film off the watchlist, but shows no toast of its own.
   */
  ownToast?: boolean
}
type LoggedListener = (entry: Entry, opts: LogOptions) => void
const loggedListeners = new Set<LoggedListener>()
/** Fires after logEntry() commits (not for bulk imports). Returns unsubscribe. */
export function subscribeEntryLogged(cb: LoggedListener): () => void {
  loggedListeners.add(cb)
  return () => loggedListeners.delete(cb)
}

const sameUnit = (e: Entry, input: NewEntry) => (e.season ?? null) === (input.season ?? null) && (e.episode ?? null) === (input.episode ?? null)

/**
 * A v4 UUID. crypto.randomUUID exists only in secure contexts, so testing on a
 * phone over http://<LAN-IP> would fail every save; getRandomValues works
 * everywhere and is just as random.
 */
export function uuid(): string {
  if (typeof crypto.randomUUID === 'function' && globalThis.isSecureContext !== false) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

function build(input: NewEntry, accession: number, previous: number, t: number): Entry {
  return {
    id: uuid(),
    watchedOn: today(),
    rating: null,
    liked: false,
    rewatch: previous > 0,
    review: '',
    spoilers: false,
    tags: [],
    season: null,
    episode: null,
    ...input,
    accession,
    createdAt: t,
    updatedAt: t,
    deletedAt: null,
  }
}

/** Log a watch. Returns the saved entry (its accession number goes on the stamp). */
export async function logEntry(input: NewEntry, opts: LogOptions = {}): Promise<Entry> {
  const entry = await db.transaction('rw', db.entries, db.outbox, async () => {
    const t = now()
    const previous = await db.entries
      .where('mediaKey')
      .equals(input.mediaKey)
      .filter((e) => !e.deletedAt && sameUnit(e, input))
      .count()
    const e = build(input, await nextAccession(), previous, t)
    await db.entries.add(e)
    await queue('entries', e.id, t)
    return e
  })
  loggedListeners.forEach((l) => l(entry, opts))
  return entry
}

/**
 * Dedupe state for one import that is written in several logEntries batches.
 * Pass the same object to every batch so a same-day rewatch split across a
 * batch boundary still counts as two watches.
 */
export interface BulkDedupe {
  /** mediaKey|day|unit → inputs of that key so far in this import */
  occ: Map<string, number>
  /** full signatures already taken in this import */
  sigs: Set<string>
  /** reviews filled into existing entries that had none (a re-import that now includes reviews.csv) */
  reviewsFilled: number
}
export const newBulkDedupe = (): BulkDedupe => ({ occ: new Map(), sigs: new Set(), reviewsFilled: 0 })

/**
 * Bulk log (Letterboxd import, backup restore). One transaction, outbox filled.
 * With `skipExisting`, inputs whose mediaKey + watchedOn (+ season/episode)
 * already exist as a live entry are skipped, so re-imports never duplicate;
 * a skipped input with a review fills it into the matching entry when that
 * entry has none. Accession numbers are assigned in the order given.
 * Returns the created entries.
 */
export async function logEntries(inputs: NewEntry[], opts: { skipExisting?: boolean; dedupe?: BulkDedupe } = {}): Promise<Entry[]> {
  return db.transaction('rw', db.entries, db.outbox, async () => {
    const t = now()
    let acc = await nextAccession()
    const created: Entry[] = []
    const filled: string[] = []
    // mediaKey|season|episode → live count so far in this batch (for rewatch). Keyed by the unit,
    // like sameUnit, so logging a whole season does not mark episodes 2..N as rewatches.
    const seen = new Map<string, number>()
    const unitKey = (i: NewEntry) => `${i.mediaKey}|${i.season ?? ''}|${i.episode ?? ''}`
    const dd = opts.dedupe ?? newBulkDedupe()
    const { occ, sigs } = dd
    const ids = new Set<string>()
    for (const input of inputs) {
      const existing = await db.entries.where('mediaKey').equals(input.mediaKey).filter((e) => !e.deletedAt).toArray()
      const day = input.watchedOn ?? today()
      /** imports: the same Letterboxd row gets the same id on every device */
      let stable: string | null = null
      if (opts.skipExisting) {
        // A row repeated verbatim in one import is one watch. Two different rows for the same film
        // on the same day (a same-day rewatch) are two watches, so the existing check counts
        // occurrences: the n-th row of a key is skipped only when n such entries already exist.
        const k = `${input.mediaKey}|${day}|${input.season ?? ''}|${input.episode ?? ''}`
        const sig = `${k}|${input.rating ?? ''}|${input.rewatch ? 1 : 0}|${input.liked ? 1 : 0}|${input.review ?? ''}|${(input.tags ?? []).join(',')}`
        if (sigs.has(sig)) continue
        sigs.add(sig)
        const n = (occ.get(k) ?? 0) + 1
        occ.set(k, n)
        const sameDay = existing.filter((e) => e.watchedOn === day && sameUnit(e, input)).sort((a, b) => a.accession - b.accession)
        if (n <= sameDay.length) {
          const match = sameDay[n - 1]
          const review = input.review?.trim() ? input.review : ''
          if (review && !match.review.trim()) {
            await db.entries.update(match.id, { review, spoilers: input.spoilers ?? match.spoilers, updatedAt: t })
            filled.push(match.id)
            dd.reviewsFilled++
          }
          continue
        }
        stable = uuidFromString(`import|${k}|${n}`)
      }
      const uk = unitKey(input)
      const prev = existing.filter((e) => sameUnit(e, input)).length + (seen.get(uk) ?? 0)
      const e = build(input, acc++, prev, t)
      // Two devices importing the same export make the same ids, so the account stores each watch once.
      // The id may be taken here (that entry was edited to another day, or deleted): then a fresh one.
      if (stable && !ids.has(stable) && !(await db.entries.get(stable))) e.id = stable
      ids.add(e.id)
      created.push(e)
      seen.set(uk, (seen.get(uk) ?? 0) + 1)
    }
    await db.entries.bulkAdd(created)
    await queueMany([...created.map((e) => e.id), ...filled].map((id) => ({ table: 'entries' as const, rowKey: id, at: t })))
    return created
  })
}

export async function updateEntry(id: string, changes: EntryChanges): Promise<void> {
  await db.transaction('rw', db.entries, db.outbox, async () => {
    const current = await db.entries.get(id)
    // Always newer than the stored row, even when this device's clock is behind the one that
    // wrote it: the server drops updates older than its copy (last-write-wins on updated_at).
    const t = stampAfter(current?.updatedAt)
    await db.entries.update(id, { ...changes, updatedAt: t })
    await queue('entries', id, t)
  })
}

/** An updatedAt for a change to a row stamped `prev`: now, but never at or before `prev`. */
export function stampAfter(prev: number | null | undefined): number {
  const t = now()
  return typeof prev === 'number' && Number.isFinite(prev) && prev >= t ? prev + 1 : t
}

/** Stamp entries as sent to Letterboxd. Each change syncs, so another device won't export them again. */
export async function markExported(ids: string[], at = now()): Promise<void> {
  if (!ids.length) return
  await db.transaction('rw', db.entries, db.outbox, async () => {
    const queued: { table: 'entries'; rowKey: string; at: number }[] = []
    for (const row of await db.entries.bulkGet(ids)) {
      if (!row) continue
      const t = stampAfter(row.updatedAt)
      await db.entries.update(row.id, { exportedAt: at, updatedAt: t })
      queued.push({ table: 'entries', rowKey: row.id, at: t })
    }
    await queueMany(queued)
  })
}

/** Soft delete. Undo with restoreEntry(id). */
export function deleteEntry(id: string): Promise<void> {
  return updateEntry(id, { deletedAt: now() })
}

/** Clears deletedAt (the Undo of deleteEntry). */
export function restoreEntry(id: string): Promise<void> {
  return updateEntry(id, { deletedAt: null })
}

export function getEntry(id: string): Promise<Entry | undefined> {
  return db.entries.get(id)
}

/** Newest first: by watchedOn, then accession. */
export const byNewest = (a: Entry, b: Entry) =>
  a.watchedOn < b.watchedOn ? 1 : a.watchedOn > b.watchedOn ? -1 : b.accession - a.accession

/* ---------- Live hooks (undefined while loading) --------------------------- */

/** One entry; undefined while loading, null when missing or deleted. */
export function useEntry(id: string | undefined): Entry | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null
    const e = await db.entries.get(id)
    return e && !e.deletedAt ? e : null
  }, [id])
}

/** Every live entry, newest first. */
export function useEntries(): Entry[] | undefined {
  return useLiveQuery(async () => (await db.entries.filter(alive).toArray()).sort(byNewest), [])
}

/** Live entries for one film or show, newest first. */
export function useEntriesFor(mediaKey: string | undefined): Entry[] | undefined {
  return useLiveQuery(async () => {
    if (!mediaKey) return []
    return (await db.entries.where('mediaKey').equals(mediaKey).filter(alive).toArray()).sort(byNewest)
  }, [mediaKey])
}

/** Count of live entries (the archive count). */
export function useEntryCount(): number | undefined {
  return useLiveQuery(() => db.entries.filter(alive).count(), [])
}

/** Every tag in use on live entries, most used first. */
export async function allTags(): Promise<string[]> {
  const counts = new Map<string, number>()
  await db.entries.filter(alive).each((e) => e.tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)))
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
}

export function useAllTags(): string[] {
  return useLiveQuery(allTags, [], [])
}
