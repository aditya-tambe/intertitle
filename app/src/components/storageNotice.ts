/**
 * Quota errors → the look's toast (mounted once in main.tsx). Listens for the storage-full event that
 * lib/storage.ts reportStorageError dispatches and for unhandled quota rejections, frees the re-fetchable
 * caches, and says so at most every 30s.
 */
import { useEffect } from 'react'
import { freeRuntimeCaches, isQuotaError } from '../lib/storage'
import { toast } from '../look/toastStore'

/** Must match FULL_EVENT in lib/storage.ts (reportStorageError dispatches it). */
const FULL_EVENT = 'intertitle:storage-full'
let lastNotice = 0

export function useStorageNotice(): void {
  useEffect(() => {
    const onFull = () => {
      void freeRuntimeCaches()
      const t = Date.now()
      if (t - lastNotice < 30_000) return
      lastNotice = t
      toast('this device is out of room. cached posters were cleared; try again.', { ms: 8000 })
    }
    const onRejection = (e: PromiseRejectionEvent) => {
      if (isQuotaError(e.reason)) onFull()
    }
    window.addEventListener(FULL_EVENT, onFull)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener(FULL_EVENT, onFull)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])
}
