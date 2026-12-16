/**
 * Swipe from the left edge to go back (AUDIT-PLAN D17). An iPhone home-screen app has no back button and no
 * back gesture of its own, so film, show and settings pages could only be left through the small ‹ button.
 *
 * Only in the installed app on iOS: in Safari the browser's own edge swipe goes back, and Android has a system back
 * gesture, so doing it here too would go back twice. Only on pages that show a back button ([data-back]): the
 * gesture presses that button, so it runs the same pop slide and the same "cold link → today" rule.
 *
 * A round tab with an arrow follows the finger out of the edge; past the threshold it fills, and letting go there
 * goes back. Letting go early (or moving more up and down than sideways) cancels.
 */
import { haptic } from './motion'

const EDGE = 24 // px from the left edge where the swipe may start
const GO = 72 // px of travel that commits

const hasDOM = typeof document !== 'undefined'

export function isIOSStandalone(): boolean {
  if (!hasDOM) return false
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches
  return ios && standalone
}

const backButton = () => {
  const b = [...document.querySelectorAll<HTMLElement>('[data-back]')].find((el) => el.getClientRects().length > 0 && !el.closest('[inert]'))
  return b ?? null
}

let installed = false
export function installEdgeBack(force = false) {
  if (!hasDOM || installed || (!force && !isIOSStandalone())) return
  installed = true
  const tab = document.createElement('div')
  tab.className = 'edge-back'
  tab.setAttribute('aria-hidden', 'true')
  tab.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  document.body.append(tab)

  let start: { x: number; y: number; id: number } | null = null
  let armed = false
  let decided = false
  const reset = () => {
    start = null
    armed = false
    decided = false
    tab.classList.remove('on', 'go')
    tab.style.removeProperty('--dx')
  }

  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      if (t.clientX > EDGE || !backButton()) return
      start = { x: t.clientX, y: t.clientY, id: t.identifier }
      tab.style.top = `${t.clientY}px`
    },
    { passive: true },
  )
  document.addEventListener(
    'touchmove',
    (e) => {
      if (!start) return
      const t = [...e.touches].find((x) => x.identifier === start!.id)
      if (!t) return
      const dx = t.clientX - start.x
      const dy = Math.abs(t.clientY - start.y)
      if (!decided && (dx > 10 || dy > 10)) {
        decided = true
        if (dy > dx) return reset() // a scroll, not a swipe
        tab.classList.add('on')
      }
      if (!decided) return
      e.preventDefault() // the page doesn't scroll sideways under the gesture
      tab.style.setProperty('--dx', `${Math.max(0, Math.min(dx, GO * 1.4))}px`)
      const over = dx >= GO
      if (over !== armed) {
        armed = over
        tab.classList.toggle('go', over)
        if (over) haptic(8)
      }
    },
    { passive: false },
  )
  const end = () => {
    if (!start) return
    const go = armed
    reset()
    if (go) backButton()?.click()
  }
  document.addEventListener('touchend', end, { passive: true })
  document.addEventListener('touchcancel', reset, { passive: true })
}
