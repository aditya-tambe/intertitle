/**
 * Overlays: search and the log sheet sit above the current screen with their own URLs, so back closes them and
 * deep links work:
 *   /search?q=…        search
 *   /log               log sheet, pick a film
 *   /log/movie/603     log sheet for a film (tv: /log/tv/1399[?season=2&episode=3])
 *   /entry/:id         log sheet editing an entry
 * The screen underneath is the location the overlay was opened from (router state `bg`); on a cold deep link
 * it's Today. The Layout provides useOverlay(); the routes are matched by parseOverlay().
 */
import { createContext, useContext, useEffect, useState } from 'react'
import type { Location } from 'react-router'
import { animOK } from './motion'

export type OverlayKind = 'search' | 'log'

export interface LogTarget {
  /** "movie:603" / "tv:1399": open straight on the rating step for this title. */
  mediaKey?: string
  /** Edit an existing entry (the sheet in edit mode). */
  entryId?: string
  /** TV: preselect a season (and episode). */
  season?: number
  episode?: number
}

export type OverlayRoute = { kind: 'search'; q: string } | ({ kind: 'log' } & LogTarget)

/** Which overlay a URL is, or null for a screen. */
export function parseOverlay(pathname: string, search = ''): OverlayRoute | null {
  const p = new URLSearchParams(search)
  if (pathname === '/search') return { kind: 'search', q: p.get('q') ?? '' }
  if (pathname === '/log') return { kind: 'log' }
  let m = pathname.match(/^\/log\/(movie|tv)\/(\d+)$/)
  if (m) {
    const season = p.get('season')
    const episode = p.get('episode')
    return { kind: 'log', mediaKey: `${m[1]}:${m[2]}`, season: season ? Number(season) : undefined, episode: episode ? Number(episode) : undefined }
  }
  m = pathname.match(/^\/entry\/([^/]+)$/)
  if (m) return { kind: 'log', entryId: decodeURIComponent(m[1]) }
  return null
}
export const isOverlayPath = (pathname: string) => parseOverlay(pathname) !== null

/** The URL for an overlay. */
export function overlayPath(o: OverlayRoute): string {
  if (o.kind === 'search') return o.q ? `/search?q=${encodeURIComponent(o.q)}` : '/search'
  if (o.entryId) return `/entry/${encodeURIComponent(o.entryId)}`
  if (o.mediaKey) {
    const [type, id] = o.mediaKey.split(':')
    const qs = new URLSearchParams()
    if (o.season != null) qs.set('season', String(o.season))
    if (o.episode != null) qs.set('episode', String(o.episode))
    const s = qs.toString()
    return `/log/${type === 'tv' ? 'tv' : 'movie'}/${id}${s ? `?${s}` : ''}`
  }
  return '/log'
}

/** Router state carried by an overlay URL: the screen it was opened over. */
export interface OverlayState {
  bg?: Pick<Location, 'pathname' | 'search' | 'hash' | 'key'> & { state?: unknown }
}

export interface OverlayApi {
  /** The overlay showing right now, if any. */
  current: OverlayKind | null
  /** Open search (optionally with a query). From the log sheet it replaces the sheet. */
  openSearch: (q?: string) => void
  /** Open the log sheet: pick, a title's rating step, or an entry in edit mode. From search it replaces search. */
  openLog: (target?: LogTarget) => void
  /** Close whatever overlay is open (back, if we pushed it; else to the screen underneath). */
  close: () => void
  /** Search: keep ?q= in the URL in step with the field (replace, no history entry). */
  setSearchQuery: (q: string) => void
}

const noop: OverlayApi = { current: null, openSearch: () => {}, openLog: () => {}, close: () => {}, setSearchQuery: () => {} }
export const OverlayContext = createContext<OverlayApi>(noop)

/** open/close search and the log sheet from anywhere inside the app shell. */
export function useOverlay(): OverlayApi {
  return useContext(OverlayContext)
}

/* ---------------- Esc ---------------- */
/**
 * The log sheet can claim Esc (e.g. to confirm discarding a draft): register a handler that returns true when it
 * handled the key. Esc order: pop menu → log sheet (its handler, else close) → search.
 */
let escHandler: (() => boolean) | null = null
export function setOverlayEscape(fn: (() => boolean) | null) {
  escHandler = fn
}
export const overlayEscape = () => (escHandler ? escHandler() : false)
/** Hook form of setOverlayEscape (cleared on unmount). */
export function useOverlayEscape(fn: (() => boolean) | null) {
  useEffect(() => {
    setOverlayEscape(fn)
    return () => setOverlayEscape(null)
  }, [fn])
}

/* ---------------- presence ---------------- */
/**
 * Open/close choreography for an overlay root (`.sx` / `.lg`): mount it hidden, add "open" a frame later so the
 * panel springs in, and on close drop "open" and unmount after the exit (380ms; instant without motion).
 *   const { mounted, shown } = useOverlayPresence(open)
 *   if (!mounted) return null
 *   <div className={`sx${shown ? ' open' : ''}`} …>
 */
export function useOverlayPresence(open: boolean, exitMs = 380): { mounted: boolean; shown: boolean } {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (open) {
      setMounted(true)
      if (!animOK()) {
        setShown(true)
        return
      }
      // two frames: the first paints the closed panel, the second transitions it open
      let r2 = 0
      const r1 = requestAnimationFrame(() => {
        r2 = requestAnimationFrame(() => setShown(true))
      })
      // hidden tabs never run rAF
      const t = setTimeout(() => setShown(true), 120)
      return () => {
        cancelAnimationFrame(r1)
        cancelAnimationFrame(r2)
        clearTimeout(t)
      }
    }
    setShown(false)
    if (!animOK()) {
      setMounted(false)
      return
    }
    const t = setTimeout(() => setMounted(false), exitMs)
    return () => clearTimeout(t)
  }, [open, exitMs])
  return { mounted: mounted || open, shown: open && shown }
}
