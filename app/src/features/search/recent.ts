/**
 * Recent searches: localStorage `intertitle-search-recent` (newest first, max 8), shared across tabs.
 * The first read seeds from v1's IndexedDB list (meta `search.recent`) when there's nothing local yet.
 */
import { useSyncExternalStore } from 'react'
import { getMeta, MetaKeys } from '../../db/meta'
import { pushRecent } from './rank'

const KEY = 'intertitle-search-recent'
const listeners = new Set<() => void>()
let cache: string[] | null = null

function read(): string[] {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(KEY)
    const v: unknown = raw ? JSON.parse(raw) : null
    cache = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
    if (raw == null) void seed()
  } catch {
    cache = []
  }
  return cache
}

let seeded = false
async function seed() {
  if (seeded) return
  seeded = true
  const old = await getMeta<string[]>(MetaKeys.searchRecent).catch(() => undefined)
  if (Array.isArray(old) && old.length && !localStorage.getItem(KEY)) write(old.slice(0, 8))
}

function write(list: string[]) {
  cache = list
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    /* private mode: keep it in memory */
  }
  listeners.forEach((f) => f())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return
    cache = null
    cb()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export const useRecent = () => useSyncExternalStore(subscribe, read, () => [] as string[])
export const rememberSearch = (q: string) => {
  const cur = read()
  const next = pushRecent(cur, q)
  if (next !== cur && next.join('\n') !== cur.join('\n')) write(next)
}
export const forgetSearch = (q: string) => write(read().filter((x) => x !== q))
