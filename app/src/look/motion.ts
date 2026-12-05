/**
 * Motion and feedback helpers, ported from mockups/e-app/js/core.js and ui.js.
 * Every JS-driven animation checks animOK(); every helper lands its final state instantly when motion is off
 * (the motion setting, prefers-reduced-motion, or a hidden tab where rAF and WAAPI stall).
 */
import { getSettings, prefersReducedMotion } from '../settings/settings'

export const SPRING = 'cubic-bezier(.2, 1.3, .32, 1)'
export const SOFT = 'cubic-bezier(.2, 1, .3, 1)'

const hasDOM = typeof document !== 'undefined'

/** True when the reader asked for less motion (setting or OS). html.rm mirrors it (settings.ts applies the class). */
export const reduce = () => prefersReducedMotion(getSettings())
/** Run decorative motion? (not reduced, and the tab is visible) */
export const animOK = () => hasDOM && !reduce() && !document.hidden

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** Deterministic wobble per id, for the hand-placed look (degrees in [-amt, amt]). */
export const wob = (id: number, amt = 3) => ((((id * 9301 + 49297) % 233280) / 233280) - 0.5) * 2 * amt

/* ---------------- feedback ---------------- */
type UserActivationNav = Navigator & { userActivation?: { hasBeenActive: boolean } }
/** Vibrate, only after a real tap (Chrome logs a console error for every vibrate() before the first user activation). */
export function haptic(p: number | number[] = 8) {
  if (!hasDOM || !getSettings().haptics || !navigator.vibrate) return
  const ua = (navigator as UserActivationNav).userActivation
  if (ua && !ua.hasBeenActive) return
  try {
    navigator.vibrate(p)
  } catch {
    /* ignore */
  }
}

/** Speak through the one polite live region (#live, rendered by the Layout). */
export function announce(msg: string) {
  if (!hasDOM) return
  const l = document.getElementById('live')
  if (!l) return
  l.textContent = ''
  setTimeout(() => {
    l.textContent = msg
  }, 30)
}

/* ---------------- entrances ---------------- */
/** Entrance choreography is decoration: content is visible without .enter, and .enter is always removed. */
export function enter(el: HTMLElement | null, ms = 2600) {
  if (!el) return
  const t = el as HTMLElement & { _enterT?: number }
  clearTimeout(t._enterT)
  el.classList.remove('enter')
  if (!animOK()) return
  void el.offsetWidth
  el.classList.add('enter')
  t._enterT = window.setTimeout(() => el.classList.remove('enter'), ms)
}

/** Quick rise: revisits and active-tab taps. */
export function quickRise(el: Element | null, ms = 700) {
  if (!el || !animOK()) return
  const t = el as HTMLElement & { _qT?: number }
  clearTimeout(t._qT)
  el.classList.remove('quick-rise')
  void (el as HTMLElement).offsetWidth
  el.classList.add('quick-rise')
  t._qT = window.setTimeout(() => el.classList.remove('quick-rise'), ms)
}

/** Count [data-count] numerals up from 0; the final value is in the DOM from the start. */
export function countUp(scope: ParentNode | Element | null) {
  if (!scope || !animOK()) return
  const els: Element[] = scope instanceof Element && scope.matches('[data-count]') ? [scope] : [...scope.querySelectorAll('[data-count]')]
  els.forEach((el) => {
    const to = Number((el as HTMLElement).dataset.count)
    if (!to) return
    const t0 = performance.now()
    const D = 1100
    const fmt = (v: number) => Math.round(v).toLocaleString('en-GB')
    let raf = 0
    const tick = (now: number) => {
      const t = clamp((now - t0) / D, 0, 1)
      el.textContent = fmt(to * (1 - Math.pow(1 - t, 4)))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    setTimeout(() => {
      cancelAnimationFrame(raf)
      el.textContent = fmt(to)
    }, D + 300)
  })
}

/* ---------------- patch helpers: final state instantly when motion is off ---------------- */
/** A little spring pop (a toggled heart, a sticker that changed). */
export function boing(el: Element | null) {
  if (!el || !animOK() || !el.animate) return
  el.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 380, easing: SPRING })
}

/**
 * Height → 0, then the element is removed from the DOM. For React lists, prefer animating the row out first and
 * then dropping it from state: `await collapseOut(el, { remove: false })`.
 */
export function collapseOut(el: HTMLElement | null, { ms = 320, remove = true }: { ms?: number; remove?: boolean } = {}): Promise<void> {
  if (!el) return Promise.resolve()
  const finish = () => {
    if (remove) el.remove()
  }
  if (!animOK() || !el.animate) {
    finish()
    return Promise.resolve()
  }
  const cs = getComputedStyle(el)
  const h = el.getBoundingClientRect().height
  el.style.height = `${h}px`
  el.style.overflow = 'hidden'
  const a = el.animate(
    [
      { height: `${h}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom },
      { height: '0px', marginTop: '0px', marginBottom: '0px' },
    ],
    { duration: ms, easing: SOFT, fill: 'forwards' },
  )
  return new Promise((res) => {
    let done = false
    const end = () => {
      if (done) return
      done = true
      finish()
      res()
    }
    a.finished.then(end, end)
    setTimeout(end, ms + 200) // hidden tabs never finish
  })
}

/** 0 → measured height with a little deal-in tilt. Pass `before` to insert the element first (plain DOM use). */
export function insertIn(el: HTMLElement | null, before?: Node | null) {
  if (!el) return
  if (before && before.parentNode) before.parentNode.insertBefore(el, before)
  if (!animOK() || !el.animate || !el.isConnected) return
  const h = el.getBoundingClientRect().height
  el.style.overflow = 'hidden'
  const a = el.animate(
    [
      { height: '0px', transform: 'translateX(-40%) rotate(-3deg)' },
      { height: `${h}px`, transform: 'none' },
    ],
    { duration: 420, easing: SPRING },
  )
  const done = () => {
    el.style.overflow = ''
    el.style.height = ''
  }
  a.finished.then(done, done)
}

/** A short press bounce (a button that did something without navigating). */
export function press(el: Element | null) {
  if (el && animOK() && el.animate) el.animate([{ transform: 'scale(.9)' }, { transform: 'none' }], { duration: 300, easing: SPRING })
}

/* ---------------- images ---------------- */
/** Image fade-in, globally: never leaves a loaded image invisible (img.fade → .ok on load). */
if (hasDOM) {
  document.addEventListener(
    'load',
    (e) => {
      const t = e.target
      if (t instanceof HTMLImageElement) t.classList.add('ok')
    },
    true,
  )
}
/** Mark already-decoded images in a scope as loaded. */
export function settleImages(scope: ParentNode | null) {
  scope?.querySelectorAll('img').forEach((img) => {
    if (img.complete && img.naturalWidth) img.classList.add('ok')
  })
}
