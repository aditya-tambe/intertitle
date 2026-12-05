/**
 * Shelf hooks: live data (entries + media + watchlist), the screen's saved
 * preferences (meta `shelf.*`, local only), incremental rendering for big
 * archives, and element width.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useEntries } from '../../db/entries'
import { useMediaMap } from '../../db/media'
import { setMeta, useMeta } from '../../db/meta'
import { useWatchlist } from '../../db/watchlist'
import { buildShelf, SHELF_SORTS, SHELF_STYLES, SHELF_TYPES, type ShelfEntry, type ShelfSort, type ShelfStyle, type ShelfType } from './model'

export const ShelfMetaKeys = { sort: 'shelf.sort', type: 'shelf.type', style: 'shelf.style' } as const

export interface ShelfData {
  /** undefined while loading. */
  items: ShelfEntry[] | undefined
  /** Media keys on the watchlist (for the ribbon and the row menu). */
  watchlist: Set<string>
}

export function useShelfData(): ShelfData {
  const entries = useEntries()
  const keys = useMemo(() => (entries ? [...new Set(entries.map((e) => e.mediaKey))] : []), [entries])
  const media = useMediaMap(keys, { fetchMissing: true })
  const wl = useWatchlist()
  const items = useMemo(() => (entries && media ? buildShelf(entries, media) : undefined), [entries, media])
  const watchlist = useMemo(() => new Set((wl ?? []).map((w) => w.mediaKey)), [wl])
  return { items, watchlist }
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

export interface ShelfPrefs {
  sort: ShelfSort
  type: ShelfType
  style: ShelfStyle
  /** false until the saved values have been read (avoids a flash of the defaults on big shelves). */
  ready: boolean
  setSort(s: ShelfSort): void
  setType(t: ShelfType): void
  setStyle(s: ShelfStyle): void
}

export function useShelfPrefs(): ShelfPrefs {
  const rawSort = useMeta<string>(ShelfMetaKeys.sort, '')
  const rawType = useMeta<string>(ShelfMetaKeys.type, '')
  const rawStyle = useMeta<string>(ShelfMetaKeys.style, '')
  return {
    sort: pick(rawSort, SHELF_SORTS, 'watched'),
    type: pick(rawType, SHELF_TYPES, 'all'),
    style: pick(rawStyle, SHELF_STYLES, 'auto'),
    ready: rawSort !== undefined && rawType !== undefined && rawStyle !== undefined,
    setSort: (s) => void setMeta(ShelfMetaKeys.sort, s),
    setType: (t) => void setMeta(ShelfMetaKeys.type, t),
    setStyle: (s) => void setMeta(ShelfMetaKeys.style, s),
  }
}

/**
 * Render a long list in steps: `count` grows by `step` whenever the sentinel
 * comes within ~1.5 screens of the viewport. Resets when `resetKey` changes.
 * Attach `sentinel` to an empty element after the rendered items.
 */
export function useIncremental(total: number, step: number, resetKey: unknown): { count: number; sentinel: (el: HTMLElement | null) => void; done: boolean } {
  const [state, setState] = useState({ key: resetKey, count: step })
  // reset during render when the key changes (no effect round-trip, no flash of the old length)
  let count = state.count
  if (state.key !== resetKey) {
    count = step
    setState({ key: resetKey, count: step })
  }
  const [el, setEl] = useState<HTMLElement | null>(null)
  const done = count >= total
  useEffect(() => {
    if (!el || done || typeof IntersectionObserver === 'undefined') return
    // re-created after every step, so a sentinel that stays in view keeps loading
    const io = new IntersectionObserver(
      (records) => {
        if (records.some((r) => r.isIntersecting)) setState((s) => ({ ...s, count: s.count + step }))
      },
      { rootMargin: '1200px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [el, done, count, step])
  const sentinel = useCallback((node: HTMLElement | null) => setEl(node), [])
  return { count: Math.min(count, total), sentinel, done }
}

/** Content-box and outer width of an element, live (0 until measured). Use `ref` as a callback ref. */
export function useWidth<T extends HTMLElement>(): [(el: T | null) => void, number, number] {
  const [node, setNode] = useState<T | null>(null)
  const [size, setSize] = useState<[number, number]>([0, 0])
  useEffect(() => {
    if (!node) return
    const measure = () => {
      const cs = getComputedStyle(node)
      const inner = Math.floor(node.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))
      const outer = node.offsetWidth
      setSize((p) => (p[0] === inner && p[1] === outer ? p : [inner, outer]))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(node)
    return () => ro.disconnect()
  }, [node])
  const ref = useCallback((el: T | null) => setNode(el), [])
  return [ref, size[0], size[1]]
}

/* ---------- v2 shelf view (meta `shelf.view`, local only) ---------- */

/** Extra "show" filters on the watched tab (on top of type and decade). */
export type ShelfShow = 'all' | 'liked' | 'rewatched' | 'top'
export type WantSort = 'longest' | 'newest' | 'shortest' | 'az'
export interface ShelfView {
  sort: ShelfSort
  type: ShelfType
  show: ShelfShow
  decade: number | 'all'
  mode: 'posters' | 'spines'
  wsort: WantSort
  wtype: ShelfType
  wdecade: number | 'all'
}
export const DEFAULT_VIEW: ShelfView = { sort: 'watched', type: 'all', show: 'all', decade: 'all', mode: 'posters', wsort: 'longest', wtype: 'all', wdecade: 'all' }
const SHOWS: ShelfShow[] = ['all', 'liked', 'rewatched', 'top']
const WSORTS: WantSort[] = ['longest', 'newest', 'shortest', 'az']
const decadeOr = (v: unknown): number | 'all' => (typeof v === 'number' && Number.isInteger(v) && v > 1800 && v % 10 === 0 ? v : 'all')

/** Validate a stored view (anything unknown falls back to the default). */
export function parseView(raw: unknown): ShelfView {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    sort: pick(r.sort, SHELF_SORTS, DEFAULT_VIEW.sort),
    type: pick(r.type, SHELF_TYPES, DEFAULT_VIEW.type),
    show: pick(r.show, SHOWS, DEFAULT_VIEW.show),
    decade: decadeOr(r.decade),
    mode: r.mode === 'spines' ? 'spines' : 'posters',
    wsort: pick(r.wsort, WSORTS, DEFAULT_VIEW.wsort),
    wtype: pick(r.wtype, SHELF_TYPES, DEFAULT_VIEW.wtype),
    wdecade: decadeOr(r.wdecade),
  }
}

/** The saved shelf view; `ready` is false until it has been read. */
export function useShelfView(): { view: ShelfView; ready: boolean; setView: (patch: Partial<ShelfView>) => void } {
  const raw = useMeta<unknown>('shelf.view', null)
  const view = useMemo(() => parseView(raw), [raw])
  const setView = useCallback((patch: Partial<ShelfView>) => void setMeta('shelf.view', { ...view, ...patch }), [view])
  return { view, ready: raw !== undefined, setView }
}
