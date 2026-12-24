/**
 * The verdict card's words and layout (pure, no DOM, unit-tested in card.test.ts). verdict.ts draws it.
 * A 1080 × 1920 story-sized print: the wordmark, the poster with the entry's accession stamp biting its corner, the
 * heart when it's loved, the title, a meta line, the stars, a few lines of the review (never when it has spoilers)
 * and the date along the foot.
 */
import { MONTHS, WEEKDAYS, parseLocalDate } from '../../lib/dates'
import type { RatingMode } from '../../lib/rating'
import { pad4, unitLabel } from '../../lib/text'
import { starText } from '../../look/starText'

export const W = 1080
export const H = 1920
export const PAD = 80

/** Measures `text` in px at font size `size` (a canvas in the app, a fake in tests). */
export type Measure = (text: string, size: number) => number

/* ---------------- words ---------------- */

/**
 * A few lines of the review for the card: none when it's empty or marked as spoilers. Whitespace folds; a long one
 * ends at a sentence when one ends past half way, else at a word, with "…".
 */
export function reviewExcerpt(review: string | null | undefined, spoilers: boolean, max = 240): string | null {
  if (spoilers) return null
  const s = (review ?? '').replace(/\s+/g, ' ').trim()
  if (!s) return null
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  if (end >= max * 0.5) return cut.slice(0, end + 1)
  const sp = cut.lastIndexOf(' ')
  return `${(sp > max * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:–—-]+$/, '')}…`
}

/** "no. 0047" */
export const stampText = (accession: number) => `no. ${pad4(Math.max(0, Math.floor(accession || 0)))}`

/** The foot of the card: "watched tuesday 22 december 2026", or "watched some time ago" for an undated entry. */
export function dateLine(watchedOn: string, dated: boolean): string {
  if (!dated) return 'watched some time ago'
  const d = parseLocalDate(watchedOn)
  if (Number.isNaN(d.getTime())) return ''
  return `watched ${WEEKDAYS[d.getDay()].toLowerCase()} ${d.getDate()} ${MONTHS[d.getMonth()].toLowerCase()} ${d.getFullYear()}`
}

/** Under the title: "2011 · S2·E9 · rewatch". */
export function metaLine(e: { season?: number | null; episode?: number | null; rewatch: boolean; mediaKey: string }, year?: number | null): string {
  const unit = e.mediaKey.startsWith('tv:') ? unitLabel(e) || 'series' : ''
  return [year ? String(year) : '', unit, e.rewatch ? 'rewatch' : ''].filter(Boolean).join(' · ')
}

/** The rating as the card prints it beside the stars, per rating style: stars → null (drawn), ten → "8/10", like → null. */
export function ratingFigure(rating: number | null, mode: RatingMode): string | null {
  if (rating == null || mode !== 'ten') return null
  return `${rating}/10`
}

/** The rating in words for the share text: "★★★★½", "8/10", or "" (unrated, or the like style). */
export function ratingShort(rating: number | null, mode: RatingMode): string {
  if (rating == null || mode === 'like') return ''
  return mode === 'ten' ? `${rating}/10` : starText(rating / 2)
}

/** What goes with the picture in the share sheet: "the matrix (1999), ★★★★. https://…" (WhatsApp keeps it as the caption). */
export function verdictShareText(title: string, year: number | null | undefined, rating: number | null, mode: RatingMode, liked: boolean, url: string): string {
  const what = `${title}${year ? ` (${year})` : ''}`
  const r = ratingShort(rating, mode)
  const verdict = [r, liked ? '♥' : ''].filter(Boolean).join(' ')
  return `${what}${verdict ? `, ${verdict}` : ''}. ${url}`
}

/** "love-cinema-the-matrix-0047.png" */
export function verdictFileName(title: string, accession: number): string {
  const slug =
    title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'verdict'
  return `love-cinema-${slug}-${pad4(Math.max(0, Math.floor(accession || 0)))}.png`
}

/** 1–10 → the five star states the card draws: 7 → [1, 1, 1, .5, 0]. Only earned stars print (like a ticket punch). */
export function starFills(rating: number | null): number[] {
  return Array.from({ length: 5 }, (_, i) => {
    const v = (rating ?? 0) - i * 2
    return v >= 2 ? 1 : v === 1 ? 0.5 : 0
  })
}

/* ---------------- fitting ---------------- */

/** Wrap `text` into at most `lines` lines of `maxW` (the last one ellipsed when it doesn't all fit). */
export function wrapLines(text: string, maxW: number, lines: number, size: number, measure: Measure): string[] {
  if (lines <= 0) return []
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (!cur || measure(next, size) <= maxW) cur = next
    else {
      out.push(cur)
      cur = w
    }
  }
  if (cur) out.push(cur)
  // a single word longer than the line: cut it
  const fit = (s: string, tail = '') => {
    let t = s
    while (t.length > 1 && measure(`${t}${tail}`, size) > maxW) t = t.slice(0, -1)
    return `${t}${tail}`
  }
  const trimmed = out.map((l) => (measure(l, size) > maxW ? fit(l, '…') : l))
  if (trimmed.length <= lines) return trimmed
  const keep = trimmed.slice(0, lines)
  keep[lines - 1] = fit(keep[lines - 1].replace(/…$/, ''), '…')
  return keep
}

/**
 * The title's size: the biggest from `max` down to `min` (steps of 4) that sets it in `lines` lines without cutting
 * a word; at `min` it wraps and ellipses.
 */
export function fitTitle(title: string, maxW: number, measure: Measure, { max = 168, min = 76, lines = 2 } = {}): { size: number; lines: string[] } {
  const words = title.split(/\s+/).filter(Boolean)
  for (let size = max; size > min; size -= 4) {
    if (words.some((w) => measure(w, size) > maxW)) continue
    const l = wrapLines(title, maxW, lines + 1, size, measure)
    if (l.length <= lines) return { size, lines: l }
  }
  return { size: min, lines: wrapLines(title, maxW, lines, min, measure) }
}

/* ---------------- layout ---------------- */

export interface VerdictLayoutInput {
  /** Title size and line count (from fitTitle). */
  titleSize: number
  titleLines: number
  hasMeta: boolean
  /** Stars or a "8/10" figure print. */
  hasRating: boolean
  /** Review lines wanted (0 = no review). */
  reviewLines: number
}

export interface VerdictLayout {
  poster: { x: number; y: number; w: number; h: number }
  /** The accession stamp (a round sticker biting the poster's top-right corner). */
  stamp: { cx: number; cy: number; r: number }
  /** The heart: a sticker on the poster's bottom-right corner. */
  heart: { cx: number; cy: number; size: number }
  /** Baselines. */
  titleY: number[]
  metaY: number
  /** Top of the stars row. */
  starsY: number
  starSize: number
  reviewY: number[]
  reviewSize: number
  footY: number
}

const TOP = 196 // under the wordmark
const FOOT = H - PAD // the date's baseline
const POSTER_MAX = 860
const POSTER_MIN = 620
export const REVIEW_SIZE = 50
const REVIEW_LEAD = 64
const STAR = 78

/**
 * Places everything top-down. When it all doesn't fit above the foot, the poster shrinks (to POSTER_MIN), then the
 * review loses lines (to two), then the review goes.
 */
export function layoutVerdict(i: VerdictLayoutInput): VerdictLayout {
  const lead = Math.round(i.titleSize * 0.96)
  const below = (reviewLines: number) =>
    90 + // poster → first title cap
    Math.round(i.titleSize * 0.74) +
    lead * Math.max(0, i.titleLines - 1) +
    (i.hasMeta ? 64 : 0) +
    (i.hasRating ? 44 + STAR : 0) +
    (reviewLines ? 52 + REVIEW_LEAD * reviewLines - (REVIEW_LEAD - REVIEW_SIZE * 0.74) : 0) +
    70 // clear of the foot
  const room = FOOT - 34 - TOP
  let reviewLines = i.reviewLines
  let h = POSTER_MAX
  while (h + below(reviewLines) > room) {
    if (h > POSTER_MIN) h = Math.max(POSTER_MIN, h - 20)
    else if (reviewLines > 2) reviewLines -= 1
    else if (reviewLines > 0) reviewLines = 0
    else break
  }
  const w = Math.round((h * 2) / 3)
  const poster = { x: PAD, y: TOP, w, h }
  let y = TOP + h + 90 + Math.round(i.titleSize * 0.74)
  const titleY = Array.from({ length: i.titleLines }, (_, k) => y + k * lead)
  y = titleY[titleY.length - 1] ?? y
  const metaY = i.hasMeta ? (y += 64) : y
  const starsY = i.hasRating ? (y += 44) : y
  if (i.hasRating) y += STAR
  const reviewY: number[] = []
  if (reviewLines) {
    y += 52 + Math.round(REVIEW_SIZE * 0.74)
    for (let k = 0; k < reviewLines; k++) reviewY.push(y + k * REVIEW_LEAD)
  }
  const r = 132
  return {
    poster,
    stamp: { cx: Math.min(W - PAD - r, PAD + w + 56), cy: TOP + 150, r },
    heart: { cx: PAD + w - 6, cy: TOP + h - 30, size: 170 },
    titleY,
    metaY,
    starsY,
    starSize: STAR,
    reviewY,
    reviewSize: REVIEW_SIZE,
    footY: FOOT,
  }
}
