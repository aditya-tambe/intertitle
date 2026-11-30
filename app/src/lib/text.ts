/** Text helpers: diacritic-insensitive matching and fuzzy title comparison. */

/** Case- and diacritic-insensitive form: "Cléo" → "cleo", "Yasujirō" → "yasujiro". */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`]/g, "'")
    .toLowerCase()
    .trim()
}

/** fold() plus punctuation stripped and whitespace collapsed (for title comparison). */
export function normTitle(s: string): string {
  return fold(s)
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/^(the|a|an)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** true when every word of the query starts some word of the haystack (folded). */
export function matchesQuery(haystack: string, query: string): boolean {
  const q = fold(query).split(/\s+/).filter(Boolean)
  if (!q.length) return true
  const words = fold(haystack).split(/[^\p{L}\p{N}]+/u)
  const flat = fold(haystack)
  return q.every((w) => flat.includes(w) || words.some((x) => x.startsWith(w)))
}

/** Levenshtein distance (small strings). */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

/** 0–1 similarity of two titles after normTitle (1 = identical). */
export function titleSimilarity(a: string, b: string): number {
  const x = normTitle(a)
  const y = normTitle(b)
  if (!x.length && !y.length) return 1
  return 1 - editDistance(x, y) / Math.max(x.length, y.length)
}

/** true when a string contains non-Latin script (CJK, Cyrillic, Hangul…), for lang tagging. */
// oxlint-disable-next-line no-control-regex -- \u0000 starts the Basic Latin range on purpose
export const hasNonLatin = (s: string) => /[^\u0000-ɏ‘-‟\s\d\p{P}]/u.test(s)

/** "Akira Kurosawa" → "Kurosawa" (diary caption "Dir. Kurosawa"). */
/* Chinese and Korean names come family name first ("Wong Kar-wai", "Zhang Yimou",
   "Bong Joon-ho"): a hyphenated, lower-cased given name ("Kar-wai", "Joon-ho") or a known
   family name as the first of two parts keeps the first part as the surname. */
const FAMILY_FIRST = new Set(['wong', 'zhang', 'wang', 'chen', 'jia', 'lou', 'diao', 'hou', 'tsai', 'bong', 'park', 'kim', 'hong', 'yim', 'yeon', 'ryoo', 'kwak', 'tian', 'feng', 'zhao', 'ning', 'xie', 'tsui', 'bi'])
export const surname = (name: string) => {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 2 || parts.length === 3) {
    const last = parts[parts.length - 1]
    if (/^\p{Lu}\p{Ll}+-\p{Ll}+$/u.test(last) || (parts.length === 2 && FAMILY_FIRST.has(parts[0].toLowerCase()))) return parts[0]
  }
  return parts[parts.length - 1] ?? name
}

/** Names whose macron the served Jost misplaces (spec §5.1): those are set in --font-names. */
export const hasMacron = (s: string) => /[ĀāĒēĪīŌōŪūȲȳ]|̄/u.test(s.normalize('NFC'))

/** "1 film" / "3 films" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Zero-padded accession: 413 → "0413". */
export const pad4 = (n: number) => String(n).padStart(4, '0')

/** TV unit label: S1·E3 (episode), "Season 1" (season), "" (whole show / film). */
export function unitLabel(e: { season?: number | null; episode?: number | null }): string {
  if (e.season != null && e.episode != null) return `S${e.season}·E${e.episode}`
  if (e.season != null) return `Season ${e.season}`
  return ''
}
