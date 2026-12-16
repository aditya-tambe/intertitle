/**
 * The palette engine: a port of mockups/e-app/js/core.js (palettes, print state, squeegee reprint, contrast audit)
 * plus tmdb.js autoPalette (a poster's dominant hue → the nearest pair).
 *
 * Two print states:
 *   - the app pair (settings.palette), and
 *   - the shell pair: loud tone only, a film page reprints the whole app (chrome included) in its own pair.
 *     Calm never reprints the shell (f-calm lib.js hasShell = false): the film page prints just itself
 *     (`.film[data-pal]` + paletteStyle(n)); see filmPrintsShell() and useFilmPrint() in ./film.ts.
 */
import { getSettings, registerPaletteApplier, setSettings, subscribeSettings } from '../settings/settings'
import { PALETTES, PALETTE_KEYS, cssVar, isPaletteIndex, paletteStyle, paletteVars, type PaletteIndex, type PaletteKey } from './palettes'
import { animOK, announce } from './motion'

export { PALETTES, paletteStyle, paletteVars, isPaletteIndex, type PaletteIndex }

const hasDOM = typeof document !== 'undefined'
const root = () => document.documentElement

type RGB = [number, number, number]
type ColourSet = Record<PaletteKey, RGB>

export const hex2rgb = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgbStr = (c: RGB) => `rgb(${c.map((v) => Math.round(v)).join(',')})`
const toSet = (n: number): ColourSet => {
  const p = PALETTES[n] ?? PALETTES[0]
  return Object.fromEntries(PALETTE_KEYS.map((k) => [k, hex2rgb(p[k])])) as ColourSet
}

/* ---------------- duotone maps ---------------- */
/** The six bands the duotone filter maps luminance into (deep, ink, ink, pop, paper, paper). */
const bandsOf = (c: ColourSet): RGB[] => [c.deep, c.ink, c.ink, c.pop, c.paper, c.paper]
/** tableValues for the R, G and B feFuncs of a pair. */
export function duoTables(n: number): [string, string, string] {
  const bands = bandsOf(toSet(n))
  return [0, 1, 2].map((ch) => bands.map((b) => (b[ch] / 255).toFixed(4)).join(' ')) as [string, string, string]
}
function writeLiveMap(c: ColourSet) {
  const map = document.querySelector('.duo-map[data-pal="live"]')
  if (!map) return
  const bands = bandsOf(c)
  map.querySelectorAll('feFuncR, feFuncG, feFuncB').forEach((f, ch) => f.setAttribute('tableValues', bands.map((b) => (b[ch] / 255).toFixed(4)).join(' ')))
}

/** Writes the root tokens, the live #duo filter and the flat floods. The fixed #duo-0..4 maps are never touched. */
export function applyColours(n: number) {
  if (!hasDOM) return
  const c = toSet(n)
  const r = root()
  for (const k of PALETTE_KEYS) r.style.setProperty(cssVar(k), rgbStr(c[k]))
  writeLiveMap(c)
  document.querySelectorAll<SVGElement>('.flood').forEach((f) => {
    const k = f.dataset.k as PaletteKey | undefined
    if (k && c[k]) f.setAttribute('flood-color', rgbStr(c[k]))
  })
}
/** The browser/status-bar colour follows the page ground: paper in calm, deep in loud (where the chrome is deep). */
export const themeColourFor = (n: number, tone: string) => {
  const p = PALETTES[n] ?? PALETTES[0]
  return tone === 'loud' ? p.deep : p.paper
}
export function setThemeColour(n: number) {
  if (!hasDOM) return
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', themeColourFor(n, getSettings().tone))
}

/* ---------------- print state ---------------- */
let shellPal: PaletteIndex | null = null // null = the app pair; a number = a film's own pair (loud only)
/** The pair the shell is printed in right now (null = the app pair). */
export const shellPalette = () => shellPal
/** The pair on screen right now: the shell pair if a film owns it, else the app pair. */
export const shownPalette = (): PaletteIndex => shellPal ?? getSettings().palette

/** Loud: a film page reprints the whole shell. Calm: only the film page itself. */
export const filmPrintsShell = () => getSettings().tone === 'loud'

// the overlay host registers how to tell if search or log is open (a reprint never runs under an overlay)
let overlayOpen: () => boolean = () => false
export const setOverlayCheck = (fn: () => boolean) => {
  overlayOpen = fn
}

/* count every view transition on the page (nav moves, morphs, reprints) so a recolour never stacks on one */
let vtCount = 0
const vtBusy = () => vtCount > 0
export const viewTransitionsInFlight = () => vtCount
/** look/nav.ts and reprint() report the transitions they start. */
export function trackTransition(vt: ViewTransition) {
  vtCount++
  const done = () => {
    vtCount = Math.max(0, vtCount - 1)
  }
  vt.finished.then(done, done)
}
const forcedColours = hasDOM && window.matchMedia ? window.matchMedia('(forced-colors: active)') : null

/* listeners get (the pair on screen now, { app, shell }) so rail swatches can mark the shell pair on film pages */
type PaletteListener = (shown: PaletteIndex, info: { app: PaletteIndex; shell: PaletteIndex | null }) => void
const palListeners = new Set<PaletteListener>()
export function onPalette(fn: PaletteListener): () => void {
  palListeners.add(fn)
  return () => {
    palListeners.delete(fn)
  }
}
const notify = (shown: PaletteIndex) => palListeners.forEach((fn) => fn(shown, { app: getSettings().palette, shell: shellPal }))

/** Set while palette.ts itself starts a view transition, so look/nav.ts leaves it alone. */
export let ownTransition = false

export interface ReprintOrigin {
  x?: number
  y?: number
  dir?: 'ltr' | 'ttb'
}

/* reprint: the new print is dragged across the old one behind a pop-coloured squeegee bead, on an 8° angle */
export function reprint(n: number, origin: ReprintOrigin | null = null, instant = false) {
  if (!hasDOM) return
  const doc = document as Document & { startViewTransition?: (cb: () => void) => ViewTransition }
  if (instant || !animOK() || !doc.startViewTransition || overlayOpen() || vtBusy() || forcedColours?.matches) {
    applyColours(n)
    return
  }
  const r = root()
  const dir = origin?.dir ?? (origin && (origin.x ?? 0) < innerWidth * 0.4 ? 'ltr' : origin && (origin.y ?? innerHeight) < innerHeight * 0.5 ? 'ttb' : 'ltr')
  document.querySelectorAll<HTMLElement>('[style*="view-transition-name"]').forEach((el) => {
    el.style.viewTransitionName = ''
  })
  r.dataset.dir = 'reprint'
  r.dataset.wipe = dir
  r.classList.add('reprinting')
  document.querySelectorAll('.squeegee').forEach((s) => s.remove())
  const sq = document.createElement('i')
  sq.className = 'squeegee'
  sq.setAttribute('aria-hidden', 'true')
  sq.style.viewTransitionName = 'squeegee'
  sq.style.background = (PALETTES[n] ?? PALETTES[0]).pop
  document.body.append(sq)
  let vt: ViewTransition | null = null
  ownTransition = true
  try {
    vt = doc.startViewTransition(() => applyColours(n))
  } catch {
    vt = null
  } finally {
    ownTransition = false
  }
  let landed = false
  let watch = 0
  const done = () => {
    if (landed) return
    landed = true
    clearTimeout(watch)
    sq.remove()
    r.classList.remove('reprinting')
    if (r.dataset.dir === 'reprint') delete r.dataset.dir
    delete r.dataset.wipe
    document.dispatchEvent(new CustomEvent('reprinted', { detail: { palette: n } }))
  }
  if (!vt) {
    applyColours(n)
    done()
    return
  }
  trackTransition(vt)
  vt.ready.catch(() => {})
  vt.updateCallbackDone.catch(() => {})
  vt.finished.then(done, done)
  // a document that isn't painting frames never runs the transition: land the new print anyway
  watch = window.setTimeout(() => {
    if (landed) return
    try {
      vt?.skipTransition()
    } catch {
      /* ignore */
    }
    applyColours(n)
    done()
  }, 1400)
}

/* settings.palette changed: reprint (unless a film owns the shell right now) */
let pendingOrigin: { origin: ReprintOrigin | null; instant: boolean } | null = null
let booted = false
registerPaletteApplier((n, prev) => {
  if (!hasDOM) return
  const how = pendingOrigin
  pendingOrigin = null
  if (shellPal !== null) {
    notify(shellPal)
    return
  }
  notify(n)
  setThemeColour(n)
  // the very first apply (boot) and anything before the duo filters exist land instantly
  reprint(n, how?.origin ?? null, !booted || prev === null || (how?.instant ?? false))
})

/** Change the app pair (persists to settings) with the squeegee reprint from `origin`. */
export function setPalette(n: number, opts: { origin?: ReprintOrigin | null; instant?: boolean } = {}) {
  if (!isPaletteIndex(n)) return
  if (getSettings().palette === n) {
    if (shellPal === null) applyColours(n)
    return
  }
  pendingOrigin = { origin: opts.origin ?? null, instant: !!opts.instant }
  setSettings({ palette: n })
}

/** One print per screen (loud): a film page reprints the whole app in its own pair; null = back to the app pair. */
export function printShell(n: number | null | undefined, { animate = false, origin = null }: { animate?: boolean; origin?: ReprintOrigin | null } = {}) {
  if (!hasDOM) return
  const next = n === undefined || n === null || !isPaletteIndex(n) ? null : n
  if (next === shellPal) return
  shellPal = next
  const target = next ?? getSettings().palette
  if (next === null) delete root().dataset.shell
  else root().dataset.shell = 'film'
  setThemeColour(target)
  notify(target)
  reprint(target, origin, !animate)
  if (next !== null && /audit/.test(location.search)) auditPalettes(next)
}

/* rail swatches: on a film page (loud) they print just that film; elsewhere they change the app pair.
   The film page registers how to store a per-film override with onFilmOverride(fn(n)). */
let filmOverride: ((n: PaletteIndex) => void) | null = null
export function onFilmOverride(fn: ((n: PaletteIndex) => void) | null): () => void {
  filmOverride = fn
  return () => {
    if (filmOverride === fn) filmOverride = null
  }
}
export function pickPalette(n: number, origin: ReprintOrigin | null = null): 'film' | 'app' {
  if (!isPaletteIndex(n)) return 'app'
  if (hasDOM && root().dataset.shell === 'film') {
    if (filmOverride) filmOverride(n)
    printShell(n, { animate: true, origin: { ...(origin || {}), dir: origin?.dir ?? 'ltr' } })
    announce(`printed in ${PALETTES[n].name}. just this film.`)
    return 'film'
  }
  setPalette(n, { origin })
  return 'app'
}

/* ---------------- auto colour: which pair is nearest the poster's dominant hue? ---------------- */
export function rgb2hsl([r, g, b]: RGB): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  const l = (mx + mn) / 2
  let h = 0
  let s = 0
  if (mx !== mn) {
    const d = mx - mn
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
    h *= 60
  }
  return [h, s, l]
}
/** Hue/sat/lightness of each pair's ink. */
export const PAL_HUES = PALETTES.map((p) => rgb2hsl(hex2rgb(p.ink)))

const HUE_KEY = 'intertitle-hues'
let hueCache: Record<string, PaletteIndex> | null = null
function hues(): Record<string, PaletteIndex> {
  if (hueCache) return hueCache
  try {
    hueCache = JSON.parse(localStorage.getItem(HUE_KEY) || '{}') as Record<string, PaletteIndex>
  } catch {
    hueCache = {}
  }
  return hueCache
}
function saveHues() {
  try {
    const h = hues()
    const keys = Object.keys(h)
    // keep the cache small: the newest 600 films
    if (keys.length > 600) for (const k of keys.slice(0, keys.length - 600)) delete h[k]
    localStorage.setItem(HUE_KEY, JSON.stringify(h))
  } catch {
    /* ignore */
  }
}
/** The cached pair for a film (media key, e.g. "movie:603"), or null if it hasn't been read yet. */
export function getHue(key: string): PaletteIndex | null {
  const h = hues()
  return key in h ? h[key] : null
}

/** The pick for a decoded image. Pure maths on RGBA pixels. */
export function pickFromPixels(d: Uint8ClampedArray): PaletteIndex {
  const bins = new Array<number>(36).fill(0)
  let satSum = 0
  let n = 0
  for (let i = 0; i < d.length; i += 4) {
    const [hh, s, l] = rgb2hsl([d[i], d[i + 1], d[i + 2]])
    const wgt = s * (1 - Math.abs(l - 0.5) * 2)
    satSum += wgt
    n++
    bins[Math.floor(hh / 10) % 36] += wgt
  }
  if (!n || satSum / n < 0.09) return 3 // basically black & white → last reel
  const score = (b: number) => bins[(b + 35) % 36] * 0.5 + bins[b] + bins[(b + 1) % 36] * 0.5
  let best = 0
  for (let b = 0; b < 36; b++) if (score(b) > score(best)) best = b
  const hue = best * 10 + 5
  let pick: PaletteIndex = 0
  let bd = 999
  PAL_HUES.forEach(([ph, ps], idx) => {
    if (ps < 0.2) return // greys don't compete on hue
    const dd = Math.min(Math.abs(ph - hue), 360 - Math.abs(ph - hue))
    if (dd < bd) {
      bd = dd
      pick = idx as PaletteIndex
    }
  })
  // warm yellows/oranges read best on the cobalt-on-butter pair
  if (hue >= 35 && hue <= 70) pick = 0
  return pick
}

const inflight = new Map<string, Promise<PaletteIndex | null>>()
/**
 * Read a poster (a proxied URL from lib/tmdb posterUrl(path, 'w92'); CORS is allowed) on a canvas and cache the
 * nearest pair under `key`. Resolves null if the image can't be read.
 */
export function autoPalette(key: string, posterSrc: string | null | undefined): Promise<PaletteIndex | null> {
  const hit = getHue(key)
  if (hit !== null) return Promise.resolve(hit)
  if (!posterSrc || !hasDOM) return Promise.resolve(null)
  const running = inflight.get(key)
  if (running) return running
  const p = (async () => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.src = posterSrc
    try {
      await img.decode()
    } catch {
      return null
    }
    try {
      const c = document.createElement('canvas')
      const w = 30
      const h = 45
      c.width = w
      c.height = h
      const x = c.getContext('2d', { willReadFrequently: true })
      if (!x) return null
      x.drawImage(img, 0, 0, w, h)
      const pick = pickFromPixels(x.getImageData(0, 0, w, h).data)
      hues()[key] = pick
      saveHues()
      return pick
    } catch {
      return null
    }
  })().finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

/* ---------------- contrast audit (?audit) ---------------- */
const lum = (h: string) =>
  hex2rgb(h)
    .map((v) => {
      v /= 255
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
    })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
/** WCAG contrast ratio of two hexes. */
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
export function auditPalettes(only: number | null = null): Record<string, Record<string, number>> {
  const rows: Record<string, Record<string, number>> = {}
  PALETTES.forEach((p, n) => {
    if (only != null && n !== only) return
    const checks: [string, string, string, number][] = [
      ['pop/paper', p.pop, p.paper, 3],
      ['pop/ink', p.pop, p.ink, 3],
      ['popOn/pop', p.popOn, p.pop, 4.5],
      ['ink/paper', p.ink, p.paper, 4.5],
      ['deep/paper', p.deep, p.paper, 4.5],
      ['focus ink on paper', p.ink, p.paper, 3],
      ['focus paper on ink', p.paper, p.ink, 3],
    ]
    const row: Record<string, number> = {}
    checks.forEach(([k, a, b, min]) => {
      const c = contrast(a, b)
      row[k] = +c.toFixed(2)
      if (c < min) console.warn(`[audit] ${p.name}: ${k} ${c.toFixed(2)}:1 is under ${min}:1`)
    })
    rows[only != null ? `${p.name} (film)` : p.name] = row
  })
  console.table(rows)
  return rows
}

/** Boot: called once by <DuoFilters/> after the filter defs exist. Lands the saved pair instantly. */
export function bootPalette() {
  if (!hasDOM || booted) return
  booted = true
  // a tone change (calm ↔ loud) moves the status bar between paper and deep without a palette change
  let tone = getSettings().tone
  subscribeSettings(() => {
    const t = getSettings().tone
    if (t === tone) return
    tone = t
    setThemeColour(shellPal ?? getSettings().palette)
  })
  const n = getSettings().palette
  applyColours(n)
  setThemeColour(n)
  if (/audit/.test(location.search)) setTimeout(() => auditPalettes(), 0)
}
