/**
 * Giant type fitting (core.js fitGiants / pinBadge, lib.js fitBatch). A giant fills its width (data-fit × the
 * box), capped at data-max px (data-max-d on desktop ≥1000px), with tracking tiers for small sizes. CSS can lower
 * the cap with --gmax (a number, px): phones keep one poster-size title per screen at a sane size (AUDIT-PLAN D1).
 * The Layout refits every giant on resize, font load and tab return; <Giant> fits itself on mount and on change.
 */
import { clamp } from './motion'

const isWide = () => innerWidth >= 1000

/**
 * The smallest a giant may fit to (data-min, else 30px or its cap if that's smaller). A title with no spaces in a
 * script without word spaces (Japanese, Chinese, Korean, Thai…) would otherwise shrink to one tiny line: below the
 * floor it prints at the floor and wraps between characters instead (class "wrap"). Latin keeps shrinking: breaking
 * an English word mid-letter reads worse than small type.
 */
const NON_LATIN = /[^\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\p{Z}\p{M}\p{Cc}]/u
const floorOf = (h: HTMLElement, cap: number) => Number(h.dataset.min) || Math.min(cap, 30)
/** The --gmax cap from CSS (px), or Infinity when none applies. */
const cssCap = (h: HTMLElement) => parseFloat(getComputedStyle(h).getPropertyValue('--gmax')) || Infinity
const capOf = (h: HTMLElement, wide: boolean, css: number) => Math.min((wide && Number(h.dataset.maxD)) || Number(h.dataset.max) || 320, css)
/** Final size for a fitted giant, switching it to wrapping when the floor applies. */
function sized(h: HTMLElement, fs: number, cap: number): number {
  const min = floorOf(h, cap)
  const wrap = fs < min && NON_LATIN.test(h.querySelector('.gi')?.textContent ?? '')
  h.classList.toggle('wrap', wrap)
  return wrap ? min : fs
}

// Bumped when web fonts finish loading: the same text then measures differently, so cached fits are stale.
let fontGen = 0
if (typeof document !== 'undefined')
  document.fonts?.addEventListener?.('loadingdone', () => {
    fontGen++
  })

/** Fit one giant. Prefer fitGiants / queueFit when several fit together: they share the layout passes. */
export function fitGiant(h: HTMLElement) {
  fitMany([h])
}

/**
 * Fit giants in phases (all writes, then all reads), so N giants cost three layouts instead of 2N. A giant whose
 * width, text, settings and fonts are unchanged since its last fit is skipped (its key lives in data-fit-key).
 */
export function fitMany(list: Iterable<HTMLElement>) {
  const wide = isWide()
  type Job = { h: HTMLElement; inner: HTMLElement; key: string; avail: number; css: number; target: number; fs: number; counting: (readonly [HTMLElement, string])[] }
  const jobs: Job[] = []
  // read: available widths (the box width does not depend on the font size)
  for (const h of list) {
    if (!h.isConnected) continue
    const inner = h.querySelector<HTMLElement>('.gi')
    const avail = inner ? h.clientWidth : 0
    if (!inner || !avail) continue
    const css = cssCap(h)
    const key = `${avail}|${wide}|${fontGen}|${h.dataset.fit}|${h.dataset.max}|${h.dataset.maxD}|${css}|${inner.textContent}`
    if (h.dataset.fitKey === key) continue
    jobs.push({ h, inner, key, avail, css, target: 0, fs: 0, counting: [] })
  }
  if (!jobs.length) return
  // write: measure at 100px with the CSS tracking; counting numerals at their final value, not mid count-up
  for (const j of jobs) {
    const s = j.h.style
    j.h.classList.remove('wrap')
    s.fontSize = '100px'
    s.letterSpacing = ''
    s.fontVariationSettings = ''
    s.fontOpticalSizing = ''
    j.counting = [...j.h.querySelectorAll<HTMLElement>('[data-count]')].map((el) => [el, el.textContent ?? ''] as const)
    for (const [el] of j.counting) el.textContent = Number(el.dataset.count).toLocaleString('en-GB')
  }
  const widths = jobs.map((j) => j.inner.offsetWidth || 1)
  // write: size + tracking tiers (small giants open up and use optical sizing; ≥120px keeps the CSS -.05em / opsz 144)
  jobs.forEach((j, i) => {
    const cap = capOf(j.h, wide, j.css)
    j.target = j.avail * (Number(j.h.dataset.fit) || 0.96)
    j.fs = sized(j.h, Math.min(cap, (100 * j.target) / widths[i]), cap)
    const s = j.h.style
    s.fontSize = `${j.fs.toFixed(1)}px`
    s.letterSpacing = j.fs < 30 ? '-.005em' : j.fs < 60 ? '-.02em' : j.fs < 120 ? '-.035em' : ''
    s.fontVariationSettings = j.fs < 60 ? '"SOFT" 100, "WONK" 1' : ''
    s.fontOpticalSizing = j.fs < 60 ? 'auto' : ''
  })
  // looser tracking and optical sizing widen the line after the 100px measure: shrink once more so it never overruns
  const widths2 = jobs.map((j) => j.inner.offsetWidth)
  jobs.forEach((j, i) => {
    if (widths2[i] > j.target + 0.5 && !j.h.classList.contains('wrap')) j.h.style.fontSize = `${((j.fs * j.target) / widths2[i]).toFixed(1)}px`
    for (const [el, t] of j.counting) el.textContent = t
    j.h.dataset.fitKey = j.key
  })
}

/** Fit every giant in scope (data-fit), then re-pin badges (data-pin). */
export function fitGiants(scope: ParentNode = document) {
  fitMany(scope.querySelectorAll<HTMLElement>('.giant[data-fit]'))
  fitBatch(scope)
  pinBadges(scope)
  if (typeof document !== 'undefined') document.dispatchEvent(new Event('giantsfitted'))
}

/* Giants that mount in the same React commit fit together, in a microtask: after the commit's layout effects
   (so a page-level fitGiants there has usually done the work already), before the browser paints. */
const queued = new Set<HTMLElement>()
export function queueFit(el: HTMLElement) {
  queued.add(el)
  if (queued.size > 1) return
  queueMicrotask(() => {
    const els = [...queued]
    queued.clear()
    const before = els.map((e) => e.dataset.fitKey)
    fitMany(els)
    if (els.some((e, i) => e.dataset.fitKey !== before[i])) {
      pinBadges(document)
      document.dispatchEvent(new Event('giantsfitted'))
    }
  })
}

/**
 * Batched fitting for long lists (diary months, feature titles): writes all, reads all, writes all.
 * Giants opt in with data-lfit (the <Giant lazy> prop) instead of data-fit.
 */
export function fitBatch(scope: ParentNode = document) {
  const gs = [...scope.querySelectorAll<HTMLElement>('.giant[data-lfit]')].filter((h) => h.isConnected)
  if (!gs.length) return
  gs.forEach((h) => {
    h.classList.remove('wrap')
    h.style.fontSize = '100px'
    h.style.letterSpacing = ''
  })
  const m = gs.map((h) => {
    const gi = h.querySelector<HTMLElement>('.gi')
    return [h.clientWidth, gi ? gi.offsetWidth : 0, cssCap(h)] as const
  })
  const wide = isWide()
  gs.forEach((h, i) => {
    const [avail, w, css] = m[i]
    if (!avail || !w) return
    const cap = capOf(h, wide, css)
    const fs = sized(h, Math.min(cap, (100 * avail * (Number(h.dataset.lfit) || 0.96)) / w), cap)
    h.style.fontSize = `${fs.toFixed(1)}px`
    h.style.letterSpacing = fs < 30 ? '-.005em' : fs < 60 ? '-.02em' : fs < 120 ? '-.035em' : ''
    h.style.fontVariationSettings = fs < 60 ? '"SOFT" 100, "WONK" 1' : ''
  })
}

/**
 * A badge may bite at most the outer half of the giant's final period: pin it to the last glyph, never to
 * fixed coordinates. The badge must be absolutely positioned inside a positioned ancestor.
 */
export function pinBadge(badgeEl: HTMLElement | null, giantEl: Element | null, { dx = -10, dy = -18 }: { dx?: number; dy?: number } = {}) {
  if (!badgeEl || !giantEl) return
  const chars = giantEl.querySelectorAll('.ch')
  const last = chars[chars.length - 1]
  const par = badgeEl.offsetParent
  if (!last || !par) return
  const r = last.getBoundingClientRect()
  const pr = par.getBoundingClientRect()
  if (!r.width || !pr.width) return
  const left = r.left - pr.left
  const top = r.top - pr.top
  const bw = badgeEl.offsetWidth
  const x = clamp(left + r.width - r.width * 0.5 + dx, 8, Math.max(8, pr.width - bw - 8))
  const y = top - badgeEl.offsetHeight + r.height * 0.35 + dy
  badgeEl.style.left = `${x.toFixed(1)}px`
  badgeEl.style.top = `${y.toFixed(1)}px`
  badgeEl.style.right = 'auto'
  badgeEl.style.bottom = 'auto'
}

/** Re-pin every [data-pin="#giantId"] badge in scope (data-pin-dx / data-pin-dy adjust). */
export function pinBadges(scope: ParentNode = document) {
  scope.querySelectorAll<HTMLElement>('[data-pin]').forEach((b) => {
    let g: Element | null = null
    try {
      g = document.querySelector(b.dataset.pin ?? '')
    } catch {
      g = null
    }
    if (g) pinBadge(b, g, { dx: Number(b.dataset.pinDx ?? -10), dy: Number(b.dataset.pinDy ?? -18) })
  })
}

/** Split a title into at most two balanced lines for <Giant> ("|" breaks). Lines over `at` chars split. */
export function twoLines(t: string, at = 14): string {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (s.length <= at || !s.includes(' ')) return s
  const words = s.split(' ')
  let best = s
  let score = 1e9
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ')
    const b = words.slice(i).join(' ')
    const sc = Math.max(a.length, b.length)
    if (sc < score) {
      score = sc
      best = `${a}|${b}`
    }
  }
  return best
}
