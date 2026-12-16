/**
 * Page entrances (mockup app.js build): the full rise once per route per session, a quick rise on revisits, and
 * below-fold badges and counters that wait and play as they scroll in. Below-fold headings no longer wait under
 * the line: content is there when you scroll to it (AUDIT-PLAN D19).
 */
import { countUp, enter, quickRise, animOK } from '../look/motion'

const seen = new Set<string>()
let io: IntersectionObserver | null = null

export type EntranceMode = 'full' | 'quick' | 'none'

export function entranceFor(routeKey: string, entrance = true): EntranceMode {
  if (!entrance) return 'none'
  const mode = seen.has(routeKey) ? 'quick' : 'full'
  seen.add(routeKey)
  return mode
}

function reveal(el: Element, mode: EntranceMode) {
  el.classList.remove('armed') // always, even if motion is off by now
  if (mode === 'quick') {
    quickRise(el, 700)
    return
  }
  enter(el as HTMLElement, 1600)
  if (el.matches('[data-count]')) countUp(el)
}

function armBelowFold(main: HTMLElement, page: Element, mode: EntranceMode) {
  if (!animOK() || !('IntersectionObserver' in window)) return
  const top = main.getBoundingClientRect().top
  const lim = main.clientHeight
  const els = [...page.querySelectorAll('.badge, [data-count]')].filter((el) => {
    const b = el.getBoundingClientRect()
    return b.height > 0 && b.top - top > lim
  })
  if (!els.length) return
  const obs = new IntersectionObserver(
    (ents) =>
      ents.forEach((en) => {
        if (!en.isIntersecting) return
        obs.unobserve(en.target)
        reveal(en.target, mode)
      }),
    { root: main, rootMargin: '0px 0px -8% 0px', threshold: 0 },
  )
  io = obs
  els.forEach((el) => {
    el.classList.add('armed')
    obs.observe(el)
  })
}

/** Run the entrance for a freshly mounted page. */
export function runEntrance(main: HTMLElement, view: HTMLElement, mode: EntranceMode) {
  io?.disconnect()
  io = null
  view.dataset.entrance = mode
  const page = view.querySelector('.page') ?? view.firstElementChild
  if (mode === 'full') enter(view)
  else if (mode === 'quick') quickRise(page, 700)
  if (mode !== 'none' && page) armBelowFold(main, page, mode)
}

/** The tab came back: anything armed that is now on screen just shows. */
export function disarmVisible(main: HTMLElement, view: HTMLElement) {
  const b = main.getBoundingClientRect()
  view.querySelectorAll('.armed').forEach((el) => {
    const r = el.getBoundingClientRect()
    if (r.bottom > b.top && r.top < b.bottom) {
      el.classList.remove('armed')
      io?.unobserve(el)
    }
  })
}
