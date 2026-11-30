/**
 * Log-flow hooks (F1):
 *  - createQueryStore / useQueryValue: the search query lives outside React
 *    state, so typing re-renders only the input and the results list, never the
 *    sheet around them (IME composition for Japanese titles survives, §12.5).
 *  - useDebounced: the TMDB query trails typing by 250ms.
 *  - useLibrary: your archive + watchlist (live, from Dexie) for suggestions,
 *    offline search and the watched punch.
 *  - useAutoClose: the sheet's "4s of inactivity after saving" rule, with every
 *    pause the spec requires for keyboard and assistive-technology users (WCAG 2.2.1).
 */
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { alive, db, type Entry, type Media, type WatchlistItem } from '../../db/db'
import { byNewest } from '../../db/entries'
import { getSeasonEpisodes } from '../../db/media'
import { getMeta, MetaKeys, setMeta } from '../../db/meta'
import { pushRecent } from './logic'

/* ---------- Query store ---------------------------------------------------------- */

export interface QueryStore {
  get: () => string
  set: (q: string) => void
  subscribe: (cb: () => void) => () => void
}

export function createQueryStore(initial = ''): QueryStore {
  let value = initial
  const subs = new Set<() => void>()
  return {
    get: () => value,
    set: (q) => {
      if (q === value) return
      value = q
      subs.forEach((f) => f())
    },
    subscribe: (cb) => {
      subs.add(cb)
      return () => {
        subs.delete(cb)
      }
    },
  }
}

export function useQueryValue(store: QueryStore): string {
  return useSyncExternalStore(store.subscribe, store.get, store.get)
}

export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/* ---------- Library ------------------------------------------------------------------ */

export interface Library {
  /** Live entries, newest first. */
  entries: Entry[]
  /** Live watchlist rows, newest added first. */
  watchlist: WatchlistItem[]
  /** Cached media for every key in entries + watchlist. */
  media: Map<string, Media>
  /** Keys with at least one live entry. */
  logged: Set<string>
  onWatchlist: Set<string>
}

export function useLibrary(): Library | undefined {
  return useLiveQuery(async () => {
    const entries = (await db.entries.filter(alive).toArray()).sort(byNewest)
    const watchlist = (await db.watchlist.filter(alive).toArray()).sort((a, b) => b.addedAt - a.addedAt)
    const logged = new Set(entries.map((e) => e.mediaKey))
    const onWatchlist = new Set(watchlist.map((w) => w.mediaKey))
    const keys = [...new Set([...logged, ...onWatchlist])]
    const rows = await db.media.bulkGet(keys)
    const media = new Map<string, Media>()
    rows.forEach((m) => m && media.set(m.key, m))
    return { entries, watchlist, media, logged, onWatchlist }
  }, [])
}

/* ---------- Auto-close --------------------------------------------------------------- */

// When did a pointer last go down / a key last go down, anywhere? Focus that
// arrives with no pointer in the 700ms before it was moved by the keyboard,
// VoiceOver or Switch Control. Focus we move ourselves (focusQuietly) is ignored.
let lastPointerAt = -Infinity
let lastKeyAt = -Infinity
let quietUntil = -Infinity
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    () => {
      lastPointerAt = performance.now()
    },
    { capture: true, passive: true },
  )
  window.addEventListener(
    'keydown',
    () => {
      lastKeyAt = performance.now()
    },
    { capture: true, passive: true },
  )
}

/** Was the most recent input a key press (e.g. Enter on a result) rather than a pointer? */
export const lastInputWasKey = () => lastKeyAt > lastPointerAt

/** Move focus without it counting as keyboard / assistive-technology evidence. */
export function focusQuietly(el: HTMLElement | null | undefined) {
  if (!el) return
  quietUntil = performance.now() + 100
  el.focus({ preventScroll: true })
}

const NAV_KEYS = new Set(['Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'])
const isTextField = (el: Element | null) => !!el && el.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="button"]), select, [contenteditable="true"]')

/**
 * Close the sheet after `ms` of inactivity while `armed` (after saving), for
 * touch and mouse only. Any pointer activity inside the sheet restarts the
 * timer; a pointer held down suspends it (never closes under a moving thumb).
 * It is suspended while a text field inside has focus, and stays off for the
 * rest of the sheet once keyboard or assistive-technology use is seen: a
 * navigation keypress, a click with detail 0, focus arriving with no pointer
 * in the 700ms before it, or a :focus-visible element inside the sheet.
 */
export function useAutoClose(rootRef: RefObject<HTMLElement | null>, armed: boolean, onClose: () => void, ms = 4000) {
  // Opened or reached by the keyboard (Enter on a result, on "Log it")? Then never auto-close.
  const [startedByKey] = useState(lastInputWasKey)
  const keyboard = useRef(startedByKey)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const sheet = (root.closest('[role="dialog"]') as HTMLElement | null) ?? root
    let timer: ReturnType<typeof setTimeout> | undefined
    let down = false
    let disposed = false

    const blocked = () => {
      if (keyboard.current || down) return true
      const a = document.activeElement
      if (a && sheet.contains(a)) {
        if (isTextField(a)) return true
        try {
          if (a !== sheet && a.matches(':focus-visible')) return true
        } catch {
          /* :focus-visible unsupported: ignore */
        }
      }
      return false
    }
    const stop = () => {
      if (timer) clearTimeout(timer)
      timer = undefined
    }
    const arm = () => {
      stop()
      if (disposed || !armed || blocked()) return
      timer = setTimeout(() => {
        if (!disposed && !blocked()) close.current()
      }, ms)
    }
    const markKeyboard = () => {
      keyboard.current = true
      stop()
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || (NAV_KEYS.has(e.key) && !isTextField(e.target as Element))) markKeyboard()
    }
    const onClick = (e: MouseEvent) => {
      if (e.detail === 0) markKeyboard()
    }
    const onFocusIn = (e: FocusEvent) => {
      const now = performance.now()
      if (now < quietUntil) return
      if (now - lastPointerAt > 700 && e.target !== sheet) markKeyboard()
      else if (isTextField(e.target as Element)) stop()
    }
    const onFocusOut = () => setTimeout(arm, 0)
    const onDown = () => {
      down = true
      stop()
    }
    const onUp = () => {
      if (!down) return
      down = false
      arm()
    }
    const onActivity = () => {
      if (!down) arm()
    }

    sheet.addEventListener('keydown', onKeyDown, true)
    sheet.addEventListener('click', onClick, true)
    sheet.addEventListener('focusin', onFocusIn)
    sheet.addEventListener('focusout', onFocusOut)
    sheet.addEventListener('pointerdown', onDown, true)
    sheet.addEventListener('pointermove', onActivity, { passive: true })
    sheet.addEventListener('wheel', onActivity, { passive: true })
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onUp, true)
    arm()
    return () => {
      disposed = true
      stop()
      sheet.removeEventListener('keydown', onKeyDown, true)
      sheet.removeEventListener('click', onClick, true)
      sheet.removeEventListener('focusin', onFocusIn)
      sheet.removeEventListener('focusout', onFocusOut)
      sheet.removeEventListener('pointerdown', onDown, true)
      sheet.removeEventListener('pointermove', onActivity)
      sheet.removeEventListener('wheel', onActivity)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onUp, true)
    }
  }, [rootRef, armed, ms])
}

/* ---------- TV seasons ------------------------------------------------------------- */

/** Load a season's episodes into the media cache when they aren't there yet (offline: numbers only). */
export function useSeasonEpisodes(media: Media | undefined, season: number | null) {
  const s = season != null ? media?.seasons?.find((x) => x.number === season) : undefined
  const need = !!media && media.type === 'tv' && season != null && (!s?.episodes || (s.episodeCount > 0 && s.episodes.length < s.episodeCount))
  const key = media?.key
  useEffect(() => {
    if (!need || !key || season == null) return
    getSeasonEpisodes(key, season).catch(() => undefined)
  }, [need, key, season])
}

/* ---------- Recent searches (meta search.recent) ------------------------------------ */

export async function rememberSearch(q: string): Promise<void> {
  const cur = await getMeta<string[]>(MetaKeys.searchRecent)
  const next = pushRecent(cur, q)
  if (next !== cur) await setMeta(MetaKeys.searchRecent, next)
}
