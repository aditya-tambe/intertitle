/**
 * A film page printed in its own pair (mockup film.js pairFor / printShell / reprint ↻ / auto colour).
 *
 *   const { pair, setPair } = useFilmPair(mediaKey, media?.posterPath)   // auto colour, per-film override
 *   const printProps = useFilmPrint(pair, { originRef: heroRef })         // loud: reprints the shell; calm: the page
 *   <div className="film" data-key={mediaKey} {...printProps}> … </div>
 *
 * Loud (filmPrintsShell() === true): the whole app, chrome included, reprints in the film's pair while the page is
 * mounted and goes back to the app pair when it unmounts. Calm: only `.film` is printed in the pair
 * (data-pal + the six CSS vars); the tab bar, rail and the rest keep the reader's pair.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { posterUrl } from '../lib/tmdb'
import { getSettings, subscribeSettings, useSettings } from '../settings/settings'
import { autoPalette, filmPrintsShell, getHue, onFilmOverride, printShell, type ReprintOrigin } from './palette'
import { isPaletteIndex, paletteStyle, type PaletteIndex } from './palettes'

/* per-film overrides for this session (the ↻ reprint sticker, rail swatches on a loud film page) */
const overrides = new Map<string, PaletteIndex>()

/**
 * With auto colour on, the pair a film prints in: one you picked for it this session, else the pair nearest its
 * poster's hue (read once through the proxy on a canvas, then cached). Off (the default): null, the reader's own pair.
 */
export function useFilmPair(mediaKey: string | null | undefined, posterPath?: string | null): { pair: PaletteIndex | null; setPair: (n: PaletteIndex) => void } {
  const [settings] = useSettings()
  const [, bump] = useState(0)
  const key = mediaKey ?? ''
  const auto = settings.autoColour
  const pair: PaletteIndex | null = !key || !auto ? null : (overrides.get(key) ?? getHue(key))

  useEffect(() => {
    if (!key || !auto || pair !== null || !posterPath) return
    let live = true
    void autoPalette(key, posterUrl(posterPath, 'w92')).then((n) => {
      if (live && n !== null) bump((x) => x + 1)
    })
    return () => {
      live = false
    }
  }, [key, auto, pair, posterPath])

  const setPair = useCallback(
    (n: PaletteIndex) => {
      if (!key || !isPaletteIndex(n)) return
      overrides.set(key, n)
      bump((x) => x + 1)
    },
    [key],
  )
  // rail swatches on a loud film page print just this film
  useEffect(() => (key ? onFilmOverride(setPair) : undefined), [key, setPair])
  return { pair, setPair }
}

const toneSnapshot = () => getSettings().tone

/**
 * Print a film page in `pair` (null = the reader's pair). Returns the props for the `.film` root.
 * The first print lands instantly (so the page transition's new snapshot is already in the film's inks); later
 * changes (auto colour arriving, ↻ reprint) wipe in with the squeegee from `originRef`'s centre.
 */
export function useFilmPrint(pair: PaletteIndex | null, { originRef }: { originRef?: { current: Element | null } } = {}): { 'data-pal'?: string; style?: CSSProperties } {
  const tone = useSyncExternalStore(subscribeSettings, toneSnapshot, toneSnapshot)
  const loud = tone === 'loud'
  const first = useRef(true)

  useLayoutEffect(() => {
    if (!filmPrintsShell()) return
    let origin: ReprintOrigin | null = null
    const el = originRef?.current
    if (el) {
      const b = el.getBoundingClientRect()
      origin = { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }
    }
    printShell(pair, { animate: !first.current, origin })
    first.current = false
  }, [pair, loud, originRef])

  // leaving the page (or switching to calm) hands the shell back to the app pair
  useLayoutEffect(() => {
    if (!loud) return
    return () => printShell(null)
  }, [loud])

  if (loud || pair === null) return {}
  return { 'data-pal': String(pair), style: paletteStyle(pair) as CSSProperties }
}
