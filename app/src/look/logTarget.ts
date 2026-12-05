/**
 * The log ring (tab bar) and the rail's log button log the current film when you're on its page:
 * they read "log this" and open /log/<type>/<id>. A film page calls useLogTarget(mediaKey) while it's shown.
 */
import { useEffect, useSyncExternalStore } from 'react'

let target: string | null = null
const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** Point the log buttons at a title ("movie:603"), or null for the plain "log it". */
export function setLogTarget(key: string | null) {
  if (key === target) return
  target = key
  listeners.forEach((l) => l())
}
export const getLogTarget = () => target

/** The chrome reads it. */
export function useLogTargetValue(): string | null {
  return useSyncExternalStore(subscribe, () => target, () => null)
}

/** A film/show page: point the log buttons at this title while the page is mounted. */
export function useLogTarget(key: string | null | undefined) {
  useEffect(() => {
    if (!key) return
    setLogTarget(key)
    return () => {
      if (target === key) setLogTarget(null)
    }
  }, [key])
}
