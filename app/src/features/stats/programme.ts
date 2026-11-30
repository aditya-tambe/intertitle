/**
 * The shareable 9:16 "Programme" card (spec §12.8): a 1080×1920 PNG drawn on
 * a canvas in the live edition's colours and type. Sprocket rule, the arch,
 * Plate VIII, the year (numeral-xl), the count with the marker, a stat line,
 * the top 5 films as covers and as credits with fleurons, and the wordmark at
 * the foot. Posters are fetched in CORS mode (see loadPoster); a poster that fails
 * (or posters hidden in Settings, or a tainted canvas) falls back to a drawn
 * placeholder cover. Browser only.
 */
import type { Media } from '../../db/db'
import { coverInitial, rowSpecs, type CoverSpec } from '../../lib/covers'
import type { RatingMode, Theme } from '../../lib/editions'
import { ratingText } from '../../lib/rating'
import { posterUrl } from '../../lib/tmdb'
import { plateSVGString } from '../../ui/plates'
import type { TopFilm, Totals } from './compute'

export const W = 1080
export const H = 1920

export interface ProgrammeInput {
  year: number
  totals: Totals
  films: TopFilm[]
  theme: Theme
  rating: RatingMode
  posters: boolean
}

export const programmeFileName = (year: number) => `intertitle-${year}-programme.png`

/** The count line's marked words: "86 films" (or "104 watches" when TV is in the mix). */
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

/* ---------- Reading the live theme -------------------------------------- */

interface Face {
  family: string
  weight: string
  style: string
}

interface Palette {
  bg: string
  ink: string
  ink2: string
  muted: string
  rule: string
  ruleStrong: string
  arch: string
  marker: string
  onMarker: string
  engraving: string
  band: string
  onBand: string
  cloth: string[]
  foil: string[]
}

interface Faces {
  numeral: Face
  quote: Face
  label: Face
  caption: Face
  title: Face
  names: Face
  wordmark: Face
}

function readTheme(): { pal: Palette; faces: Faces } {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none'
  document.body.appendChild(host)
  try {
    const color = (v: string) => {
      const el = document.createElement('span')
      el.style.color = `var(${v})`
      host.appendChild(el)
      return getComputedStyle(el).color
    }
    const face = (cls: string, css = ''): Face => {
      const el = document.createElement('span')
      el.className = cls
      if (css) el.style.cssText = css
      el.textContent = 'Ag'
      host.appendChild(el)
      const cs = getComputedStyle(el)
      return { family: cs.fontFamily, weight: cs.fontWeight, style: cs.fontStyle }
    }
    const pal: Palette = {
      bg: color('--color-bg'),
      ink: color('--color-ink'),
      ink2: color('--color-ink-2'),
      muted: color('--color-muted'),
      rule: color('--color-rule'),
      ruleStrong: color('--color-rule-strong'),
      arch: color('--arch-stroke'),
      marker: color('--color-marker'),
      onMarker: color('--color-on-marker'),
      engraving: color('--color-engraving'),
      band: color('--color-label-band'),
      onBand: color('--color-on-band'),
      cloth: [1, 2, 3, 4, 5, 6].map((i) => color(`--color-cloth-${i}`)),
      foil: [1, 2, 3, 4, 5, 6].map((i) => color(`--color-foil-${i}`)),
    }
    const faces: Faces = {
      numeral: face('type-numeral-xl'),
      quote: face('type-quote'),
      label: face('type-label'),
      caption: face('type-caption'),
      title: face('type-title'),
      names: face('', 'font-family:var(--font-names);font-weight:600'),
      wordmark: face('type-wordmark'),
    }
    return { pal, faces }
  } finally {
    host.remove()
  }
}

const font = (f: Face, size: number) => `${f.style === 'italic' ? 'italic ' : ''}${f.weight} ${size}px ${f.family}`

async function loadFaces(faces: Faces): Promise<void> {
  if (!('fonts' in document)) return
  const all = Object.values(faces).map((f) => document.fonts.load(font(f, 64), 'Ag0123456789½★').catch(() => []))
  await Promise.race([Promise.all(all), new Promise((r) => setTimeout(r, 3000))])
}

/* ---------- Images ------------------------------------------------------- */

function loadImage(src: string, cors: boolean, timeout = 6000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    if (cors) img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    const t = setTimeout(() => resolve(null), timeout)
    img.onload = () => {
      clearTimeout(t)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(t)
      resolve(null)
    }
    img.src = src
  })
}

/**
 * Load a TMDB poster for the canvas without tainting it. The same URL has
 * usually been shown already as a plain <img>, and Chrome would reuse that
 * cached no-CORS response for a crossOrigin image (no ACAO header → blocked,
 * logged as a CORS error). So the poster is fetched under a distinct URL in
 * CORS mode, bypassing the HTTP cache, and drawn from a same-origin blob: URL.
 */
async function loadPoster(src: string, timeout = 6000): Promise<HTMLImageElement | null> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeout)
  try {
    const url = `${src}${src.includes('?') ? '&' : '?'}cors=1`
    const res = await fetch(url, { mode: 'cors', cache: 'no-store', credentials: 'omit', signal: ctrl.signal })
    if (!res.ok) return null
    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    const img = await loadImage(objectUrl, false, timeout)
    if (img) {
      try {
        await img.decode()
      } catch {
        /* drawn as loaded */
      }
    }
    URL.revokeObjectURL(objectUrl)
    return img
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}

async function plateImage(pal: Palette): Promise<HTMLImageElement | null> {
  const svg = plateSVGString(7, pal.engraving, pal.bg, 380)
  return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, false)
}

/* ---------- Lining figures ---------------------------------------------- */
/*
 * Canvas has no font-variant-numeric, and Cormorant Garamond's default digits
 * are old-style. Serif lines with digits are therefore drawn as a small SVG
 * image whose @font-face embeds a Google Fonts subset of exactly that text
 * (data: URL, so the canvas stays untainted) with lining-nums switched on.
 * Widths are measured in the DOM, where :root already sets lining figures.
 * Offline (no subset), the line falls back to plain canvas text.
 */

const fontCache = new Map<string, Promise<string | null>>()

const firstFamily = (stack: string) => stack.split(',')[0].trim().replace(/^["']|["']$/g, '')

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result))
    fr.onerror = () => reject(fr.error)
    fr.readAsDataURL(b)
  })
}

const GLYPHS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ ,.'

/** A woff2 subset of `face` (digits + Latin letters), as a data: URL; null when it can't be fetched. */
function subsetFont(face: Face): Promise<string | null> {
  const family = firstFamily(face.family)
  const weight = Math.round(Number(face.weight) || 400)
  const italic = face.style === 'italic' ? 1 : 0
  const key = `${family}|${weight}|${italic}`
  let p = fontCache.get(key)
  if (!p) {
    p = (async () => {
      try {
        // A fixed glyph set (never the user's own text) keeps requests generic and cacheable.
        const glyphs = GLYPHS
        const css = await fetch(
          `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:ital,wght@${italic},${weight}&text=${encodeURIComponent(glyphs)}`,
        ).then((r) => (r.ok ? r.text() : ''))
        const url = /url\((https:[^)]+)\)/.exec(css)?.[1]
        if (!url) return null
        const blob = await fetch(url).then((r) => (r.ok ? r.blob() : null))
        return blob ? await blobToDataUrl(blob) : null
      } catch {
        return null
      }
    })()
    fontCache.set(key, p)
  }
  return p
}

/** Rendered width of `text` in the page (lining figures, real kerning). */
function domWidth(text: string, face: Face, size: number): number {
  const el = document.createElement('span')
  el.textContent = text
  el.style.cssText = `position:fixed;left:-9999px;top:0;visibility:hidden;white-space:pre;font-family:${face.family};font-weight:${face.weight};font-style:${face.style};font-size:${size}px;line-height:1;letter-spacing:0;font-variant-numeric:lining-nums tabular-nums`
  document.body.appendChild(el)
  const w = el.getBoundingClientRect().width
  el.remove()
  return w
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Draw `text` with its left edge at x on baseline y, in lining figures. */
async function liningText(ctx: Ctx, text: string, x: number, y: number, face: Face, size: number, color: string, width: number): Promise<void> {
  const data = /\d/.test(text) ? await subsetFont(face) : null
  if (data) {
    const pad = Math.ceil(size * 0.3)
    const w = Math.ceil(width + pad * 2)
    const h = Math.ceil(size * 1.5)
    const base = Math.round(size * 1.1)
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<style>@font-face{font-family:"ITLining";src:url(${data}) format("woff2");font-weight:${face.weight};font-style:${face.style}}</style>` +
      `<text x="${pad}" y="${base}" fill="${xmlEscape(color)}" font-family="ITLining" font-size="${size}" font-weight="${face.weight}" font-style="${face.style}" style="font-variant-numeric:lining-nums tabular-nums;font-kerning:normal">${xmlEscape(text)}</text></svg>`
    const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, false)
    if (img) {
      try {
        await img.decode()
      } catch {
        /* drawn as loaded */
      }
      ctx.drawImage(img, x - pad, y - base, w, h)
      return
    }
  }
  ctx.save()
  ctx.textAlign = 'left'
  ctx.font = font(face, size)
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
  ctx.restore()
}

/* ---------- Drawing helpers --------------------------------------------- */

type Ctx = CanvasRenderingContext2D & { fontVariantCaps?: string }

/** Draw text with manual tracking (px). align: left edge, centre or right edge at x. Returns the width. */
function tracked(ctx: Ctx, text: string, x: number, y: number, track: number, align: 'left' | 'center' | 'right' = 'left'): number {
  const chars = [...text]
  const widths = chars.map((c) => ctx.measureText(c).width)
  const total = widths.reduce((a, b) => a + b, 0) + track * Math.max(0, chars.length - 1)
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  const prev = ctx.textAlign
  ctx.textAlign = 'left'
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y)
    cx += widths[i] + track
  })
  ctx.textAlign = prev
  return total
}

function trackedWidth(ctx: Ctx, text: string, track: number): number {
  const chars = [...text]
  return chars.reduce((a, c) => a + ctx.measureText(c).width, 0) + track * Math.max(0, chars.length - 1)
}

/** Shorten text with an ellipsis until it fits `max` px. */
function fit(ctx: Ctx, text: string, max: number, track = 0): string {
  const w = (s: string) => (track ? trackedWidth(ctx, s, track) : ctx.measureText(s).width)
  if (w(text) <= max) return text
  let s = text
  while (s.length > 1 && w(`${s}…`) > max) s = s.slice(0, -1)
  return `${s.trimEnd()}…`
}

/** Greedy word wrap into at most `lines` lines. */
function wrap(ctx: Ctx, text: string, max: number, lines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (ctx.measureText(next).width <= max || !cur) cur = next
    else {
      out.push(cur)
      cur = w
    }
  }
  if (cur) out.push(cur)
  if (out.length > lines) {
    const head = out.slice(0, lines)
    head[lines - 1] = fit(ctx, out.slice(lines - 1).join(' '), max)
    return head
  }
  return out.map((l) => fit(ctx, l, max))
}

/** The fleuron (spec §4.3): a 4-point star of two crossed lozenges. */
function fleuron(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - s)
  ctx.lineTo(x + s * 0.28, y)
  ctx.lineTo(x, y + s)
  ctx.lineTo(x - s * 0.28, y)
  ctx.closePath()
  ctx.moveTo(x - s, y)
  ctx.lineTo(x, y - s * 0.28)
  ctx.lineTo(x + s, y)
  ctx.lineTo(x, y + s * 0.28)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/** Sprocket rule: holes every `pitch`, `hole` wide, `h` tall, in rule-strong. */
function sprocket(ctx: Ctx, x0: number, x1: number, y: number, pal: Palette, hole = 15, pitch = 30, h = 10) {
  ctx.save()
  ctx.fillStyle = pal.ruleStrong
  const n = Math.floor((x1 - x0 + (pitch - hole)) / pitch)
  const start = x0 + (x1 - x0 - (n * pitch - (pitch - hole))) / 2
  for (let i = 0; i < n; i++) ctx.fillRect(Math.round(start + i * pitch), y, hole, h)
  ctx.restore()
}

/** Dotted leader: 2px-ish dots every `step` px on the baseline's x-height. */
function leader(ctx: Ctx, x0: number, x1: number, y: number, color: string, step = 10, r = 2) {
  if (x1 - x0 < step * 2) return
  ctx.save()
  ctx.fillStyle = color
  for (let x = x0 + step / 2; x < x1; x += step) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/* ---------- Placeholder covers ------------------------------------------ */

function drawPlaceholder(ctx: Ctx, m: Media | undefined, title: string, spec: CoverSpec, x: number, y: number, w: number, h: number, pal: Palette, faces: Faces) {
  const cloth = pal.cloth[spec.cloth - 1] ?? pal.cloth[0]
  const foil = pal.foil[spec.cloth - 1] ?? pal.ink
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = cloth
  ctx.fillRect(x, y, w, h)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const year = m?.year ? String(m.year) : ''
  if (spec.arch === 'still') {
    const hz = y + (h * spec.hz) / 100
    ctx.fillStyle = pal.cloth[spec.ground - 1] ?? cloth
    ctx.fillRect(x, hz, w, y + h - hz)
    if (spec.sun) {
      ctx.fillStyle = pal.foil[spec.ground - 1] ?? foil
      ctx.globalAlpha = 0.7
      ctx.beginPath()
      ctx.arc(x + (w * spec.sx) / 100, hz, w * 0.12, Math.PI, 0)
      ctx.fill()
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = pal.foil[spec.ground - 1] ?? foil
    ctx.font = font(faces.title, 17)
    const lines = wrap(ctx, title, w - 20, 2)
    lines.forEach((l, i) => ctx.fillText(l, x + w / 2, hz + 30 + i * 20))
    if (year) {
      ctx.font = font(faces.caption, 12)
      ctx.fillText(year, x + w / 2, y + h - 12)
    }
  } else if (spec.arch === 'label') {
    const by = y + h * 0.22
    const bh = h * 0.4
    ctx.fillStyle = pal.band
    ctx.fillRect(x + 10, by, w - 20, bh)
    ctx.fillStyle = pal.onBand
    ctx.font = font(faces.title, 16)
    const lines = wrap(ctx, title, w - 32, 3)
    lines.forEach((l, i) => ctx.fillText(l, x + w / 2, by + 26 + i * 19))
    ctx.strokeStyle = pal.onBand
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x + 18, by + bh - 22)
    ctx.lineTo(x + w - 18, by + bh - 22)
    ctx.stroke()
    ctx.font = font(faces.label, 11)
    tracked(ctx, `${year}${year ? ' · ' : ''}${spec.fmt}`, x + w / 2, by + bh - 8, 1.6, 'center')
  } else if (spec.arch === 'leader') {
    ctx.strokeStyle = foil
    ctx.lineWidth = 1.5
    const cx = x + w / 2
    const cy = y + h * 0.42
    for (const r of [w * 0.36, w * 0.28]) {
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(cx - w * 0.4, cy)
    ctx.lineTo(cx + w * 0.4, cy)
    ctx.moveTo(cx, cy - w * 0.4)
    ctx.lineTo(cx, cy + w * 0.4)
    ctx.stroke()
    ctx.fillStyle = foil
    ctx.font = font(faces.label, 56)
    ctx.textBaseline = 'middle'
    ctx.fillText(String(spec.digit), cx, cy + 2)
    ctx.textBaseline = 'alphabetic'
    ctx.font = font(faces.title, 15)
    wrap(ctx, title, w - 20, 2).forEach((l, i) => ctx.fillText(l, cx, y + h - 34 + i * 18))
  } else {
    // Binding: foil frame (double when seeded), ornament, title, year.
    ctx.strokeStyle = foil
    ctx.lineWidth = 1.5
    ctx.strokeRect(x + 8.5, y + 8.5, w - 17, h - 17)
    if (spec.dbl) ctx.strokeRect(x + 13.5, y + 13.5, w - 27, h - 27)
    fleuron(ctx, x + w / 2, y + 40, 9, foil)
    ctx.fillStyle = foil
    ctx.font = font(faces.title, 18)
    const lines = wrap(ctx, title, w - 34, 3)
    const top = y + h * 0.48 - ((lines.length - 1) * 21) / 2
    lines.forEach((l, i) => ctx.fillText(l, x + w / 2, top + i * 21))
    if (year) {
      ctx.font = font(faces.caption, 12)
      ctx.fillText(year, x + w / 2, y + h - 22)
    }
    if (!lines.length) {
      ctx.font = font(faces.numeral, 48)
      ctx.fillText(coverInitial(title), x + w / 2, y + h / 2)
    }
  }
  ctx.restore()
}

/* ---------- The card ----------------------------------------------------- */

async function draw(input: ProgrammeInput, usePosters: boolean): Promise<HTMLCanvasElement> {
  const { pal, faces } = readTheme()
  await loadFaces(faces)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d') as Ctx | null
  if (!ctx) throw new Error('Canvas 2D is unavailable')
  ctx.textBaseline = 'alphabetic'

  // Paper.
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)

  // Sprocket rule at the head.
  sprocket(ctx, 90, 990, 66, pal)

  // The arch: a 1px-at-phone (2.5px here) portal, semicircle head, straight legs, on a baseline.
  const X0 = 90
  const X1 = 990
  const R = (X1 - X0) / 2
  const CX = W / 2
  const TOP = 150
  const SPRING = TOP + R
  const BASE = 1740
  ctx.save()
  ctx.strokeStyle = pal.arch
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.moveTo(X0, BASE)
  ctx.lineTo(X0, SPRING)
  ctx.arc(CX, SPRING, R, Math.PI, 0)
  ctx.lineTo(X1, BASE)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(X0 - 36, BASE)
  ctx.lineTo(X1 + 36, BASE)
  ctx.stroke()
  ctx.restore()

  // Plate VIII + caption.
  const plate = await plateImage(pal)
  if (plate) {
    const pw = 380
    const ph = (pw * 200) / 240
    ctx.drawImage(plate, CX - pw / 2, 222, pw, ph)
  }
  ctx.fillStyle = pal.ink2
  ctx.font = font(faces.label, 26)
  tracked(ctx, 'PL. VIII · THE SEAT', CX, 590, 26 * 0.16, 'center')

  // The year (lining figures, spec §5.2).
  const yearText = String(input.year)
  const yw = domWidth(yearText, faces.numeral, 300)
  await liningText(ctx, yearText, CX - yw / 2, 890, faces.numeral, 300, pal.ink, yw)

  // The count, carrying the marker: "[86 films], one year."
  const phrase = countPhrase(input.totals)
  const rest = ', one year.'
  const em = 66
  const pw = domWidth(phrase, faces.quote, em)
  const rw = domWidth(rest, faces.quote, em)
  const lx = CX - (pw + rw) / 2
  const ly = 1000
  ctx.fillStyle = pal.marker
  ctx.fillRect(lx - 0.12 * em, ly - 0.7 * em + 0.08 * em, pw + 0.32 * em, 0.9 * em)
  await liningText(ctx, phrase, lx, ly, faces.quote, em, pal.onMarker, pw)
  ctx.textAlign = 'left'
  ctx.font = font(faces.quote, em)
  ctx.fillStyle = pal.ink
  ctx.fillText(rest, lx + pw, ly)

  // The stat line (Jost label: lining by default). Drops facts until it fits.
  const t = input.totals
  const bits = [`${t.hours} ${t.hours === 1 ? 'hour' : 'hours'}`]
  if (t.directors) bits.push(`${t.directors} ${t.directors === 1 ? 'director' : 'directors'}`)
  if (t.episodes) bits.push(`${t.episodes} ${t.episodes === 1 ? 'episode' : 'episodes'}`)
  else if (t.countries) bits.push(`${t.countries} ${t.countries === 1 ? 'country' : 'countries'}`)
  if (t.rewatches) bits.push(`${t.rewatches} ${t.rewatches === 1 ? 'rewatch' : 'rewatches'}`)
  ctx.fillStyle = pal.ink2
  ctx.font = font(faces.label, 24)
  while (bits.length > 1 && trackedWidth(ctx, bits.join(' · ').toUpperCase(), 3.8) > 820) bits.pop()
  tracked(ctx, fit(ctx, bits.join(' · ').toUpperCase(), 820, 3.8), CX, 1068, 3.8, 'center')

  // Sprocket rule inside the card.
  sprocket(ctx, 130, 950, 1104, pal)

  // Covers: the top films, face out.
  const films = input.films.slice(0, 5)
  const specs = rowSpecs(
    films.map((f) => f.media ?? { key: f.mediaKey, title: f.mediaKey }),
    input.theme,
  )
  const CW = 144
  const CH = 216
  const GAP = 30
  const rowW = films.length * CW + Math.max(0, films.length - 1) * GAP
  const cy = 1150
  const posters = await Promise.all(
    films.map((f) => {
      const url = usePosters && input.posters ? posterUrl(f.media?.posterPath, 'w342') : null
      return url ? loadPoster(url) : Promise.resolve(null)
    }),
  )
  films.forEach((f, i) => {
    const x = CX - rowW / 2 + i * (CW + GAP)
    const img = posters[i]
    const title = f.media?.title ?? 'Untitled'
    if (img) {
      // object-fit: cover into 2:3.
      const ir = img.naturalWidth / img.naturalHeight
      const tr = CW / CH
      let sx = 0
      let sy = 0
      let sw = img.naturalWidth
      let sh = img.naturalHeight
      if (ir > tr) {
        sw = sh * tr
        sx = (img.naturalWidth - sw) / 2
      } else {
        sh = sw / tr
        sy = (img.naturalHeight - sh) / 2
      }
      ctx.drawImage(img, sx, sy, sw, sh, x, cy, CW, CH)
    } else drawPlaceholder(ctx, f.media, title, specs[i], x, cy, CW, CH, pal, faces)
    ctx.save()
    ctx.strokeStyle = pal.rule
    ctx.lineWidth = 1
    ctx.strokeRect(x + 0.5, cy + 0.5, CW - 1, CH - 1)
    ctx.restore()
  })

  // Credits: fleuron, name (small caps from the lowercase), dotted leader, value.
  const CL = 160
  const CR = 920
  let y = films.length ? 1450 : 1250
  if (!films.length) {
    ctx.fillStyle = pal.muted
    ctx.font = font(faces.caption, 30)
    ctx.textAlign = 'center'
    ctx.fillText('The programme is still being printed.', CX, y)
  }
  for (const f of films) {
    const value = creditValue({ rating: f.rating, liked: f.liked, year: f.media?.year }, input.rating)
    fleuron(ctx, CL, y - 12, 9, pal.ink2)
    ctx.font = font(faces.label, 24)
    const vw = value ? trackedWidth(ctx, value.toUpperCase(), 3.8) : 0
    ctx.fillStyle = pal.ink2
    if (value) tracked(ctx, value.toUpperCase(), CR, y, 3.8, 'right')
    ctx.font = font(faces.names, 40)
    let name = (f.media?.title ?? 'Untitled').normalize('NFC')
    const caps = typeof (ctx as { fontVariantCaps?: unknown }).fontVariantCaps === 'string'
    if (caps) {
      ctx.fontVariantCaps = 'all-small-caps'
      name = name.toLocaleLowerCase()
    } else {
      ctx.font = font(faces.names, 32)
      name = name.toLocaleUpperCase()
    }
    ctx.fillStyle = pal.ink
    const maxName = CR - vw - 60 - (CL + 26)
    const shown = fit(ctx, name, maxName, 1.6)
    const nw = tracked(ctx, shown, CL + 26, y, 1.6, 'left')
    if (caps) ctx.fontVariantCaps = 'normal'
    leader(ctx, CL + 26 + nw + 14, CR - vw - 14, y - 9, pal.ruleStrong)
    y += 58
  }

  // Foot: the wordmark lock-up.
  ctx.fillStyle = pal.ink
  ctx.font = font(faces.wordmark, 34)
  tracked(ctx, 'INTERTITLE', CX, 1812, 34 * 0.42, 'center')
  ctx.fillRect(CX - 50, 1834, 100, 2)
  ctx.fillStyle = pal.ink2
  ctx.font = font(faces.label, 22)
  tracked(ctx, `A FILM JOURNAL · ${input.year} PROGRAMME`, CX, 1876, 22 * 0.16, 'center')

  return canvas
}

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the PNG'))), 'image/png')
    } catch (err) {
      reject(err)
    }
  })
}

/** Render the Programme PNG. A tainted canvas (a poster without CORS) is redrawn with placeholders. */
export async function renderProgramme(input: ProgrammeInput): Promise<Blob> {
  const canvas = await draw(input, true)
  try {
    return await toPng(canvas)
  } catch (err) {
    if ((err as DOMException)?.name !== 'SecurityError') throw err
    return toPng(await draw(input, false))
  }
}
