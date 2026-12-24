/**
 * The import flow as a tiny module store, so a running import survives
 * leaving the Data screen and coming back (the writes carry on either way).
 *
 *   idle → reading → ready (what we found) → running (matching, saving) → done (summary + unmatched)
 *                       ↘ error
 */
import { useSyncExternalStore } from 'react'
import { holdUpdates } from '../../components/updateHold'
import { reportStorageError } from '../../lib/storage'
import type { MediaSummary } from '../../lib/tmdb'
import { readPickedFiles, type ReadResult } from './files'
import { matchAll, OfflineError, resolveFilm, runImport, writePlan, type ImportProgress, type ImportSummary } from './importer'
import { buildPlan, type ImportPlan, type PlanFilm } from './letterboxd'

export type UnmatchedStatus = 'added' | 'skipped'

export type ImportState =
  | { s: 'idle' }
  | { s: 'reading' }
  | { s: 'ready'; read: ReadResult; plan: ImportPlan }
  | { s: 'running'; plan: ImportPlan; progress: ImportProgress }
  | { s: 'done'; plan: ImportPlan; summary: ImportSummary; resolved: Record<string, UnmatchedStatus> }
  | { s: 'error'; message: string }

let state: ImportState = { s: 'idle' }
let controller: AbortController | null = null
const listeners = new Set<() => void>()

function set(next: ImportState) {
  state = next
  listeners.forEach((l) => l())
}

export const getImportState = () => state

export function useImportState(): ImportState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
    () => state,
  )
}

const NOTHING_FOUND =
  "We couldn't find any Letterboxd files in that. Pick the export .zip, or its diary.csv, watched.csv, ratings.csv, watchlist.csv or reviews.csv."

/** Read what was picked or dropped, and plan the import (nothing is written yet). */
export async function pickFiles(files: File[]): Promise<void> {
  if (!files.length || state.s === 'running') return
  set({ s: 'reading' })
  try {
    const read = await readPickedFiles(files)
    const plan = buildPlan(read.files)
    if (!read.found.length || !plan.films.length) return set({ s: 'error', message: NOTHING_FOUND })
    set({ s: 'ready', read, plan })
  } catch (err) {
    set({ s: 'error', message: err instanceof Error ? err.message : NOTHING_FOUND })
  }
}

/** Match and write the planned import. */
export async function startImport(): Promise<void> {
  if (state.s !== 'ready') return
  const plan = state.plan
  controller = new AbortController()
  set({ s: 'running', plan, progress: { phase: 'matching', done: 0, total: plan.films.length } })
  // no automatic update may reload the app partway through (UpdatePrompt waits for the hold)
  const release = holdUpdates()
  try {
    const summary = await runImport(plan, {
      signal: controller.signal,
      onProgress: (progress) => {
        if (state.s === 'running') set({ s: 'running', plan, progress })
      },
    })
    set({ s: 'done', plan, summary, resolved: {} })
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return set({ s: 'idle' })
    if (reportStorageError(err))
      return set({ s: 'error', message: "This device ran out of room partway. Cached posters were cleared; run the import again; films already saved are skipped." })
    set({ s: 'error', message: err instanceof OfflineError ? err.message : `The import stopped: ${(err as Error)?.message ?? 'something went wrong'}. Nothing was lost; try again.` })
  } finally {
    controller = null
    release()
  }
}

/** Stop matching (only possible before saving starts). */
export function cancelImport(): void {
  controller?.abort()
}

export function resetImport(): void {
  if (state.s === 'running') return
  set({ s: 'idle' })
}

/** A hand-picked match for an unmatched film: write its rows. Returns entries created. */
export async function resolveUnmatched(film: PlanFilm, match: MediaSummary): Promise<number> {
  if (state.s !== 'done') return 0
  const { plan } = state
  const res = await resolveFilm(plan, film, match)
  const cur = getImportState()
  if (cur.s === 'done') set({ ...cur, resolved: { ...cur.resolved, [film.key]: 'added' } })
  return res.created + res.watchlistAdded
}

export function skipUnmatched(film: PlanFilm): void {
  if (state.s !== 'done') return
  set({ ...state, resolved: { ...state.resolved, [film.key]: 'skipped' } })
}

/**
 * Try the films that are still unmatched once more (a dropped connection or a long rate-limit pause can leave
 * films unmatched that TMDB does know). Matches are written straight away and folded into the summary.
 * Resolves to how many matched this time. On failure the previous summary comes back untouched (and it throws).
 */
export async function retryUnmatched(): Promise<number> {
  if (state.s !== 'done') return 0
  const prev = state
  const films = prev.summary.unmatched.filter((f) => !prev.resolved[f.key])
  if (!films.length) return 0
  const { plan } = prev
  controller = new AbortController()
  set({ s: 'running', plan, progress: { phase: 'matching', done: 0, total: films.length } })
  const release = holdUpdates()
  const onProgress = (progress: ImportProgress) => {
    if (state.s === 'running') set({ s: 'running', plan, progress })
  }
  try {
    const matches = await matchAll(films, { signal: controller.signal, onProgress })
    const res = matches.size ? await writePlan(plan, matches, { only: new Set(matches.keys()), onProgress }) : null
    const s = prev.summary
    set({
      s: 'done',
      plan,
      resolved: prev.resolved,
      summary: {
        ...s,
        created: s.created + (res?.created ?? 0),
        duplicates: s.duplicates + (res?.duplicates ?? 0),
        watchlistAdded: s.watchlistAdded + (res?.watchlistAdded ?? 0),
        reviewsAttached: s.reviewsAttached + (res?.reviewsAttached ?? 0),
        matched: s.matched + matches.size,
        unmatched: s.unmatched.filter((f) => !matches.has(f.key)),
      },
    })
    return matches.size
  } catch (err) {
    set(prev)
    if ((err as DOMException)?.name === 'AbortError') return 0
    reportStorageError(err)
    throw err
  } finally {
    controller = null
    release()
  }
}
