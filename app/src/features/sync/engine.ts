/**
 * The sync engine (PLAN §3.3).
 *
 *  Push: read the outbox, dedupe by (table, rowKey), load each current local
 *        row, upsert in batches of 200, then ack exactly the outbox ids that
 *        batch stood for (a change made mid-push keeps its newer op).
 *  Pull: rows with server_updated_at > cursor − 5s, keyset-paged, merged with
 *        last-write-wins on updatedAt (local wins ties) inside one Dexie
 *        transaction, written with applyRemote (no outbox, so no echo).
 *        The cursor becomes the max server_updated_at seen.
 *  When: app start, the `online` event, every 60s while visible, on becoming
 *        visible, 2s (debounced) after any outbox write, and after sign-in.
 *  First sign-in on a device (or a different account): seed the outbox from
 *        every local row, reset the cursor, then push + pull.
 *
 * Exports kept from the Foundation contract: syncNow(), startSync().
 */
import { getLocalRows, applyRemote, setEraseGuard } from '../../db/backup'
import { db, type Entry, type SyncedTable, type WatchlistItem } from '../../db/db'
import { fixAccessionCollisions, hasAccessionCollision } from '../../db/entries'
import { deleteMeta, getMeta, MetaKeys, pullCursorKey, setMeta } from '../../db/meta'
import { ackOutbox, dedupeOutbox, queue, readOutbox, seedOutboxFromAll, setOutboxEnabled, subscribeOutbox } from '../../db/outbox'
import { getSupabase, initAuth, isSyncConfigured, META_LOCAL_OWNER, META_SYNC_USER } from './auth'
import {
  chunk,
  entryFromRecord,
  nextCursor,
  PULL_PAGE,
  pullSince,
  PUSH_BATCH,
  recordKey,
  remoteWinners,
  toRecord,
  watchlistFromRecord,
  type EntryRecord,
  type RemoteRecord,
  type WatchlistRecord,
} from './merge'
import { claimRows, foreignSets, getForeignRows, handOver, releaseAllForeign } from './owners'
import { supabaseRemote, SyncError, toSyncError, type PageAfter, type RemoteApi } from './remote'
import { getRuntime, setRuntime, subscribeRuntime } from './store'

const TABLES: SyncedTable[] = ['entries', 'watchlist']
export const SYNC_INTERVAL_MS = 60_000
export const OUTBOX_DEBOUNCE_MS = 2_000

/* ---------- Push ------------------------------------------------------------- */

/** Push every waiting change. Returns the number of rows sent. */
export async function pushOutbox(api: RemoteApi, userId: string): Promise<number> {
  const ops = dedupeOutbox(await readOutbox())
  // Rows another account kept on this device are never uploaded into this one, even after an edit here.
  const foreign = foreignSets(await getForeignRows())
  let sent = 0
  for (const table of TABLES) {
    const all = ops.filter((o) => o.table === table)
    const theirs = all.filter((o) => foreign[table].has(o.rowKey))
    if (theirs.length) await ackOutbox(theirs.flatMap((o) => o.ids))
    const mine = all.filter((o) => !foreign[table].has(o.rowKey))
    for (const batch of chunk(mine, PUSH_BATCH)) {
      throwIfAborted()
      const keys = batch.map((o) => o.rowKey)
      const rows = table === 'entries' ? await getLocalRows('entries', keys) : await getLocalRows('watchlist', keys)
      const records = (rows as (Entry | WatchlistItem | undefined)[])
        .filter((r): r is Entry | WatchlistItem => !!r)
        .map((r) => toRecord(table, r, userId))
      if (records.length) sent += await upsertIsolating(api, table, records)
      // Rows that no longer exist locally (erased) are acked too: nothing to send.
      await ackOutbox(batch.flatMap((o) => o.ids))
    }
  }
  return sent
}

/** Meta: string[] of "table:key" rows the server permanently rejected (never retried). */
export const META_SYNC_REJECTED = 'sync.rejected'

const isPermanent = (e: unknown) => e instanceof SyncError && e.permanent

/**
 * Upsert a batch. When the server rejects the data itself (one bad row makes
 * PostgREST fail the whole batch), split it until the bad rows are alone, send
 * the rest, and record the rejected ones in META_SYNC_REJECTED so one poison
 * row can never keep the outbox from draining. Any other failure (network,
 * auth, outage) propagates and the batch stays queued. Returns rows accepted.
 */
async function upsertIsolating(api: RemoteApi, table: SyncedTable, records: ReturnType<typeof toRecord>[]): Promise<number> {
  try {
    await api.upsert(table, records)
    return records.length
  } catch (e) {
    if (!isPermanent(e)) throw e
    if (records.length === 1) {
      const key = `${table}:${recordKey(table, records[0]!)}`
      const prev = (await getMeta<string[]>(META_SYNC_REJECTED)) ?? []
      if (!prev.includes(key)) await setMeta(META_SYNC_REJECTED, [...prev, key].slice(-200))
      return 0
    }
    const mid = Math.ceil(records.length / 2)
    return (await upsertIsolating(api, table, records.slice(0, mid))) + (await upsertIsolating(api, table, records.slice(mid)))
  }
}

/* ---------- Pull ------------------------------------------------------------- */

/** Merge pulled records into Dexie. Returns how many local rows changed. */
export async function applyPulled(table: SyncedTable, records: RemoteRecord[]): Promise<number> {
  if (!records.length) return 0
  const won = await db.transaction('rw', db.entries, db.watchlist, db.outbox, async (): Promise<string[]> => {
    if (table === 'entries') {
      const remotes = (records as EntryRecord[]).map(entryFromRecord).filter((r): r is Entry => !!r)
      const locals = await getLocalRows(
        'entries',
        remotes.map((r) => r.id),
      )
      const win = remoteWinners(locals, remotes, (r) => r.id)
      await applyRemote('entries', win)
      // Two devices logging offline both hand out "max + 1": renumber the duplicates.
      if (win.length && (await hasAccessionCollision(win.map((e) => e.accession)))) await fixAccessionCollisions()
      return win.map((e) => e.id)
    }
    const remotes = (records as WatchlistRecord[]).map(watchlistFromRecord).filter((r): r is WatchlistItem => !!r)
    const locals = await getLocalRows(
      'watchlist',
      remotes.map((r) => r.mediaKey),
    )
    const win = remoteWinners(locals, remotes, (r) => r.mediaKey)
    await applyRemote('watchlist', win)
    return win.map((w) => w.mediaKey)
  })
  // A row that now holds this account's copy is this account's, even if another account kept it here.
  await claimRows(table, won)
  return won.length
}

/** Pull one table since `cursor`. Returns the server times seen; adds every row key to `keys` when given. */
async function pullTable(api: RemoteApi, table: SyncedTable, cursor: number | null, keys?: Set<string>): Promise<string[]> {
  const since = pullSince(cursor)
  const seen: string[] = []
  let after: PageAfter | null = null
  for (;;) {
    const page = await api.pullPage(table, since, after, PULL_PAGE)
    // An erase started while this page was in flight: drop it, so it can't land after the wipe.
    throwIfAborted()
    if (!page.length) break
    await applyPulled(table, page)
    const last = page[page.length - 1]!
    for (const r of page) if (r.server_updated_at) seen.push(r.server_updated_at)
    if (keys) for (const r of page) keys.add(recordKey(table, r))
    // Stop only on an empty page: a project whose API "max rows" is below PULL_PAGE returns
    // short pages, and stopping on those would move the cursor past rows never read.
    if (!last.server_updated_at) break
    after = { ts: last.server_updated_at, key: recordKey(table, last) }
  }
  return seen
}

/**
 * Pull both tables and advance each one's cursor. `fromStart` reads the whole account (ignoring the cursors) and
 * returns the entry ids it holds; otherwise returns null.
 * One cursor per table: they pull side by side, and a long entries pull can read rows written after the watchlist
 * pull finished. A shared cursor would then move past a watchlist change that pull never saw, for good.
 */
export async function pullAll(api: RemoteApi, opts: { fromStart?: boolean } = {}): Promise<Set<string> | null> {
  // the old shared cursor seeds both the first time, then goes
  const legacy = opts.fromStart ? null : ((await getMeta<number>(MetaKeys.syncLastPulledAt)) ?? null)
  const stored = await Promise.all(TABLES.map((t) => (opts.fromStart ? null : getMeta<number>(pullCursorKey(t)).then((c) => c ?? null))))
  const cursors = stored.map((c) => c ?? legacy)
  const entryIds = opts.fromStart ? new Set<string>() : undefined
  // Wait for BOTH tables even when one fails, so no pull is still writing once this returns
  // (an erase waits for the cycle, then wipes).
  const results = await Promise.allSettled(TABLES.map((t, i) => pullTable(api, t, cursors[i] ?? null, t === 'entries' ? entryIds : undefined)))
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
  if (failed) throw failed.reason
  for (const [i, t] of TABLES.entries()) {
    const r = results[i]!
    const next = nextCursor(cursors[i] ?? null, r.status === 'fulfilled' ? r.value : [])
    if (next != null && next !== stored[i]) await setMeta(pullCursorKey(t), next)
  }
  if (legacy != null) await deleteMeta(MetaKeys.syncLastPulledAt)
  return entryIds ?? null
}

/**
 * Meta flag: rows were just handed to an account (first sign-in, or "move them here"). The next cycle pulls
 * the whole account BEFORE pushing and merges this device's copies of watches the account already has
 * (mergeLocalDuplicates), so the same diary on two devices is never stored twice.
 */
export const META_MERGE_ON_PULL = 'sync.mergeOnPull'

const unitOf = (e: Entry) => `${e.mediaKey}|${e.watchedOn}|${e.season ?? ''}|${e.episode ?? ''}`

/**
 * After a full pull (`remoteIds`: every entry id the account holds), merge this device's own live entries
 * that repeat a watch the account already has: same title, day and season/episode. Per watch the n-th local
 * copy pairs with the n-th account copy (oldest first), so two real same-day watches stay two. What only the
 * local copy had (a review, a rating, a like, tags) is copied onto the account's copy; the local copy, never
 * uploaded, is removed. Rows held for another account are left alone. Clears META_MERGE_ON_PULL in the same
 * transaction. Returns how many local copies were merged.
 */
export async function mergeLocalDuplicates(remoteIds: Set<string>): Promise<number> {
  const foreign = foreignSets(await getForeignRows()).entries
  return db.transaction('rw', db.entries, db.outbox, db.meta, async () => {
    const live = (await db.entries.toArray()).filter((e) => !e.deletedAt && !foreign.has(e.id))
    const theirs = new Map<string, Entry[]>()
    const mine = new Map<string, Entry[]>()
    for (const e of live) {
      const m = remoteIds.has(e.id) ? theirs : mine
      const k = unitOf(e)
      m.set(k, [...(m.get(k) ?? []), e])
    }
    const byNo = (a: Entry, b: Entry) => a.accession - b.accession
    const t = Date.now()
    const drop: string[] = []
    for (const [k, local] of mine) {
      const remote = theirs.get(k)
      if (!remote) continue
      local.sort(byNo)
      remote.sort(byNo)
      for (let i = 0; i < Math.min(local.length, remote.length); i++) {
        const a = local[i]!
        const r = remote[i]!
        const patch: Partial<Entry> = {}
        if (a.review.trim() && !r.review.trim()) Object.assign(patch, { review: a.review, spoilers: a.spoilers })
        if (a.rating != null && r.rating == null) patch.rating = a.rating
        if (a.liked && !r.liked) patch.liked = true
        const tags = [...new Set([...r.tags, ...a.tags])]
        if (tags.length !== r.tags.length) patch.tags = tags
        if (Object.keys(patch).length) {
          await db.entries.update(r.id, { ...patch, updatedAt: Math.max(t, r.updatedAt + 1) })
          await queue('entries', r.id, t)
        }
        drop.push(a.id)
      }
    }
    if (drop.length) await db.entries.bulkDelete(drop) // their queued ops are acked by the next push (row gone)
    await db.meta.delete(META_MERGE_ON_PULL)
    return drop.length
  })
}

/**
 * One full cycle against `api`: push, then pull, then stamp lastSyncedAt. Right after rows were handed to
 * the account (META_MERGE_ON_PULL) it pulls the whole account first and merges duplicates, then pushes.
 */
export async function syncOnce(api: RemoteApi, userId: string): Promise<void> {
  if (await getMeta<boolean>(META_MERGE_ON_PULL)) {
    const remoteIds = await pullAll(api, { fromStart: true })
    throwIfAborted()
    if (remoteIds) await mergeLocalDuplicates(remoteIds)
    await pushOutbox(api, userId)
  } else {
    await pushOutbox(api, userId)
    await pullAll(api)
  }
  await setMeta(MetaKeys.syncLastSyncedAt, Date.now())
}

/**
 * First sign-in on this device (or a different account than last time):
 * queue every local row so it is pushed, and pull from the beginning.
 *
 * Privacy on a shared device: rows kept here by ANOTHER account (it signed out
 * with "Keep here", META_LOCAL_OWNER) are recorded as that account's
 * (owners.ts) and never uploaded into this one: not now, not on a later
 * sign-in of this account, and not after an edit here. The rows themselves
 * stay on this device. Unsent changes are re-queued from the rows that are
 * this account's.
 */
export async function prepareForUser(userId: string): Promise<boolean> {
  // One transaction: a film logged meanwhile waits for it, so its queued change can't be cleared away
  // between reading the rows and rebuilding the outbox.
  return db.transaction('rw', db.entries, db.watchlist, db.outbox, db.meta, async () => {
    const prev = await getMeta<string>(META_SYNC_USER)
    if (prev === userId) return false
    await deleteMeta(MetaKeys.syncLastPulledAt)
    for (const t of TABLES) await deleteMeta(pullCursorKey(t))
    await deleteMeta(MetaKeys.syncLastSyncedAt)
    const owner = await getMeta<string>(META_LOCAL_OWNER)
    const mine = await handOver(owner, userId)
    await db.outbox.clear()
    await seedOutboxFromAll(mine)
    await setMeta(META_LOCAL_OWNER, userId)
    await setMeta(META_SYNC_USER, userId)
    await setMeta(META_MERGE_ON_PULL, true)
    return true
  })
}

/**
 * "These are mine, move them here": rows this device holds for other accounts (owners.ts) become the
 * signed-in account's. They are queued for upload, and the next cycle merges any the account already has.
 * Returns how many rows moved.
 */
export async function adoptForeignRows(): Promise<number> {
  const n = await db.transaction('rw', db.entries, db.watchlist, db.outbox, db.meta, async () => {
    const rows = await releaseAllForeign()
    if (!rows.entries.length && !rows.watchlist.length) return 0
    await seedOutboxFromAll(rows)
    await setMeta(META_MERGE_ON_PULL, true)
    return rows.entries.length + rows.watchlist.length
  })
  if (n) void syncNow()
  return n
}

/**
 * "try again" for rows the server refused (META_SYNC_REJECTED): queue the ones still on this device,
 * forget the list, and sync. A row refused again lands back on the list. Returns how many were queued.
 */
export async function retryRejected(): Promise<number> {
  const n = await db.transaction('rw', db.entries, db.watchlist, db.outbox, db.meta, async () => {
    const keys = (await getMeta<string[]>(META_SYNC_REJECTED)) ?? []
    await deleteMeta(META_SYNC_REJECTED)
    const held = foreignSets(await getForeignRows())
    let queued = 0
    for (const k of keys) {
      const i = k.indexOf(':')
      const table = k.slice(0, i) as SyncedTable
      const rowKey = k.slice(i + 1)
      if (table !== 'entries' && table !== 'watchlist') continue
      if (held[table].has(rowKey) || !(await db.table(table).get(rowKey))) continue
      await queue(table, rowKey)
      queued++
    }
    return queued
  })
  if (n) void syncNow()
  return n
}

/* ---------- syncNow ------------------------------------------------------------ */

let running: Promise<void> | null = null
/** The account whose first-sign-in preparation has finished; cycles wait for it. */
let preparedFor: string | null = null
let again = false
/** Erases in progress (eraseLocalData's guard): no cycle starts, a running one stops at its next step. */
let pauses = 0

class SyncAborted extends Error {}
function throwIfAborted() {
  if (pauses > 0) throw new SyncAborted('sync paused for an erase')
}

/**
 * Before an erase: stop the cycle in flight (a pull page between the network
 * and Dexie is dropped) and hold new ones off until the erase is done.
 */
setEraseGuard(async () => {
  pauses++
  if (running) await running.catch(() => undefined)
  let released = false
  return () => {
    if (released) return
    released = true
    pauses--
  }
})

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * One push + pull cycle. A no-op when sync isn't configured, nobody is signed
 * in, or the browser is offline. Calls made while a cycle runs coalesce into
 * one more cycle afterwards. Never throws: failures land in the status.
 */
export function syncNow(): Promise<void> {
  if (!isSyncConfigured() || pauses > 0) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    try {
      do {
        again = false
        await cycle()
      } while (again)
    } finally {
      running = null
    }
  })()
  return running
}

async function cycle(): Promise<void> {
  const user = getRuntime().user
  if (!user || user.id !== preparedFor || isOffline() || pauses > 0) return
  const client = await getSupabase()
  if (!client) return
  setRuntime({ phase: 'syncing' })
  try {
    await syncOnce(supabaseRemote(client), user.id)
    setRuntime({ phase: 'idle', error: null })
  } catch (e) {
    if (e instanceof SyncAborted) {
      again = false
      setRuntime({ phase: 'idle' })
      return
    }
    const err = toSyncError(e)
    // A dropped connection is "offline", never an error colour (§12.9).
    if (err.network && isOffline()) setRuntime({ phase: 'idle' })
    else setRuntime({ phase: 'error', error: err.message })
  }
}

/* ---------- Scheduler ---------------------------------------------------------- */

let started = false

/**
 * Start the scheduler (main.tsx calls this once). Returns stop. Does nothing
 * when sync isn't configured.
 */
export function startSync(): () => void {
  if (!isSyncConfigured()) {
    setRuntime({ configured: false, authReady: true })
    setOutboxEnabled(false)
    return () => {}
  }
  if (started || typeof window === 'undefined') return () => {}
  started = true
  setRuntime({ configured: true })

  // Queue changes only while an account is (or stays) attached to this device: sync.userId is set
  // from the first sign-in until sign-out. Without one nothing would ever drain the outbox, and the
  // first sign-in seeds it from every row anyway. A lapsed session keeps sync.userId, so its edits
  // stay queued for when it signs back in.
  void getMeta<string>(META_SYNC_USER).then((u) => {
    if (!u && !getRuntime().user) setOutboxEnabled(false)
  })

  let debounce: ReturnType<typeof setTimeout> | undefined
  let unsubAuth: (() => void) | undefined
  let stopped = false
  let lastUserId: string | null = null

  // Sign-in / account switch → seed (first time) and sync.
  const onRuntime = () => {
    const id = getRuntime().user?.id ?? null
    if (id === lastUserId) return
    lastUserId = id
    preparedFor = null
    if (!id) return
    setOutboxEnabled(true)
    const ready = () => {
      if (getRuntime().user?.id !== id) return
      preparedFor = id
      void syncNow()
    }
    prepareForUser(id).then(ready, ready)
  }
  const unsubRuntime = subscribeRuntime(onRuntime)

  const onOnline = () => void syncNow()
  const onVisible = () => {
    if (document.visibilityState === 'visible') void syncNow()
  }
  const interval = setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow()
  }, SYNC_INTERVAL_MS)
  const unsubOutbox = subscribeOutbox(() => {
    clearTimeout(debounce)
    debounce = setTimeout(() => void syncNow(), OUTBOX_DEBOUNCE_MS)
  })
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onVisible)

  void initAuth().then((unsub) => {
    if (stopped) unsub()
    else unsubAuth = unsub
    // App start: a restored session counts as a sign-in (prepare, then sync).
    onRuntime()
  })

  return () => {
    stopped = true
    started = false
    preparedFor = null
    clearTimeout(debounce)
    clearInterval(interval)
    unsubOutbox()
    unsubRuntime()
    unsubAuth?.()
    window.removeEventListener('online', onOnline)
    document.removeEventListener('visibilitychange', onVisible)
  }
}
