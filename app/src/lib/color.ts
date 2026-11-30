/**
 * Colour maths: WCAG contrast, OKLCH / OKLab, and the custom-accent guardrail
 * fitAccent() (spec §3.7). Ported from design-system/_source/core.js and
 * extended with the spec's neutral-pick, no-app-green, gamut-map, ink- and
 * marker-separation and snap rules. Pure: no DOM.
 */
import { EDITIONS, paperName, type Mode, type Theme } from './editions'

export type RGB = [number, number, number]

/** "#RGB" / "#RRGGBB" / "rgb(a)" → [r, g, b, a] (0–255, alpha 0–1). */
export function parseColor(str: string): [number, number, number, number] {
  const s = String(str).trim()
  if (s.startsWith('#')) {
    let h = s.slice(1)
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return [0, 0, 0, 1]
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]
  }
  const m = s.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
    return [p[0], p[1], p[2], p[3] == null ? 1 : p[3]]
  }
  return [0, 0, 0, 1]
}

/** true for "#abc" or "#aabbcc". */
export const isHex = (s: string) => /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s.trim())

export const toHex = ([r, g, b]: RGB | number[]) =>
  '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase()

function relLum(rgb: number[]): number {
  const [r, g, b] = rgb.slice(0, 3).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.x contrast ratio between two colours (order does not matter). Alpha fg is blended over bg. */
export function contrast(fg: string, bg: string): number {
  const b = parseColor(bg)
  const f = parseColor(fg)
  const a = f[3]
  const fa = a < 1 ? [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a)] : f
  const x = relLum(fa)
  const y = relLum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const srgbToLinear = (v: number) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
const linearToSrgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255

/** hex → OKLab [L, a, b]. */
export function hexToOklab(hex: string): [number, number, number] {
  const [r, g, b] = parseColor(hex).slice(0, 3).map(srgbToLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** hex → OKLCH [L, C, H°]. */
export function hexToOklch(hex: string): [number, number, number] {
  const [L, A, B] = hexToOklab(hex)
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360]
}

/** OKLCH → linear-free sRGB 0–255 (unclamped; may be out of gamut). */
function oklchToRgbRaw(L: number, C: number, H: number): RGB {
  const a = C * Math.cos((H * Math.PI) / 180)
  const b = C * Math.sin((H * Math.PI) / 180)
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3)
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const bb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(bb)].map((v) => (isNaN(v) ? 0 : v)) as RGB
}

const inGamut = (rgb: RGB) => rgb.every((v) => v >= -0.5 && v <= 255.5)

/** OKLCH → hex, clipping (use gamutMap for an honest colour). */
export const oklchToHex = (L: number, C: number, H: number) => toHex(oklchToRgbRaw(L, C, H))

/** Keep L and H, reduce C until the colour is inside sRGB (spec §3.7 step 3). */
export function gamutMap(L: number, C: number, H: number): { hex: string; C: number } {
  let c = C
  while (c > 0 && !inGamut(oklchToRgbRaw(L, c, H))) c = Math.max(0, c - 0.002)
  return { hex: oklchToHex(L, c, H), C: c }
}

/** Euclidean OKLab distance (the spec's separation metric). */
export function oklabDistance(a: string, b: string): number {
  const x = hexToOklab(a)
  const y = hexToOklab(b)
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}

const hueDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360
  return Math.min(d, 360 - d)
}
const inGreen = (h: number) => h >= 125 && h <= 165
const wrap = (h: number) => ((h % 360) + 360) % 360

export interface FittedAccent {
  /** The accent fill (and focus colour). */
  fill: string
  /** Accent used as text (same as fill). */
  text: string
  /** Text colour on the accent fill. */
  on: string
  /** Plain-language note for under the picker. */
  note: string
  /** Contrast of `text` on the edition's (worst) paper. */
  ratio: number
  /** true when the colour was changed in any way. */
  adjusted: boolean
  /** Set when the pick snapped to a curated swatch (4d) or a neutral mapped to the ink accent. */
  snappedTo?: string
}

/**
 * Fit a user's custom accent into an edition and mode (spec §3.7).
 * The result always passes: text ≥ 4.5 on paper, on-accent ≥ 4.5, focus ≥ 3.
 */
export function fitAccent(input: string, theme: Theme, mode: Mode): FittedAccent {
  const E = EDITIONS[theme]
  const pal = E.pal[mode]
  const paper = paperName(theme, mode)
  const on = mode === 'light' ? pal.surface : pal.bg
  const inks = [pal.ink, pal.ink2, pal.muted]
  const [mL, mC, mH] = hexToOklch(pal.marker)
  const markerChromatic = mC >= 0.03

  // text on paper (and Magic Hour's worst wash stop) ≥ 4.5, on-accent ≥ 4.5; focus ≥ 3 follows from text ≥ 4.5.
  const contrastOk = (h: string) => contrast(h, pal.textCheckBg) >= 4.5 && contrast(h, pal.bg) >= 4.5 && contrast(on, h) >= 4.5
  const inkDist = (h: string) => Math.min(...inks.map((i) => oklabDistance(h, i)))
  const inkOk = (h: string) => inkDist(h) >= 0.08
  const markerOk = (h: string) => !markerChromatic || oklabDistance(h, pal.marker) >= 0.12
  const allOk = (h: string) => contrastOk(h) && inkOk(h) && markerOk(h)
  const result = (hex: string, note: string, adjusted: boolean, snappedTo?: string): FittedAccent => ({
    fill: hex,
    text: hex,
    on,
    note,
    ratio: contrast(hex, pal.textCheckBg),
    adjusted,
    snappedTo,
  })
  const snapToCurated = (why: string): FittedAccent => {
    const options = E.accents.map((s) => ({ s, hex: mode === 'light' ? s.light : s.dark })).filter((o) => contrastOk(o.hex))
    const pool = options.length ? options : E.accents.map((s) => ({ s, hex: mode === 'light' ? s.light : s.dark }))
    const best = pool.slice().sort((a, b) => oklabDistance(a.hex, hex0) - oklabDistance(b.hex, hex0))[0]
    return result(best.hex, `${why} on ${paper} paper; using ${best.s.name}.`, true, best.s.name)
  }

  const hex0 = isHex(input) ? toHex(parseColor(input)) : '#808080'
  const [L0, C0, H0] = hexToOklch(hex0)
  let [L, C, H] = [L0, C0, H0]
  const notes: string[] = []
  let hueMovedForMarker = false
  let chromaRaised = false

  // 1b · Neutral picks.
  if (C0 < 0.02) {
    const markerAchromatic = !markerChromatic
    if (markerAchromatic) {
      const ink = E.accents.find((s) => s.name === 'Ink' || s.name === 'Bone') ?? E.accents[0]
      const hex = mode === 'light' ? ink.light : ink.dark
      return result(hex, "Neutral picks use this edition's ink accent.", hex !== hex0, ink.name)
    }
    H = hexToOklch(mode === 'light' ? E.accents[0].light : E.accents[0].dark)[2]
    C = 0.05
    notes.push("Neutral picks are warmed toward this edition's own accent hue, clear of the marker.")
  }

  // 2 · No app-green.
  if (inGreen(H)) {
    H = H < 145 ? 115 : 178
    C = Math.min(C, 0.08)
    notes.push(H === 115 ? 'Moved off app green toward olive.' : 'Moved off app green toward verdigris.')
  }

  // 1 · Band snap (L) and chroma cap.
  const band = mode === 'light' ? [0.36, 0.5] : [0.7, 0.82]
  L = Math.min(band[1], Math.max(band[0], L))
  const calmed = C > 0.12
  C = Math.min(C, 0.12)

  // 3 + 4 · Gamut-map, then step L until the contrast checks pass.
  const step = mode === 'light' ? -0.01 : 0.01
  const fixContrast = (l: number, c: number, h: number) => {
    let cur = l
    let g = gamutMap(cur, c, h)
    for (let i = 0; i < 60 && !contrastOk(g.hex); i++) {
      cur += step
      g = gamutMap(cur, c, h)
    }
    return { L: cur, C: g.C, H: h, hex: g.hex }
  }
  let cand = fixContrast(L, C, H)

  // 4b · Ink separation.
  if (!inkOk(cand.hex)) {
    for (let c = C + 0.01; c <= 0.12 + 1e-9 && !inkOk(cand.hex); c += 0.01) {
      const next = fixContrast(cand.L, c, H)
      if (contrastOk(next.hex)) {
        cand = next
        chromaRaised = true
      }
    }
    if (!inkOk(cand.hex)) {
      let best: typeof cand | null = null
      for (let dl = -0.08; dl <= 0.08 + 1e-9; dl += 0.01) {
        const g = gamutMap(cand.L + dl, Math.max(cand.C, C), H)
        if (contrastOk(g.hex) && inkOk(g.hex) && (!best || inkDist(g.hex) > inkDist(best.hex))) best = { L: cand.L + dl, C: g.C, H, hex: g.hex }
      }
      if (best) cand = best
    }
    if (!inkOk(cand.hex)) {
      for (const dh of [25, -25]) {
        const h = wrap(H + dh)
        if (inGreen(h)) continue
        const next = fixContrast(cand.L, Math.max(cand.C, 0.08), h)
        if (contrastOk(next.hex) && inkOk(next.hex)) {
          cand = next
          break
        }
      }
    }
  }

  // 4c · Marker separation.
  if (!markerOk(cand.hex)) {
    const away = wrap(cand.H - mH) <= 180 ? 1 : -1
    for (let turn = 15; turn <= 90 && !markerOk(cand.hex); turn += 15) {
      const h = wrap(cand.H + away * turn)
      if (inGreen(h)) continue
      const next = fixContrast(cand.L, cand.C, h)
      if (contrastOk(next.hex) && inkOk(next.hex)) {
        cand = next
        hueMovedForMarker = true
      }
    }
    if (!markerOk(cand.hex)) {
      const dir = cand.L >= mL ? 1 : -1
      for (let dl = 0.01; dl <= 0.06 + 1e-9 && !markerOk(cand.hex); dl += 0.01) {
        const g = gamutMap(cand.L + dir * dl, cand.C, cand.H)
        if (contrastOk(g.hex) && inkOk(g.hex)) cand = { L: cand.L + dir * dl, C: g.C, H: cand.H, hex: g.hex }
      }
    }
  }

  // 4d · Snap when anything still fails.
  if (!allOk(cand.hex)) {
    const why = !inkOk(cand.hex) ? `Too close to the ink` : !markerOk(cand.hex) ? 'Too close to the marker' : 'Not readable enough'
    return snapToCurated(why)
  }

  // 5 · The note.
  const movedL = Math.abs(cand.L - L0) > 0.015
  const movedC = C0 - cand.C > 0.015 || calmed
  let lead = ''
  if (movedL) lead = mode === 'light' ? (cand.L < L0 ? 'Deepened slightly' : 'Lifted slightly') : cand.L > L0 ? 'Brightened slightly' : 'Softened slightly'
  if (movedC && C0 >= 0.02) lead = lead ? `${lead} and calmed` : 'Calmed'
  if (lead) notes.unshift(`${lead} so text stays readable on ${paper} paper.`)
  if (hueMovedForMarker) notes.push('Turned away from the marker hue.')
  if (chromaRaised && inkDist(cand.hex) >= 0.08) notes.push('Given a little more colour so it stands apart from the ink.')
  const adjusted = cand.hex !== hex0
  if (!notes.length) notes.push(adjusted ? `Fitted to ${paper} paper.` : `Passes as is: ${contrast(cand.hex, pal.textCheckBg).toFixed(1)}:1 on ${paper} paper.`)
  return result(cand.hex, notes.join(' '), adjusted)
}

/** The inline custom properties for a custom accent (applied on <html>, tokens.css §7). */
export function customAccentVars(hex: string, theme: Theme): Record<'--ua-light' | '--ua-light-on' | '--ua-dark' | '--ua-dark-on', string> {
  const l = fitAccent(hex, theme, 'light')
  const d = fitAccent(hex, theme, 'dark')
  return { '--ua-light': l.fill, '--ua-light-on': l.on, '--ua-dark': d.fill, '--ua-dark-on': d.on }
}

/** hueDist is handy for callers comparing hues. */
export { hueDist }
