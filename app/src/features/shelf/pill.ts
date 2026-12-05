/**
 * The shelf's own sliding pills (mockup shelf.js placePill): the "watched. / want." tabs (.sh-tabs > .sh-pill) and
 * the posters/spines switch (.sh-seg > .seg-pill). library.css positions them with an inline transform + size and
 * shows them once the host has .ready (before that the selected button paints its own fill).
 */
import { animOK } from '../../look/motion'

const SPRING_TAB = 'cubic-bezier(.3,1.4,.5,1)'

export function placeShPill(host: HTMLElement | null, animate = false) {
  if (!host) return
  const pill = host.querySelector<HTMLElement>('.sh-pill, .seg-pill')
  const btn = host.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"]')
  if (!pill || !btn) return
  const hb = host.getBoundingClientRect()
  const bb = btn.getBoundingClientRect()
  if (!bb.width) return
  const x = bb.left - hb.left - host.clientLeft
  const y = bb.top - hb.top - host.clientTop
  pill.getAnimations?.().forEach((a) => a.cancel())
  const from = pill.style.transform
  const fromW = pill.style.width
  pill.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
  pill.style.width = `${bb.width.toFixed(1)}px`
  pill.style.height = `${bb.height.toFixed(1)}px`
  host.classList.add('ready')
  if (animate && from && animOK() && pill.animate)
    pill.animate([{ transform: from, width: fromW }, { transform: pill.style.transform, width: pill.style.width }], { duration: 360, easing: SPRING_TAB })
}
