/**
 * Small key-value app state in IndexedDB (not synced): sync cursors,
 * onboarding flag, recent searches, import bookkeeping.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

/** Known keys. Features may add their own, prefixed with their feature name. */
export const MetaKeys = {
  /** number (ms, server time) — the pull cursor. */
  syncLastPulledAt: 'sync.lastPulledAt',
  /** number (ms) — last successful sync, for the status line. */
  syncLastSyncedAt: 'sync.lastSyncedAt',
  /** true once onboarding is finished or skipped. */
  onboardingDone: 'onboarding.done',
  /** { at: number, created: number, ... } — last Letterboxd import summary. */
  importLastRun: 'import.lastRun',
  /** number (ms) — last Letterboxd CSV export (for "only new since last export"). */
  exportLastAt: 'export.lastAt',
  /** string[] — recent searches, newest first (max 10). */
  searchRecent: 'search.recent',
} as const

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

export async function deleteMeta(key: string): Promise<void> {
  await db.meta.delete(key)
}

/**
 * Live meta value. Returns `undefined` while loading, then the value or `fallback`.
 * Pass a fallback to tell "loading" (undefined) from "unset" (fallback).
 */
export function useMeta<T>(key: string, fallback?: T): T | undefined {
  return useLiveQuery(async () => ((await db.meta.get(key))?.value as T | undefined) ?? fallback, [key])
}
