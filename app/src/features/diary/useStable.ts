import { useCallback, useLayoutEffect, useRef } from 'react'

/** A callback with a stable identity that always calls the latest `fn` (keeps 5,000 memoised rows from re-rendering). */
export function useStable<A extends unknown[]>(fn: (...args: A) => void): (...args: A) => void {
  const ref = useRef(fn)
  useLayoutEffect(() => {
    ref.current = fn
  })
  return useCallback((...args: A) => ref.current(...args), [])
}
