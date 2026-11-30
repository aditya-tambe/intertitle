/**
 * Placeholder cover + spine generator (spec §9). Port of core.js
 * hash / rng / coverSpec / rowSpecs / shelfRowsHTML. Pure: no DOM.
 * A seeded hash of the media key picks archetype (weighted by the edition's
 * cover mix), cloth, ornament and variant, so a film always looks the same.
 */
import { EDITIONS, type Theme } from './editions'

/** What any cover/spine needs. Media and MediaSummary both satisfy it. */
export interface CoverMedia {
  key?: string
  tmdbId?: number
  type?: 'movie' | 'tv'
  title: string
  originalTitle?: string
  year?: number
  posterPath?: string | null
  directors?: string[]
  runtime?: number | null
  shortTitle?: string
}

export type Archetype = 'binding' | 'still' | 'label' | 'leader'
export type SpineKind = 'dvd' | 'vhs' | 'bluray'

export interface CoverSpec {
  arch: Archetype
  /** cloth-1…6 used for the body (Still: the sky). */
  cloth: number
  /** Still: the ground cloth. */
  ground: number
  /** Binding ornament 0–4 (fleuron, arch window, reel, sunburst, lozenges). */
  orn: number
  /** Binding: second inner frame rule. */
  dbl: boolean
  /** Binding: lower 30% label band variant. */
  band: boolean
  /** Label: corner scuff. */
  wear: boolean
  fmt: 'VHS' | 'BETA' | 'LD'
  /** Leader digit 3–8. */
  digit: number
  /** Still horizon height, % from top (55–70). */
  hz: number
  /** Still silhouette 0–5. */
  sil: number
  sun: boolean
  /** Still sun x position, %. */
  sx: number
  /** 4-digit catalogue number for unlogged films. */
  cat: number
  spineKind: SpineKind
  /** Unlabelled spine width 14–22. */
  sliver: number
  salt: number
}

/** FNV-1a 32-bit. */
export function hash(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** mulberry32: a seeded 0–1 generator. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ARCH: Archetype[] = ['binding', 'still', 'label', 'leader']

function pickW(r: () => number, w: number[]): number {
  const t = w.reduce((a, b) => a + b, 0)
  let x = r() * t
  for (let i = 0; i < w.length; i++) if ((x -= w[i]) < 0) return i
  return 0
}

export const coverSeed = (m: CoverMedia) => `${m.key ?? m.tmdbId ?? m.title}|${m.title}`

/** The seeded spec for one cover in an edition. `salt` re-rolls (neighbour rule). */
export function coverSpec(media: CoverMedia, theme: Theme, salt = 0): CoverSpec {
  const E = EDITIONS[theme].covers
  const r = rng(hash(coverSeed(media)) + salt * 7919)
  const arch = ARCH[pickW(r, E.mix)]
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)]
  let cloth = 1 + Math.floor(r() * 6)
  if ((arch === 'leader' || arch === 'label') && E.dark.length) cloth = pick(E.dark)
  const sky = pick(E.sky)
  let ground = pick(E.ground)
  if (ground === sky) ground = E.ground[0]
  return {
    arch,
    cloth: arch === 'still' ? sky : cloth,
    ground,
    orn: Math.floor(r() * 5),
    dbl: r() < 1 / 3,
    band: r() < 1 / 4,
    wear: r() < 1 / 3,
    fmt: pick(['VHS', 'BETA', 'LD'] as const),
    digit: 3 + Math.floor(r() * 6),
    hz: 55 + Math.floor(r() * 16),
    sil: Math.floor(r() * 6),
    sun: r() < 0.55,
    sx: 20 + Math.floor(r() * 50),
    cat: 1000 + Math.floor(r() * 9000),
    spineKind: pick(['dvd', 'vhs', 'bluray'] as const),
    sliver: 14 + Math.floor(r() * 9),
    salt,
  }
}

/** Specs for a row/grid, re-rolling so no two neighbours share archetype AND cloth. */
export function rowSpecs(list: CoverMedia[], theme: Theme): CoverSpec[] {
  let prev: CoverSpec | null = null
  return list.map((m) => {
    let s = coverSpec(m, theme)
    let k = 0
    while (prev && s.arch === prev.arch && s.cloth === prev.cloth && k < 8) s = coverSpec(m, theme, ++k)
    prev = s
    return s
  })
}

/** Titled spine width by kind (DVD / VHS / Blu-ray). */
export const SPINE_WIDTH: Record<SpineKind, number> = { dvd: 34, vhs: 40, bluray: 44 }
export const spineWidth = (s: CoverSpec, titled: boolean) => (titled ? SPINE_WIDTH[s.spineKind] : s.sliver)

/** Initial for tiny covers (articles dropped). */
export function coverInitial(title: string): string {
  const t = title.replace(/^(the|a|an|le|la|les|el|il|der|die|das)\s+/i, '').trim()
  return (t[0] ?? '?').toUpperCase()
}

/**
 * Titles on faces and spines never break awkwardly: compound words take a
 * non-breaking hyphen, and a number phrase ("5 to 7", "2 or 3 Things") is
 * held together with no-break spaces.
 */
export const nbHyphen = (s: string) =>
  s
    .replace(/-/g, '‑')
    .replace(/(\d+)\s+(to|or|and|of|x|&|–|—)\s+(?=\d)/gi, '$1\u00a0$2\u00a0')
    .replace(/(\d+)\s+(?=\d)/g, '$1\u00a0')

/** Binding ornaments, 20×20 viewBox (stroke only). */
export const ORNAMENTS: string[] = [
  '<path d="M10 1.5L12.2 10 10 18.5 7.8 10Z M1.5 10L10 7.8 18.5 10 10 12.2Z"/>',
  '<path d="M4.5 18.5V9.5a5.5 5.5 0 0 1 11 0v9Z M10 4v14.5 M4.5 12h11"/>',
  '<circle cx="10" cy="10" r="8.5"/><circle cx="10" cy="10" r="1.4"/><circle cx="10" cy="4.6" r="2"/><circle cx="15.1" cy="8.3" r="2"/><circle cx="13.2" cy="14.4" r="2"/><circle cx="6.8" cy="14.4" r="2"/><circle cx="4.9" cy="8.3" r="2"/>',
  '<circle cx="10" cy="10" r="2.6"/>' +
    Array.from({ length: 9 }, (_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 9
      return `<path d="M${(10 + 4 * Math.cos(a)).toFixed(2)} ${(10 + 4 * Math.sin(a)).toFixed(2)}L${(10 + 9.5 * Math.cos(a)).toFixed(2)} ${(10 + 9.5 * Math.sin(a)).toFixed(2)}"/>`
    }).join(''),
  '<path d="M5.5 3L9 10 5.5 17 2 10Z M14.5 3L18 10 14.5 17 11 10Z M9 10H11"/>',
]

/** Still silhouettes, 100×40 viewBox (filled). */
export const SILHOUETTES: string[] = [
  '<path d="M0 40V28C18 19 33 22 48 26S80 13 100 21V40Z"/>',
  '<path d="M0 40V33H64V30H67V33H100V40Z"/><path d="M8 33v7h1.6v-7zM22 33v7h1.6v-7zM36 33v7h1.6v-7zM50 33v7h1.6v-7z" opacity=".85"/>',
  '<path d="M0 40V36H100V40Z"/><path d="M67 36V22h2.2v14Z"/><circle cx="68" cy="17" r="8.5"/><circle cx="62" cy="21" r="5"/>',
  '<path d="M0 40V37H100V40Z"/><path d="M29.3 37V9h1.4v28Z"/><path d="M25.5 9h9v2.2h-9Z"/>',
  '<path d="M0 40V26H14V20H24V28H38V16H43V11H47V16H52V30H70V22H84V27H100V40Z"/>',
  '<path d="M0 40V37H100V40Z"/><path d="M38 37v-5.5l5-4h15l6 4h5v5.5Z"/><circle cx="45" cy="37" r="2.6"/><circle cx="62" cy="37" r="2.6"/>',
]

/* ---------- Spine title fitting (spec §9.6: never an ellipsis) -------------- */

export interface SpineTitleFit {
  lines: string[]
  /** px */
  size: number
  /** em */
  tracking: number
}

/** Rough advance of tracked caps per px of font size, kept generous (Jost caps run ~0.72em). */
const capAdvance = (tracking: number) => 0.74 + tracking

/**
 * Fit a vertical spine title: one line from 11px (12 on tape) down to 9px at
 * +0.16em then +0.10em; else two balanced lines if both fit the width; else
 * the short title by the same rules; else null (no title).
 */
export function fitSpineTitle(title: string, opts: { height: number; width: number; tape?: boolean; shortTitle?: string }): SpineTitleFit | null {
  // The .stt box: below the 18% band (+10) or, on tape, 12 from the top; 26 above the foot (the monogram).
  const avail = opts.tape ? opts.height - 38 : opts.height * 0.82 - 36
  const maxSize = opts.tape ? 12 : 11
  // Tape spines give the left max(34%, 12px) to the year band (index.css .spine.tape .sb).
  const colW = opts.tape ? opts.width - Math.max(opts.width * 0.34, 12) + 8 : opts.width
  const tryFit = (t: string): SpineTitleFit | null => {
    const T = t.toUpperCase()
    for (const tracking of [0.16, 0.1]) {
      for (let size = maxSize; size >= 9; size--) {
        if (T.length * size * capAdvance(tracking) <= avail) return { lines: [t], size, tracking }
      }
    }
    // two lines, split at the most balanced space
    const spaces = [...t.matchAll(/ /g)].map((m) => m.index ?? 0)
    if (spaces.length) {
      const mid = t.length / 2
      const at = spaces.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0]
      const parts = [t.slice(0, at), t.slice(at + 1)]
      for (let size = maxSize; size >= 9; size--) {
        const fitsLen = parts.every((p) => p.length * size * capAdvance(0.1) <= avail)
        if (fitsLen && 2 * size * 1.15 <= colW - 8) return { lines: parts, size, tracking: 0.1 }
      }
    }
    return null
  }
  const short = opts.shortTitle ?? deriveShortTitle(title)
  return tryFit(title) ?? (short && short !== title ? tryFit(short) : null)
}

/** Lines a greedy word wrap needs at `lineChars` per line (Infinity if a word can't fit). */
export function wrapLines(text: string, lineChars: number): number {
  const words = text.split(/\s+/).filter(Boolean)
  let lines = 0
  let cur = 0
  for (const w of words) {
    if (w.length > lineChars) return Infinity
    if (cur && cur + 1 + w.length <= lineChars) cur += 1 + w.length
    else {
      lines++
      cur = w.length
    }
  }
  return lines
}

/**
 * The title a placeholder face sets (spec §9: never ellipsised or cut): the
 * full title if it wraps into `maxLines`, else the catalogue short title,
 * else null (the face drops its title).
 */
export function fitFaceTitle(title: string, short: string | undefined, lineChars: number, maxLines: number): string | null {
  if (wrapLines(title, lineChars) <= maxLines) return title
  const s = short ?? deriveShortTitle(title)
  if (s && s !== title && wrapLines(s, lineChars) <= maxLines) return s
  return null
}

/**
 * Characters per line in the Label (tape case) block for a cover `w` px wide:
 * Newsreader caps at +0.14em run ≈ 0.78em (kept a little generous). ≥ 120px
 * the block is 59cqw wide at 8cqw type; below, it takes the full face (78cqw)
 * and the type holds at its 9px floor.
 */
export function labelLineChars(w: number): number {
  const inner = w >= 120 ? w * 0.59 : w * 0.78
  const size = Math.max(9, w * 0.08)
  return inner / (size * 0.78)
}

const ARTICLE =/^(the|a|an|le|la|les|l['’]|el|il|lo|der|die|das)\s+/i
const FUNCTION_WORD = /^(the|of|from|and|in|for|to|on|at|with|a|an|&)$/i

/**
 * A catalogue short title (spec §9: *Portrait of a Lady*, *Hidden Fortress*,
 * *Sansho*) for when the full title cannot fit a face or spine: drop a
 * subtitle and a leading article; if that is still long, keep the leading
 * words up to the first function word ("Throne of Blood" → "Throne").
 * Returns undefined when nothing shorter can be made.
 */
export function deriveShortTitle(title: string): string | undefined {
  let t = title.split(/\s*[:–—]\s+|\s+-\s+/)[0].trim()
  const noArticle = t.replace(ARTICLE, '')
  if (noArticle.length >= 3) t = noArticle
  if (t.length > 12) {
    const head: string[] = []
    for (const w of t.split(/\s+/)) {
      if (head.length && FUNCTION_WORD.test(w)) break
      head.push(w)
    }
    const h = head.join(' ')
    if (h.length >= 4 && h.length < t.length) t = h
  }
  return t && t !== title ? t : undefined
}

/* ---------- Library shelf layout (spec §12.3, port of shelfRowsHTML) -------- */

export type ShelfItem<M extends CoverMedia = CoverMedia> =
  | { kind: 'cover'; media: M; spec: CoverSpec; lean: boolean; width: number }
  | { kind: 'spine'; media: M; spec: CoverSpec; titled: boolean; width: number }
  | { kind: 'sliver'; spec: CoverSpec; width: number } // filler at a row end (aria-hidden)
  | { kind: 'gap'; width: number }

export interface ShelfLayoutOptions {
  theme: Theme
  /** Cover height in px (132 comfortable, 112 compact). */
  coverHeight: number
  /** Usable row width in px. Ignored with `single`. */
  maxWidth: number
  /** One unbroken row (Today's "Recently accessioned"); no leans, no gaps. */
  single?: boolean
  /** Horizontal gap between items, px. */
  gap?: number
}

/**
 * Lay media out on shelf rows: mostly face-out covers with 1–2 spines between
 * them, a gap every 9 items, one cover in 12 leaning. Every media appears
 * exactly once (as a cover or a spine), in order.
 */
export function layoutShelf<M extends CoverMedia>(list: M[], o: ShelfLayoutOptions): ShelfItem<M>[][] {
  const gap = o.gap ?? 5
  const specs = rowSpecs(list, o.theme)
  const coverW = Math.round((o.coverHeight * 2) / 3)
  const r = rng(hash(list.map(coverSeed).join('') + o.theme))
  const rows: ShelfItem<M>[][] = []
  let cur: ShelfItem<M>[] = []
  let w = 0
  let sinceSpine = 0
  let count = 0
  list.forEach((m, i) => {
    const s = specs[i]
    const wantSpine = sinceSpine >= 1 + Math.floor(r() * 2) && r() < 0.8
    let item: ShelfItem<M>
    if (wantSpine) {
      // A media item shown spine-out is always labelled (spec §9.6: labelled
      // spines); unlabelled slivers are only ever filler at a row's end.
      r() // keeps the seeded sequence (and so every layout) stable
      item = { kind: 'spine', media: m, spec: s, titled: true, width: spineWidth(s, true) }
      sinceSpine = 0
    } else {
      item = { kind: 'cover', media: m, spec: s, lean: !o.single && count % 12 === 7, width: coverW }
      sinceSpine++
    }
    if (!o.single && w + item.width > o.maxWidth && cur.length) {
      if (o.maxWidth - w >= 19) cur.push({ kind: 'sliver', spec: s, width: Math.min(s.sliver, o.maxWidth - w - gap) })
      rows.push(cur)
      cur = []
      w = 0
    }
    cur.push(item)
    w += item.width + gap
    count++
    if (!o.single && count % 9 === 0 && w + 30 < o.maxWidth) {
      cur.push({ kind: 'gap', width: 30 })
      w += 30 + gap
    }
  })
  if (cur.length) rows.push(cur)
  // a lean never sits first in a row (it leans against its left neighbour)
  rows.forEach((row) => {
    const first = row[0]
    if (first && first.kind === 'cover') first.lean = false
  })
  return rows
}
