/**
 * The shareable 9:16 year card (v2): a 1080×1920 PNG drawn on a canvas in the card's two-ink pair, the same
 * print as the on-screen card (features/stats/YearCardFace.tsx): wordmark, the giant year, a fan of the top
 * posters screen-printed through the pair's duotone bands, the log count, the line, the top films as credits,
 * the "my year in film" badge and the footer numbers. Posters load through the image proxy in CORS mode
 * (Access-Control-Allow-Origin: *), so the canvas stays readable; a poster that fails prints as a flat ink
 * panel with its initial instead. Browser only (except the small pure helpers at the top, which are tested).
 */
import type { RatingMode } from '../../lib/rating'
import { ratingText } from '../../lib/rating'
import { posterUrl } from '../../lib/tmdb'
import { PALETTES } from '../../look/palettes'
import { levelsFromPixels } from '../../look/duoLevels'
import type { TopFilm, Totals } from './compute'

export const W = 1080
export const H = 1920

export const programmeFileName = (year: number | string) => `intertitle-${year}-programme.png`

/** The count line's words: "86 films" (or "104 watches" when TV is in the mix). */
export function countPhrase(t: Pick<Totals, 'logs' | 'filmLogs'>): string {
  const word = t.logs === t.filmLogs ? (t.logs === 1 ? 'film' : 'films') : t.logs === 1 ? 'watch' : 'watches'
  return `${t.logs} ${word}`
}

/** The value at the end of a credits line: the rating in the active style, else the year. */
export function creditValue(f: Pick<TopFilm, 'rating' | 'liked'> & { year?: number }, mode: RatingMode): string {
  if (mode === 'like') return f.liked ? 'Liked' : f.year ? String(f.year) : ''
  if (f.rating != null) return mode === 'ten' ? `${f.rating}/10` : `${ratingText(f.rating)}★`
  return f.year ? String(f.year) : ''
}

/* ---------------- drawing ---------------- */

export interface ShareCardInput {
  /** "2026" (or "all time"). */
  label: string
  /** Palette index the card is printed in. */
  palette: number
  logs: number
  hours: number
  liked: number
  /** "mostly kurosawa. mostly fridays." */
  line: string
  /** Poster paths for the fan (up to four). */
  fan: (string | null | undefined)[]
  /** Top films for the credits (title, rating 1–10, year). */
  films: { title: string; rating: number | null; liked: boolean; year?: number }[]
  rating: RatingMode
}

type RGB = [number, number, number]
const rgb = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    const t = setTimeout(() => res(null), 8000)
    img.onload = () => {
      clearTimeout(t)
      res(img)
    }
    img.onerror = () => {
      clearTimeout(t)
      res(null)
    }
    img.src = src
  })
}

/** Screen-print an image into the pair's six bands (the #duo-n filter, in pixels). Null if the canvas is tainted. */
function duotone(img: HTMLImageElement, w: number, h: number, n: number): HTMLCanvasElement | null {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')
  if (!x) return null
  // cover-fit
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const dw = img.naturalWidth * s
  const dh = img.naturalHeight * s
  x.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
  let data: ImageData
  try {
    data = x.getImageData(0, 0, w, h)
  } catch {
    return null
  }
  const p = PALETTES[n] ?? PALETTES[0]
  const bands: RGB[] = [p.deep, p.ink, p.ink, p.pop, p.paper, p.paper].map(rgb)
  const d = data.data
  // the same per-image levels as on screen (look/duoLevels.ts): a flat poster prints plain, a dark/white one is stretched
  const lv = levelsFromPixels(d)
  if (lv === 'flat') return c
  for (let i = 0; i < d.length; i += 4) {
    let g = (0.3 * d[i] + 0.55 * d[i + 1] + 0.15 * d[i + 2]) / 255
    if (lv) g = Math.min(1, Math.max(0, (lv.b * g - 0.5) * lv.c + 0.5))
    const v = Math.min(1, Math.max(0, 1.45 * g - 0.2))
    const b = bands[Math.min(5, Math.floor(v * 6))]
    d[i] = b[0]
    d[i + 1] = b[1]
    d[i + 2] = b[2]
  }
  x.putImageData(data, 0, 0)
  return c
}

function roundRect(x: CanvasRenderingContext2D, l: number, t: number, w: number, h: number, r: number) {
  x.beginPath()
  x.roundRect(l, t, w, h, r)
}

/** Wrap `text` to `maxW`, at most `lines` lines (the last one ellipsed). */
function wrap(x: CanvasRenderingContext2D, text: string, maxW: number, lines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (x.measureText(next).width <= maxW || !cur) cur = next
    else {
      out.push(cur)
      cur = w
    }
  }
  if (cur) out.push(cur)
  if (out.length > lines) {
    const keep = out.slice(0, lines)
    let last = keep[lines - 1]
    while (last.length > 1 && x.measureText(`${last}…`).width > maxW) last = last.slice(0, -1)
    keep[lines - 1] = `${last}…`
    return keep
  }
  return out
}

function ellipse(x: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (x.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && x.measureText(`${t}…`).width > maxW) t = t.slice(0, -1)
  return `${t}…`
}

/** Text around a circle (the rotating badge, held still). */
function ringText(x: CanvasRenderingContext2D, text: string, cx: number, cy: number, r: number) {
  const chars = [...text]
  const total = chars.reduce((a, ch) => a + x.measureText(ch).width, 0)
  const scale = (2 * Math.PI * r) / total
  let a = -Math.PI / 2
  for (const ch of chars) {
    const w = x.measureText(ch).width * scale
    x.save()
    x.translate(cx + r * Math.cos(a + w / r / 2), cy + r * Math.sin(a + w / r / 2))
    x.rotate(a + w / r / 2 + Math.PI / 2)
    x.fillText(ch, 0, 0)
    x.restore()
    a += w / r
  }
}

const SERIF = '"Fraunces", Georgia, serif'
const SANS = '"Inter Tight", "Helvetica Neue", Arial, sans-serif'

async function fontsReady() {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.all(
    [`560 200px ${SERIF}`, `italic 440 200px ${SERIF}`, `800 30px ${SANS}`, `700 30px ${SANS}`].map((f) => document.fonts.load(f).catch(() => [])),
  )
}

/** Draw the card and return it as a PNG blob. */
export async function renderShareCard(input: ShareCardInput): Promise<Blob> {
  await fontsReady()
  const p = PALETTES[input.palette] ?? PALETTES[0]
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')
  if (!x) throw new Error('no canvas')
  const bg = p.ink
  const fg = p.paper
  x.fillStyle = bg
  x.fillRect(0, 0, W, H)

  // paper grain: a light speckle of the paper ink
  x.fillStyle = fg
  x.globalAlpha = 0.05
  for (let i = 0; i < 9000; i++) {
    const r = Math.random()
    x.fillRect(Math.random() * W, Math.random() * H, 1 + r * 2, 1 + r * 2)
  }
  x.globalAlpha = 1

  const pad = 76
  x.textBaseline = 'alphabetic'

  // wordmark
  x.fillStyle = fg
  x.font = `800 30px ${SANS}`
  x.letterSpacing = '8px'
  x.fillText('LOVE, CINEMA', pad, pad + 26)
  x.letterSpacing = '0px'

  // the year
  x.font = `560 300px ${SERIF}`
  x.letterSpacing = '-12px'
  const yearText = `${input.label}.`
  let ys = 300
  while (x.measureText(yearText).width > W - pad * 2 && ys > 120) {
    ys -= 10
    x.font = `560 ${ys}px ${SERIF}`
  }
  x.fillText(yearText, pad - 8, pad + 60 + ys * 0.78)
  x.letterSpacing = '0px'
  const fanTop = pad + 60 + ys * 0.78 + 40

  // the fan
  const pw = 340
  const ph = 510
  const posters = await Promise.all(input.fan.slice(0, 4).map((path) => (path ? loadImage(posterUrl(path, 'w500') ?? '') : Promise.resolve(null))))
  posters.forEach((img, k) => {
    x.save()
    const left = pad - 10 + k * 236
    const top = fanTop + 10
    x.translate(left + pw / 2, top + ph)
    x.rotate(((k * 4 - 6) * Math.PI) / 180)
    x.translate(-pw / 2, -ph)
    x.fillStyle = bg
    roundRect(x, -10, -10, pw + 20, ph + 20, 36)
    x.fill()
    roundRect(x, 0, 0, pw, ph, 28)
    x.clip()
    const printed = img ? duotone(img, pw, ph, input.palette) : null
    if (printed) x.drawImage(printed, 0, 0)
    else {
      x.fillStyle = p.deep
      x.fillRect(0, 0, pw, ph)
      x.fillStyle = fg
      x.font = `560 220px ${SERIF}`
      x.textAlign = 'center'
      x.fillText((input.films[k]?.title ?? '·').slice(0, 1).toLowerCase(), pw / 2, ph / 2 + 70)
      x.textAlign = 'left'
    }
    x.restore()
  })

  // badge: the ring, held still
  const bx = W - pad - 96
  const by = fanTop + 40
  x.fillStyle = p.pop
  x.beginPath()
  x.arc(bx, by, 112, 0, Math.PI * 2)
  x.fill()
  x.fillStyle = p.popOn
  x.font = `800 24px ${SANS}`
  ringText(x, 'MY YEAR IN FILM ✶ MY YEAR IN FILM ✶ ', bx, by, 84)
  x.beginPath()
  const star = (cx: number, cy: number, r: number) => {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 ? r * 0.45 : r
      if (i) x.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a))
      else x.moveTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a))
    }
    x.closePath()
  }
  star(bx, by, 30)
  x.fill()

  // the count
  let y = fanTop + ph + 250
  x.fillStyle = fg
  x.font = `560 260px ${SERIF}`
  x.letterSpacing = '-9px'
  const n = input.logs.toLocaleString('en-GB')
  x.fillText(n, pad - 6, y)
  const nw = x.measureText(n).width
  x.letterSpacing = '0px'
  x.font = `italic 440 130px ${SERIF}`
  x.fillText(input.logs === 1 ? ' log.' : ' logs.', pad - 6 + nw, y)
  y += 40

  // the line
  x.font = `560 72px ${SERIF}`
  x.letterSpacing = '-2px'
  for (const ln of wrap(x, input.line, W - pad * 2, 2)) {
    y += 80
    x.fillText(ln, pad, y)
  }
  x.letterSpacing = '0px'
  y += 70

  // credits: the top films
  if (input.films.length) {
    x.font = `800 26px ${SANS}`
    x.letterSpacing = '6px'
    x.globalAlpha = 0.8
    x.fillText('TOP OF THE YEAR', pad, y)
    x.globalAlpha = 1
    x.letterSpacing = '0px'
    y += 18
    for (const [i, f] of input.films.slice(0, 5).entries()) {
      y += 56
      x.font = `700 38px ${SANS}`
      const val = creditValue({ rating: f.rating, liked: f.liked, year: f.year }, input.rating)
      const vw = val ? x.measureText(val).width : 0
      x.fillText(ellipse(x, `${i + 1}. ${f.title.toLowerCase()}`, W - pad * 2 - vw - 30), pad, y)
      if (val) {
        x.textAlign = 'right'
        x.fillText(val, W - pad, y)
        x.textAlign = 'left'
      }
    }
  }

  // footer
  x.font = `800 30px ${SANS}`
  x.letterSpacing = '5px'
  x.fillText(`${input.hours.toLocaleString('en-GB')} HOURS · ${input.liked} LOVED · 0 REGRETS`.toUpperCase(), pad, H - pad)
  x.letterSpacing = '0px'

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('the card would not print'))), 'image/png'))
}

/** Share the PNG (Web Share with a file where it works), else download it. Returns what happened. */
export async function shareCard(blob: Blob, name: string, text: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], name, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'my year in film', text })
      return 'shared'
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'saved'
}
