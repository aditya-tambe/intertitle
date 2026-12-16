/** Giant type pieces (audit A36): how a heading line splits into the spans that rise in one by one. */

/** Scripts whose letters join or stack (Devanagari, Tamil, Thai, Arabic…): splitting them into per-letter boxes breaks the shaping. */
const JOINED = /[^\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{N}\p{P}\p{S}\p{Z}\p{M}\p{Cc}]/u
const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

/**
 * The pieces a giant line animates: user-perceived characters (grapheme clusters, so "é", flags and emoji with
 * modifiers stay whole), or whole words (spaces kept as their own pieces) for scripts that join or stack.
 */
export function glyphs(line: string): string[] {
  if (JOINED.test(line)) return line.split(/(\s+)/).filter(Boolean)
  if (segmenter) return [...segmenter.segment(line)].map((s) => s.segment)
  return [...line]
}
