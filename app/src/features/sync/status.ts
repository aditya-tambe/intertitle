/**
 * Sync status (spec §12.9). src/lib/syncStatus.ts re-exports from here, so
 * the header dot and the status line read this without changing imports.
 *
 * Contract (Foundation): useSyncStatus(): SyncStatus, syncLine(status): string.
 */
import { MetaKeys, useMeta } from '../../db/meta'
import { usePendingCount } from '../../db/outbox'
import { formatClock } from '../../lib/dates'
import { deviceWord } from '../../lib/device'
import { useOnline } from '../../lib/useOnline'
import { useState } from 'react'
import { useSyncRuntime, type EnginePhase } from './store'

export type SyncState = 'off' | 'idle' | 'pending' | 'syncing' | 'offline' | 'error'

export interface SyncStatus {
  state: SyncState
  /** Distinct rows waiting to push. */
  pending: number
  /** ms timestamp of the last successful sync, or null. */
  lastSyncedAt: number | null
  /** Rows the server refused for good (engine META_SYNC_REJECTED): not backed up, though nothing is waiting. */
  refused?: number
}

export interface StatusInputs {
  configured: boolean
  signedIn: boolean
  online: boolean
  phase: EnginePhase
  pending: number
  lastSyncedAt: number | null
  refused?: number
}

/**
 * Pure: the state shown. Offline wins (and is never an error colour), then
 * off (not configured / signed out), then the engine's phase, then pending.
 */
export function deriveStatus(i: StatusInputs): SyncStatus {
  const base = { pending: i.pending, lastSyncedAt: i.lastSyncedAt, ...(i.refused ? { refused: i.refused } : {}) }
  if (!i.online) return { state: 'offline', ...base }
  if (!i.configured || !i.signedIn) return { state: 'off', ...base }
  if (i.phase === 'error') return { state: 'error', ...base }
  if (i.phase === 'syncing') return { state: 'syncing', ...base }
  if (i.pending > 0) return { state: 'pending', ...base }
  return { state: 'idle', ...base }
}

export function useSyncStatus(): SyncStatus {
  const online = useOnline()
  const rt = useSyncRuntime()
  const pending = usePendingCount()
  const last = useMeta<number>(MetaKeys.syncLastSyncedAt)
  const refused = useMeta<string[]>('sync.rejected') // engine META_SYNC_REJECTED (not imported: keeps the engine out of this module)
  return deriveStatus({
    configured: rt.configured,
    signedIn: !!rt.user,
    online,
    phase: rt.phase,
    pending,
    lastSyncedAt: typeof last === 'number' ? last : null,
    refused: Array.isArray(refused) ? refused.length : 0,
  })
}

/**
 * What a live region says (spec §12.9: "2 waiting" → "synced" is announced):
 * the state without the clock, so the 60s cycle (Syncing → Synced 14:03) is
 * not re-announced every minute. 'syncing' is transient and keeps the last
 * stable text (see useSyncAnnouncement).
 */
export function syncAnnouncement(s: SyncStatus): string | null {
  switch (s.state) {
    case 'offline':
      return `Sync: on this ${deviceWord()}, offline`
    case 'error':
      return 'Sync paused'
    case 'syncing':
      return null
    case 'pending':
      return `Sync: ${s.pending} waiting`
    case 'idle':
      return s.refused ? `Sync: ${s.refused} not synced` : 'Synced'
    default:
      return `On this ${deviceWord()}`
  }
}

/** The stable announcement for a status: the last non-transient text. */
export function useSyncAnnouncement(s: SyncStatus): string {
  const text = syncAnnouncement(s)
  const [last, setLast] = useState(text ?? '')
  if (text != null && text !== last) setLast(text)
  return text ?? last
}

/**
 * Status-line text (rendered in `type-label`, which uppercases it):
 * "On this phone · Synced 14:02", "On this phone · 2 waiting",
 * "On this phone · Offline", "Sync paused".
 */
export function syncLine(s: SyncStatus): string {
  switch (s.state) {
    case 'offline':
      return `On this ${deviceWord()} · Offline`
    case 'error':
      return 'Sync paused'
    case 'syncing':
      return `On this ${deviceWord()} · Syncing`
    case 'pending':
      return `On this ${deviceWord()} · ${s.pending} waiting`
    case 'idle':
      if (s.refused) return `On this ${deviceWord()} · ${s.refused} not synced`
      return s.lastSyncedAt ? `On this ${deviceWord()} · Synced ${formatClock(s.lastSyncedAt)}` : `On this ${deviceWord()} · Synced`
    default:
      return `On this ${deviceWord()}`
  }
}
