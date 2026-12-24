/**
 * Letterboxd import, the side-effect half: match films to TMDB (4 at a time,
 * cached in meta), then write through the repos in batches so every row is
 * queued for sync. Re-importing is idempotent: entries dedupe on
 * mediaKey + watchedOn (logEntries skipExisting) and live watchlist rows are kept.
 */
import { logEntries, newBulkDedupe } from '../../db/entries'
import { cacheSummaries } from '../../db/media'
import { getMeta, MetaKeys, setMeta } from '../../db/meta'
import { bulkAddWatchlist } from '../../db/watchlist'
import { isRateLimitError, rateLimitWait, searchMovies, TmdbError, type MediaSummary } from '../../lib/tmdb'
import { requestPersistence } from '../../lib/storage'
import { matchFilm, planToWrites, type ImportPlan, type PlanFilm } from './letterboxd'

/** Record<filmKey, MediaSummary>: TMDB matches already made (feature-private meta). */
export const MATCH_CACHE_KEY = 'import.matches'
/** string[]: ids of entries created by an import (so export can leave them out). */
export const IMPORTED_IDS_KEY = 'import.entryIds'

export const WRITE_BATCH = 200
/** How many times one film is retried after a 429 (each wait is up to a minute). */
const RATE_RETRIES = 10

export type SearchFn = (q: string, year?: number) => Promise<MediaSummary[]>

export interface ImportProgress {
  phase: 'matching' | 'saving'
  done: number
  total: number
}

export interface WriteResult {
  created: number
  duplicates: number
  watchlistAdded: number
  /** Reviews now on diary entries: on new entries, or filled into existing ones that had none. */
  reviewsAttached: number
}

export interface ImportSummary extends WriteResult {
  at: number
  films: number
  matched: number
  unmatched: PlanFilm[]
  reviewsAttached: number
}

/** Matching needs TMDB; thrown when the network is gone so the UI can say so plainly. */
export class OfflineError extends Error {
  constructor() {
    super("You're offline. Matching films needs the internet; try again when you're back.")
    this.name = 'OfflineError'
  }
}

const isAbort = (s?: AbortSignal) => !!s?.aborted

/** Run `fn` over items with at most `limit` in flight. Stops starting new work once `stop()` is true. */
export async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>, stop: () => boolean = () => false): Promise<void> {
  let next = 0
  const worker = async () => {
    while (next < items.length && !stop()) await fn(items[next++])
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
}

/** Matches are written to the cache in groups of this many while matching runs. */
export const SAVE_EVERY = 50

export async function loadMatchCache(): Promise<Record<string, MediaSummary>> {
  return (await getMeta<Record<string, MediaSummary>>(MATCH_CACHE_KEY)) ?? {}
}

async function saveMatches(add: Map<string, MediaSummary>) {
  if (!add.size) return
  const cache = await loadMatchCache()
  for (const [k, v] of add) cache[k] = v
  await setMeta(MATCH_CACHE_KEY, cache)
}

/** Match every film (cache first). Resolves to filmKey → TMDB film; unmatched films are absent. */
export async function matchAll(
  films: PlanFilm[],
  opts: {
    search?: SearchFn
    onProgress?: (p: ImportProgress) => void
    signal?: AbortSignal
    concurrency?: number
    /** Waits out a 429 before retrying (default: the shared TMDB gate). */
    rateWait?: () => Promise<void>
  } = {},
): Promise<Map<string, MediaSummary>> {
  const search = opts.search ?? searchMovies
  const rateWait = opts.rateWait ?? (() => rateLimitWait())
  const cache = await loadMatchCache()
  const out = new Map<string, MediaSummary>()
  // New matches are saved as they come (every SAVE_EVERY, on cancel, when the page is hidden or
  // closed, and at the end), so a reload halfway through a 5,000-film export keeps what was matched.
  let unsaved = new Map<string, MediaSummary>()
  let saving: Promise<void> = Promise.resolve()
  const flush = (): Promise<void> => {
    if (!unsaved.size) return saving
    const batch = unsaved
    unsaved = new Map()
    saving = saving.then(() => saveMatches(batch)).catch(() => undefined) // one write at a time
    return saving
  }
  const onLeave = () => void flush()
  opts.signal?.addEventListener('abort', onLeave, { once: true })
  if (typeof window !== 'undefined') window.addEventListener('pagehide', onLeave)
  const todo: PlanFilm[] = []
  for (const f of films) {
    const hit = cache[f.key]
    if (hit) out.set(f.key, hit)
    else todo.push(f)
  }
  let done = films.length - todo.length
  opts.onProgress?.({ phase: 'matching', done, total: films.length })
  let offline = false
  const work = async (f: PlanFilm) => {
    // A 429 (the Worker's per-minute limit, easily reached by a big export) is not
    // "no match": wait for the window to reopen and try the film again.
    for (let attempt = 0; ; attempt++) {
      try {
        const m = await matchFilm(f, search)
        if (m) {
          out.set(f.key, m)
          unsaved.set(f.key, m)
          if (unsaved.size >= SAVE_EVERY) void flush()
        }
      } catch (err) {
        if (isRateLimitError(err) && attempt < RATE_RETRIES && !isAbort(opts.signal)) {
          await rateWait()
          continue
        }
        if (err instanceof TmdbError && err.status === 0) offline = true
        // Any other failure leaves the film unmatched; the person can pick it by hand.
      }
      break
    }
    done++
    opts.onProgress?.({ phase: 'matching', done, total: films.length })
  }
  try {
    await pool(todo, opts.concurrency ?? 4, work, () => offline || isAbort(opts.signal))
  } finally {
    opts.signal?.removeEventListener('abort', onLeave)
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', onLeave)
    await flush()
  }
  if (offline) throw new OfflineError()
  if (isAbort(opts.signal)) throw new DOMException('Import cancelled', 'AbortError')
  return out
}

/** Write the plan's matched rows (only the `only` films when given). */
export async function writePlan(
  plan: ImportPlan,
  matches: Map<string, MediaSummary>,
  opts: { only?: Set<string>; onProgress?: (p: ImportProgress) => void } = {},
): Promise<WriteResult> {
  const keys = new Map<string, string>()
  for (const [film, m] of matches) keys.set(film, m.key)
  const writes = planToWrites(plan, keys, opts.only)

  // Cache the films first so lists render offline straight away.
  const used = new Set([...writes.entries.map((e) => e.mediaKey), ...writes.watchlist.map((w) => w.mediaKey)])
  await cacheSummaries([...matches.values()].filter((m) => used.has(m.key)))

  const total = writes.entries.length + writes.watchlist.length
  let done = 0
  opts.onProgress?.({ phase: 'saving', done, total })
  const createdIds: string[] = []
  let reviewed = 0
  // One dedupe state for every batch: a same-day rewatch split across a batch boundary is still two watches.
  const dedupe = newBulkDedupe()
  for (let i = 0; i < writes.entries.length; i += WRITE_BATCH) {
    const batch = writes.entries.slice(i, i + WRITE_BATCH)
    // marked on the row, so the export leaves it out on every device, not just this one
    const created = await logEntries(
      batch.map((e) => ({ ...e, source: 'letterboxd' as const })),
      { skipExisting: true, dedupe },
    )
    createdIds.push(...created.map((e) => e.id))
    reviewed += created.filter((e) => e.review.trim()).length
    done += batch.length
    opts.onProgress?.({ phase: 'saving', done, total })
  }
  let watchlistAdded = 0
  for (let i = 0; i < writes.watchlist.length; i += WRITE_BATCH) {
    const batch = writes.watchlist.slice(i, i + WRITE_BATCH)
    watchlistAdded += await bulkAddWatchlist(batch)
    done += batch.length
    opts.onProgress?.({ phase: 'saving', done, total })
  }
  if (createdIds.length) {
    const prev = (await getMeta<string[]>(IMPORTED_IDS_KEY)) ?? []
    await setMeta(IMPORTED_IDS_KEY, [...prev, ...createdIds])
  }
  if (createdIds.length || watchlistAdded) void requestPersistence()
  return { created: createdIds.length, duplicates: writes.entries.length - createdIds.length, watchlistAdded, reviewsAttached: reviewed + dedupe.reviewsFilled }
}

/** Match, then write. Records the run in meta (import.lastRun). */
export async function runImport(
  plan: ImportPlan,
  opts: { search?: SearchFn; onProgress?: (p: ImportProgress) => void; signal?: AbortSignal } = {},
): Promise<ImportSummary> {
  const matches = await matchAll(plan.films, opts)
  const res = await writePlan(plan, matches, { onProgress: opts.onProgress })
  const unmatched = plan.films.filter((f) => !matches.has(f.key))
  const summary: ImportSummary = { ...res, at: Date.now(), films: plan.films.length, matched: matches.size, unmatched }
  await setMeta(MetaKeys.importLastRun, { at: summary.at, created: summary.created, duplicates: summary.duplicates, watchlist: summary.watchlistAdded, unmatched: unmatched.length, films: summary.films })
  return summary
}

/** A film picked by hand from the unmatched list: remember it, and write its rows. */
export async function resolveFilm(plan: ImportPlan, film: PlanFilm, match: MediaSummary): Promise<WriteResult> {
  await saveMatches(new Map([[film.key, match]]))
  return writePlan(plan, new Map([[film.key, match]]), { only: new Set([film.key]) })
}
