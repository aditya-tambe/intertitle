/**
 * Per-image levels for the duotone print (audit A19).
 *
 * The #duo filters map a poster's grey into six fixed bands (deep, ink, ink, pop, paper, paper). A dark poster lands
 * almost entirely in the deep band and prints as a solid block; a white one lands in paper and prints as a blank card.
 * So every img.duo is read once on a tiny canvas (same-origin proxy, crossOrigin=anonymous) and, only when the default
 * print would collapse, gets `--lv: brightness() contrast()` — CSS runs that before url(#duo), which stretches the
 * poster's own range across the bands. A poster with no range at all (one flat colour) prints plain instead
 * (`data-flat`). Normal posters are left alone, so the designed look is unchanged for them.
 */

/** The filter's grey and its pre-map (DuoFilters.tsx: .30 .55 .15, then slope 1.45, intercept -.2). */
const grey = (r: number, g: number, b: number) => (0.3 * r + 0.55 * g + 0.15 * b) / 255
const premap = (v: number) => 1.45 * v - 0.2

/**
 * A two-point fit on the poster's own quantiles: its darkest 15% prints deep and its lightest 30% prints paper, so
 * the ink and pop bands get the middle 55% (a linear min–max stretch isn't enough: a mostly white poster still
 * lands mostly in paper). Grey values of the band edges after the pre-map: deep|ink at 1/6, pop|paper at 2/3.
 */
const Q_LO = 0.15
const Q_HI = 0.7
const TARGET_LO = (0.2 + 1 / 6) / 1.45
const TARGET_HI = (0.2 + 2 / 3) / 1.45
/** Share of the poster in the deep band, or in the two paper bands, that counts as "prints as one colour". */
const COLLAPSE = 0.6
/** A grey range narrower than this is a flat poster: print it plain. */
const FLAT = 0.06

export type Levels = { b: number; c: number } | 'flat' | null

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const round = (v: number) => Math.round(v * 100) / 100

/** Pure: RGBA pixels → null (print as is), 'flat' (print plain) or the brightness/contrast to run before the duotone. */
export function levelsFromPixels(data: ArrayLike<number>): Levels {
  const g: number[] = []
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    g.push(grey(data[i], data[i + 1], data[i + 2]))
  }
  if (g.length < 16) return null
  let deep = 0
  let paper = 0
  for (const v of g) {
    const m = premap(v)
    if (m < 1 / 6) deep++
    else if (m >= 4 / 6) paper++
  }
  if (deep / g.length < COLLAPSE && paper / g.length < COLLAPSE) return null
  g.sort((a, b) => a - b)
  const q = (p: number) => g[Math.min(g.length - 1, Math.floor(g.length * p))]
  if (q(0.97) - q(0.03) < FLAT) return 'flat'
  let lo = q(Q_LO)
  let hi = q(Q_HI)
  if (hi - lo < 0.02) [lo, hi] = [q(0.03), q(0.97)] // most of it one tone: fit the whole range instead
  // brightness(b) then contrast(c) about .5:  (b·x − .5)·c + .5.  Solve lo → TARGET_LO, hi → TARGET_HI.
  const k = TARGET_HI - TARGET_LO
  const b = 0.5 / (lo - ((TARGET_LO - 0.5) * (hi - lo)) / k)
  const c = k / (b * (hi - lo))
  return { b: round(clamp(b, 0.3, 4)), c: round(clamp(c, 0.5, 4)) }
}

export const levelsCss = (l: { b: number; c: number }) => `brightness(${l.b}) contrast(${l.c})`

/* ---------------- DOM ---------------- */
const cache = new Map<string, Levels>()
let canvas: HTMLCanvasElement | null = null

function read(img: HTMLImageElement): Levels {
  const src = img.currentSrc || img.src
  if (!src) return null
  const hit = cache.get(src)
  if (hit !== undefined) return hit
  let out: Levels = null
  try {
    canvas ??= document.createElement('canvas')
    canvas.width = 24
    canvas.height = 36
    const x = canvas.getContext('2d', { willReadFrequently: true })
    if (x) {
      x.clearRect(0, 0, 24, 36)
      x.drawImage(img, 0, 0, 24, 36)
      out = levelsFromPixels(x.getImageData(0, 0, 24, 36).data)
    }
  } catch {
    out = null // a tainted (cross-origin) image can't be read: print it as is
  }
  if (cache.size > 800) cache.clear()
  cache.set(src, out)
  return out
}

function apply(img: HTMLImageElement) {
  if (!img.classList.contains('duo') || !img.complete || !img.naturalWidth) return
  const l = read(img)
  if (l && l !== 'flat') img.style.setProperty('--lv', levelsCss(l))
  else img.style.removeProperty('--lv')
  img.toggleAttribute('data-flat', l === 'flat')
}

let installed = false
/** Once, at boot: level every img.duo as it loads (load doesn't bubble, so listen in the capture phase). */
export function installDuoLevels() {
  if (installed || typeof document === 'undefined') return
  installed = true
  document.addEventListener(
    'load',
    (e) => {
      const t = e.target
      if (t instanceof HTMLImageElement) apply(t)
    },
    true,
  )
  document.querySelectorAll<HTMLImageElement>('img.duo').forEach(apply)
}
