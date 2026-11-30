/**
 * In-memory runtime state shared by auth, the engine and the status hook:
 * who is signed in and what the engine is doing. A tiny external store
 * (useSyncExternalStore), so no React context is needed.
 */
import { useSyncExternalStore } from 'react'

export type AuthMethod = 'google' | 'apple' | 'username' | 'email'

export interface SyncUser {
  id: string
  email: string | null
  /** For username accounts (or the profile's username), else null. */
  username: string | null
  method: AuthMethod
}

export type EnginePhase = 'idle' | 'syncing' | 'error'

export interface SyncRuntime {
  configured: boolean
  /** false until the stored session has been read. */
  authReady: boolean
  user: SyncUser | null
  phase: EnginePhase
  /** Plain-language reason when phase is 'error'. */
  error: string | null
  /** An OAuth error that came back in the redirect URL. */
  authError: string | null
}

let state: SyncRuntime = {
  configured: false,
  authReady: false,
  user: null,
  phase: 'idle',
  error: null,
  authError: null,
}

const listeners = new Set<() => void>()

export function getRuntime(): SyncRuntime {
  return state
}

export function setRuntime(patch: Partial<SyncRuntime>): void {
  const next = { ...state, ...patch }
  const changed = (Object.keys(patch) as (keyof SyncRuntime)[]).some((k) => next[k] !== state[k])
  if (!changed) return
  state = next
  listeners.forEach((l) => l())
}

export function subscribeRuntime(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useSyncRuntime(): SyncRuntime {
  return useSyncExternalStore(subscribeRuntime, getRuntime, getRuntime)
}
