/** Star words and helpers (core.js starsSVG / starText / starWords / RATING_QUIPS, log.js digit keys). */

export const STAR_PATH = 'M12 2.6l2.75 6.2 6.75.6-5.1 4.45 1.52 6.6L12 16.98 6.08 20.45l1.52-6.6L2.5 9.4l6.75-.6z'

/** "★★★½" */
export function starText(r: number): string {
  if (!r) return ''
  return '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '')
}

/** "three and a half stars" */
export function starWords(r: number): string {
  if (!r) return 'not rated'
  const w = ['zero', 'one', 'two', 'three', 'four', 'five'][Math.floor(r)]
  return r < 1 ? 'half a star' : r % 1 ? `${w} and a half stars` : `${w} star${r >= 2 ? 's' : ''}`
}

/** The rating moment's lines (mockup log.js). Calm keeps them: they're a milestone, not chrome. */
export const RATING_QUIPS: Record<string, string> = {
  0: 'no rating. mysterious.',
  0.5: 'half a star. a crime against cinema.',
  1: 'one star. you stayed till the end, at least.',
  1.5: 'the popcorn was good though.',
  2: 'fine. it was fine.',
  2.5: 'a solid, load-bearing shrug.',
  3: 'would watch on a long-haul flight.',
  3.5: 'good! genuinely good.',
  4: "you're telling people about this one.",
  4.5: "you'll still be talking about it in march.",
  5: 'cinema. pure cinema. no notes.',
}

/** Keys 1–5: pressing the digit you already have gives the half below it (4 then 4 again = 3.5). 0 clears. */
export function ratingFromDigit(current: number, digit: number): number {
  if (digit === 0) return 0
  return current === digit ? digit - 0.5 : digit
}

/** Clamp to 0..5 in halves. */
export const snapRating = (v: number) => Math.max(0, Math.min(5, Math.round(v * 2) / 2))
