/**
 * Film / show page hooks (v2): TMDB extras the cached Media doesn't carry (cast photos, the trailer), the
 * page's printed pair with per-film picks that persist, the "more ↓" clamp, and the note on a want-list title.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type MediaType } from '../../db/db'
import { tmdb } from '../../lib/tmdb'
import { useFilmPair } from '../../look/film'
import { animOK } from '../../look/motion'
import { onFilmOverride } from '../../look/palette'
import { isPaletteIndex, type PaletteIndex } from '../../look/palettes'
import { useSettings } from '../../settings/settings'
import { pickTrailer, type VideoLike } from './logic'

/* ---------------- cast photos + trailer (one call: details + credits + videos) ---------------- */

interface RawExtras {
  credits?: {
    cast?: { id: number; name: string; character?: string; profile_path?: string | null; order?: number }[]
    crew?: { id: number; name: string; job?: string; profile_path?: string | null }[]
  }
  /** Shows: who created it. */
  created_by?: { id: number; name: string; profile_path?: string | null }[]
  videos?: { results?: VideoLike[] }
}

export interface CastCard {
  id: number
  name: string
  character: string
  profilePath: string | null
}

/** A director or creator, with the TMDB id their name links to (the person page). */
export interface PersonRef {
  id: number
  name: string
  profilePath: string | null
}

export interface TitleExtras {
  cast: CastCard[]
  /** Film: its directors. Show: its creators. */
  makers: PersonRef[]
  trailer: string | null
}

export function useTitleExtras(type: MediaType, id: number) {
  return useQuery({
    queryKey: ['title-extras', type, id],
    queryFn: async (): Promise<TitleExtras> => {
      const raw = await tmdb<RawExtras>(`/${type}/${id}`, { append_to_response: 'credits,videos' })
      const cast = (raw.credits?.cast ?? [])
        .slice()
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .slice(0, 14)
        .map((c) => ({ id: c.id, name: c.name, character: c.character ?? '', profilePath: c.profile_path ?? null }))
      const made = type === 'tv' ? (raw.created_by ?? []) : (raw.credits?.crew ?? []).filter((c) => c.job === 'Director')
      const makers = made.filter((c, i) => made.findIndex((d) => d.id === c.id) === i).map((c) => ({ id: c.id, name: c.name, profilePath: c.profile_path ?? null }))
      return { cast, makers, trailer: pickTrailer(raw.videos?.results) }
    },
    staleTime: 6 * 60 * 60 * 1000,
    retry: 1,
  })
}

/* ---------------- the printed pair: your pick for this film (kept), else auto colour ---------------- */

const STORE = 'intertitle-film-pairs'
const MAX_KEPT = 400

function readPairs(): Record<string, number> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORE) || '{}')
    return v && typeof v === 'object' ? (v as Record<string, number>) : {}
  } catch {
    return {}
  }
}

export function storedPair(key: string): PaletteIndex | null {
  const n = readPairs()[key]
  return isPaletteIndex(n) ? n : null
}

function storePair(key: string, n: PaletteIndex) {
  try {
    const all = readPairs()
    delete all[key]
    all[key] = n
    const keys = Object.keys(all)
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_KEPT))) delete all[k]
    localStorage.setItem(STORE, JSON.stringify(all))
  } catch {
    /* private mode / full: the pick lasts the session */
  }
}

/**
 * null (= your own pair) unless "film pages in their own colours" is on. Then: a pair you picked for it (the ↻ sticker, or a rail swatch on a loud film page),
 * remembered per film across visits; else the pair nearest its poster (useFilmPair); else null.
 */
export function useFilmPairKept(key: string, posterPath: string | null | undefined): { pair: PaletteIndex | null; choose: (n: PaletteIndex) => void } {
  const [{ autoColour }] = useSettings()
  const { pair: auto, setPair } = useFilmPair(key, posterPath)
  const [mine, setMine] = useState<PaletteIndex | null>(() => storedPair(key))
  const choose = useCallback(
    (n: PaletteIndex) => {
      setMine(n)
      storePair(key, n)
      setPair(n)
    },
    [key, setPair],
  )
  // registered after useFilmPair's own handler, so rail swatches land here (and are kept)
  useEffect(() => onFilmOverride(choose), [choose])
  return { pair: autoColour ? (mine ?? auto) : null, choose }
}

/* ---------------- "more ↓": a clamped block that opens ---------------- */

export function useClamp<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T>(null)
  const [over, setOver] = useState(false)
  const [open, setOpen] = useState(false)
  const from = useRef<number | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || open) return
    const check = () => setOver(el.scrollHeight > el.clientHeight + 2)
    check()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [open, dep])

  // animate the height change after the class flips (mockup film.js toggleClamp)
  useLayoutEffect(() => {
    const el = ref.current
    const h0 = from.current
    from.current = null
    if (!el || h0 === null || !animOK()) return
    const h1 = el.getBoundingClientRect().height
    el.animate([{ maxHeight: `${h0}px` }, { maxHeight: `${h1}px` }], { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' })
  }, [open])

  const toggle = useCallback(() => {
    from.current = ref.current ? ref.current.getBoundingClientRect().height : null
    setOpen((o) => !o)
  }, [])
  return { ref, over, open, toggle }
}

/* ---------------- the note on a want-list title ---------------- */

/** Live: the note on this title's watchlist row ('' when there's none, or it's off the list). */
export function useWatchNote(mediaKey: string): string {
  return useLiveQuery(
    async () => {
      const row = await db.watchlist.get(mediaKey)
      return row && !row.deletedAt ? (row.note ?? '').trim() : ''
    },
    [mediaKey],
    '',
  )
}
