/**
 * Ratings are stored losslessly as integers 1–10, one step per half star
 * (spec §11.3). null = unrated. "Like" is a separate boolean on the entry.
 */
import type { RatingMode } from './editions'

export type { RatingMode } from './editions'
export type StarState = 'f' | 'h' | 'e' // full, half, empty

/** Clamp anything to a valid stored rating (1–10 integer) or null. */
export function clampRating(r: number | null | undefined): number | null {
  if (r == null || !Number.isFinite(r)) return null
  const n = Math.round(r)
  return n < 1 ? null : Math.min(10, n)
}

/** 9 → 4.5 (stars). */
export const toStars = (r: number) => r / 2

/** 4.5 stars → 9. Accepts 0.5 steps; anything else is rounded to the nearest half. */
export const fromStars = (stars: number): number | null => clampRating(Math.round(stars * 2))

/** Letterboxd's 0.5–5 scale → 1–10 (×2). Empty / 0 → null. */
export const fromFiveScale = (v: number | string | null | undefined): number | null => {
  const n = typeof v === 'string' ? parseFloat(v) : v
  return n == null || !Number.isFinite(n) || n <= 0 ? null : fromStars(n)
}

/** 1–10 → Letterboxd's 0.5–5 (for export). */
export const toFiveScale = (r: number | null): number | null => (r == null ? null : r / 2)

/** 9 → "4½", 10 → "5", 1 → "½". */
export function ratingText(r: number): string {
  const s = Math.floor(r / 2)
  return r % 2 ? (s ? `${s}½` : '½') : String(s)
}

/** The five star states for a rating: 7 → f f f h e. */
export function starStates(r: number | null): StarState[] {
  return Array.from({ length: 5 }, (_, i) => {
    const v = (r ?? 0) - i * 2
    return v >= 2 ? 'f' : v === 1 ? 'h' : 'e'
  })
}

/**
 * Short display text per rating style:
 * stars → "4½", ten → "9", like → "Liked" / "" . Unrated → "".
 */
export function formatRating(r: number | null, mode: RatingMode, liked = false): string {
  if (mode === 'like') return liked ? 'Liked' : ''
  if (r == null) return ''
  return mode === 'ten' ? String(r) : ratingText(r)
}

/** Accessible label: "4½ out of 5", "9 out of 10", "Liked", "Unrated". */
export function ratingLabel(r: number | null, mode: RatingMode, liked = false): string {
  if (mode === 'like') return liked ? 'Liked' : 'Not liked'
  if (r == null) return liked ? 'Liked, unrated' : 'Unrated'
  return mode === 'ten' ? `${r} out of 10` : `${ratingText(r)} out of 5`
}

/** Average of rated values (1–10 scale, one decimal), or null when none are rated. */
export function averageRating(values: (number | null | undefined)[]): number | null {
  const rated = values.filter((v): v is number => v != null)
  if (!rated.length) return null
  return Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10
}

/**
 * The rating a star-strip pointer position means: x is 0–1 across the strip,
 * left half of a star = half, right half = full. Always 1–10.
 */
export function ratingAtFraction(x: number): number {
  return Math.max(1, Math.min(10, Math.ceil(Math.max(0, Math.min(1, x)) * 10)))
}

/** The 10-point scale position: x 0–1 → 1–10 (nearest tick, never 0). */
export function tenAtFraction(x: number): number {
  return Math.max(1, Math.min(10, Math.round(Math.max(0, Math.min(1, x)) * 10)))
}
