/**
 * Storage durability. Without sync, IndexedDB is the only copy of the journal,
 * so the app asks the browser to keep it ("persistent" storage, exempt from
 * eviction under storage pressure and from Safari's 7-day purge of sites that
 * are not installed). Chrome grants it silently for engaged sites; Firefox asks
 * once. It is requested when the journal first has something in it and after
 * every log (a no-op once granted).
 *
 * Quota errors (QuotaExceededError, possibly wrapped by Dexie) are reported
 * with a `storage-full` event: StorageGuard (mounted under the toast provider)
 * frees the re-fetchable runtime caches and tells the person.
 */
import { useEffect } from 'react'
import { useToast } from '../ui/Toast'

let asked: Promise<boolean> | null = null

/** Ask for persistent storage once per session. Resolves true when it is (now) persistent. */
export function requestPersistence(): Promise<boolean> {
  if (asked) return asked
  asked = (async () => {
    try {
      const sm = navigator.storage
      if (!sm?.persist) return false
      if (await sm.persisted?.()) return true
      return await sm.persist()
    } catch {
      return false
    }
  })()
  // A refusal is retried next session (Chrome's heuristics change with engagement).
  return asked
}

/** True for a QuotaExceededError, directly or wrapped (Dexie's `inner`). */
export function isQuotaError(err: unknown): boolean {
  for (let e: unknown = err, depth = 0; e && depth < 4; depth++) {
    const o = e as { name?: string; inner?: unknown; cause?: unknown }
    if (o.name === 'QuotaExceededError' || o.name === 'NS_ERROR_DOM_QUOTA_REACHED') return true
    e = o.inner ?? o.cause
  }
  return false
}

const FULL_EVENT = 'intertitle:storage-full'

/** Report an error; when it is a quota error, frees caches and tells the person. Returns isQuotaError. */
export function reportStorageError(err: unknown): boolean {
  if (!isQuotaError(err)) return false
  window.dispatchEvent(new Event(FULL_EVENT))
  return true
}

/** Runtime caches that are safe to drop (all re-fetchable from TMDB). 'tmdb-images' is a retired opaque cache. */
const DROPPABLE = ['tmdb-images', 'tmdb-images-cors', 'tmdb-api']

export async function freeRuntimeCaches(names = DROPPABLE): Promise<void> {
  if (typeof caches === 'undefined') return
  await Promise.all(names.map((n) => caches.delete(n).catch(() => false)))
}

/** Startup housekeeping: drop the retired opaque image cache; ask for persistence when there is data. */
export async function initStorage(hasData: () => Promise<boolean>): Promise<void> {
  await freeRuntimeCaches(['tmdb-images'])
  try {
    if (await hasData()) await requestPersistence()
  } catch {
    /* the database may be blocked; nothing to protect yet */
  }
}

let lastNotice = 0
/** Listens for quota errors (reported or unhandled) and shows one toast at most every 30s. */
export function useStorageGuard(): void {
  const toast = useToast()
  useEffect(() => {
    const onFull = () => {
      void freeRuntimeCaches()
      const t = Date.now()
      if (t - lastNotice < 30_000) return
      lastNotice = t
      toast.show({ text: 'This device is out of storage. Cached posters were cleared; try again.', duration: 8000 })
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
  }, [toast])
}
