/**
 * Giant type fitting (core.js fitGiants / pinBadge, lib.js fitBatch). A giant fills its width (data-fit × the
 * box), capped at data-max px (data-max-d on desktop ≥1000px), with tracking tiers for small sizes.
 * The Layout refits every giant on resize, font load and tab return; <Giant> fits itself on mount and on change.
 */
import { clamp } from './motion'

const isWide = () => innerWidth >= 1000

export function fitGiant(h: HTMLElement) {
  const inner = h.querySelector<HTMLElement>('.gi')
  if (!inner) return
  const avail = h.clientWidth
  if (!avail) return
  h.style.fontSize = '100px'
  h.style.letterSpacing = ''
  h.style.fontVariationSettings = ''
  h.style.fontOpticalSizing = ''
  // measure counting numerals at their final value, not wherever the count-up happens to be
  const counting = [...h.querySelectorAll<HTMLElement>('[data-count]')].map((el) => [el, el.textContent ?? ''] as const)
  counting.forEach(([el]) => {
    el.textContent = Number(el.dataset.count).toLocaleString('en-GB')
  })
  const w = inner.offsetWidth || 1
  const cap = (isWide() && Number(h.dataset.maxD)) || Number(h.dataset.max) || 320
  const target = avail * (Number(h.dataset.fit) || 0.96)
  let fs = Math.min(cap, (100 * target) / w)
  // tracking tiers: small giants open up and use optical sizing; ≥120px keeps the CSS -.05em / opsz 144
  const tier = (s: number) => {
    h.style.fontSize = `${s.toFixed(1)}px`
    h.style.letterSpacing = s < 30 ? '-.005em' : s < 60 ? '-.02em' : s < 120 ? '-.035em' : ''
    if (s < 60) {
      h.style.fontVariationSettings = '"SOFT" 100, "WONK" 1'
      h.style.fontOpticalSizing = 'auto'
    } else {
      h.style.fontVariationSettings = ''
      h.style.fontOpticalSizing = ''
    }
  }
  tier(fs)
  // looser tracking and optical sizing widen the line after the 100px measure: shrink once more so it never overruns
  const w2 = inner.offsetWidth
  if (w2 > target + 0.5) {
    fs *= target / w2
    h.style.fontSize = `${fs.toFixed(1)}px`
  }
  counting.forEach(([el, t]) => {
    el.textContent = t
  })
}

/** Fit every giant in scope (data-fit), then re-pin badges (data-pin). */
export function fitGiants(scope: ParentNode = document) {
  scope.querySelectorAll<HTMLElement>('.giant[data-fit]').forEach(fitGiant)
  fitBatch(scope)
  pinBadges(scope)
  if (typeof document !== 'undefined') document.dispatchEvent(new Event('giantsfitted'))
}

/**
 * Batched fitting for long lists (diary months, feature titles): writes all, reads all, writes all.
 * Giants opt in with data-lfit (the <Giant lazy> prop) instead of data-fit.
 */
export function fitBatch(scope: ParentNode = document) {
  const gs = [...scope.querySelectorAll<HTMLElement>('.giant[data-lfit]')].filter((h) => h.isConnected)
  if (!gs.length) return
  gs.forEach((h) => {
    h.style.fontSize = '100px'
    h.style.letterSpacing = ''
  })
  const m = gs.map((h) => {
    const gi = h.querySelector<HTMLElement>('.gi')
    return [h.clientWidth, gi ? gi.offsetWidth : 0] as const
  })
  const wide = isWide()
  gs.forEach((h, i) => {
    const [avail, w] = m[i]
    if (!avail || !w) return
    const cap = (wide && Number(h.dataset.maxD)) || Number(h.dataset.max) || 320
    const fs = Math.min(cap, (100 * avail * (Number(h.dataset.lfit) || 0.96)) / w)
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
