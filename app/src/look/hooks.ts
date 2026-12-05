/** Small React hooks over the look's imperative helpers. */
import { useLayoutEffect, useSyncExternalStore } from 'react'
import { pinBadge } from './fit'
import { filmDay } from './filmDay'

/** Pin a badge to a giant's final period after layout, again on resize and whenever giants are refitted. (Or use <Badge pin="#id">.) */
export function usePinBadge(badge: { current: HTMLElement | null }, giant: { current: Element | null }, opts: { dx?: number; dy?: number } = {}, deps: readonly unknown[] = []) {
  const { dx, dy } = opts
  useLayoutEffect(() => {
    const run = () => pinBadge(badge.current, giant.current, { dx, dy })
    run()
    addEventListener('resize', run)
    document.addEventListener('giantsfitted', run)
    return () => {
      removeEventListener('resize', run)
      document.removeEventListener('giantsfitted', run)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller-controlled deps
  }, [badge, giant, dx, dy, ...deps])
}

/* ---------------- the film day ---------------- */
const fdListeners = new Set<() => void>()
let fdTimer = 0
const fdTick = () => {
  const n = filmDay()
  if (n !== fdNow) {
    fdNow = n
    fdListeners.forEach((l) => l())
  }
}
let fdNow = typeof window === 'undefined' ? '' : filmDay()
function fdSubscribe(cb: () => void) {
  fdListeners.add(cb)
  if (!fdTimer && typeof window !== 'undefined') {
    // check once a minute (and when the tab comes back) whether the film day rolled over at 04:00
    fdTimer = window.setInterval(fdTick, 60_000)
    document.addEventListener('visibilitychange', fdTick)
  }
  return () => {
    fdListeners.delete(cb)
    if (!fdListeners.size && fdTimer) {
      clearInterval(fdTimer)
      fdTimer = 0
      document.removeEventListener('visibilitychange', fdTick)
    }
  }
}
/** The current film day ("YYYY-MM-DD", rolls over at 04:00); re-renders when it changes. */
export function useFilmDay(): string {
  return useSyncExternalStore(fdSubscribe, () => fdNow || filmDay(), () => fdNow)
}

