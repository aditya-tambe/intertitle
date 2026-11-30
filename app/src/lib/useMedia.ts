/** Subscribe to a CSS media query (false where matchMedia is unavailable, e.g. tests). */
import { useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {}
      const mq = window.matchMedia(query)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => (typeof window !== 'undefined' && !!window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  )
}

/** The desktop layout (left rail) from 1120px (PLAN §3.4). */
export const useIsDesktop = () => useMediaQuery('(min-width: 1120px)')
