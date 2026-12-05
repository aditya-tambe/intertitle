/**
 * The global poster quick menu (ui.js quickMenu + longPress): long-press, right-click (shift + right-click keeps the
 * browser's own menu), the ContextMenu key or '.' on a focused poster, and the ⋯ corner fold, on any
 * .pc[data-key] that isn't inside [data-own-menu]. Items: open, log it, ± want, watch tonight.
 * The Layout installs it once with the router's navigate and the overlay API.
 */
import { isOnWatchlist, removeFromWatchlist, restoreWatchlistItem, toggleWatchlist } from '../db/watchlist'
import { detailPathForKey } from '../lib/routes'
import { setTonight } from './filmDay'
import { menuOpen, openMenu } from './menuStore'
import { haptic } from './motion'
import type { LogTarget } from './overlay'
import { toast } from './toastStore'

export interface PosterMenuDeps {
  navigate: (to: string) => void
  openLog: (t: LogTarget) => void
}

const ownMenu = (el: Element) => !!el.closest('[data-own-menu]')
const titleOf = (pc: Element) => (pc.closest('.pcw')?.querySelector('.pt')?.textContent ?? pc.getAttribute('aria-label') ?? '').trim()

export async function quickMenu(pc: Element, at: Element | { x: number; y: number }, deps: PosterMenuDeps) {
  const k = (pc as HTMLElement).dataset.key
  if (!k || !k.includes(':')) return
  const want = await isOnWatchlist(k).catch(() => false)
  openMenu(
    [
      { label: 'open', icon: 'arrow', run: () => deps.navigate(detailPathForKey(k)) },
      { label: 'log it', icon: 'plus', run: () => deps.openLog({ mediaKey: k }) },
      {
        label: want ? '− want' : '+ want',
        icon: 'bookmark',
        run: () => {
          void toggleWatchlist(k).then((on) => toast(on ? 'on the list.' : 'off the list.', { undo: () => void (on ? removeFromWatchlist(k) : restoreWatchlistItem(k)) }))
        },
      },
      {
        label: 'watch tonight',
        icon: 'play',
        run: () => {
          void setTonight(k).then((undo) => toast("tonight's film.", { undo: () => void undo(), action: { label: 'see it →', href: '/' } }))
        },
      },
    ],
    { at, title: titleOf(pc) },
  )
}

const peelOf = (el: Element) => {
  const w = el.closest('.pcw')
  return (w && w.querySelector('.peel')) || el.querySelector('.peel') || (el.matches('.peel') ? el : null)
}

/** Install the listeners. Returns an uninstall function. */
export function installPosterMenu(getDeps: () => PosterMenuDeps): () => void {
  const SEL = '.pc[data-key]'
  let t = 0
  let tp = 0
  let start: { x: number; y: number; el: Element; pim: Element | null } | null = null
  let fired = false

  const cancel = () => {
    clearTimeout(t)
    clearTimeout(tp)
    if (start) {
      start.el.classList.remove('pressing')
      start.pim?.classList.remove('peeking')
    }
    start = null
  }
  const onDown = (e: PointerEvent) => {
    const el = e.target instanceof Element ? e.target.closest(SEL) : null
    if (!el || e.button !== 0) return
    fired = false
    const pim = peelOf(el)
    start = { x: e.clientX, y: e.clientY, el, pim }
    el.classList.add('pressing')
    clearTimeout(tp)
    tp = window.setTimeout(() => {
      if (start?.pim) start.pim.classList.add('peeking')
    }, 180)
    clearTimeout(t)
    const pt = { x: e.clientX, y: e.clientY }
    t = window.setTimeout(() => {
      fired = true
      el.classList.remove('pressing')
      start?.pim?.classList.remove('peeking')
      if (ownMenu(el) || menuOpen()) return // a screen's own long-press menu got there first
      void quickMenu(el, pt, getDeps())
    }, 480)
  }
  const onMove = (e: PointerEvent) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 9) cancel()
  }
  const onClickCapture = (e: MouseEvent) => {
    if (fired) {
      e.preventDefault()
      e.stopPropagation()
      fired = false
    }
  }
  const onContext = (e: MouseEvent) => {
    const pc = e.target instanceof Element ? e.target.closest(SEL) : null
    if (!pc || e.defaultPrevented || ownMenu(pc)) return
    const kb = (e.clientX === 0 && e.clientY === 0) || (e as PointerEvent).pointerType === ''
    if (e.shiftKey && !kb) return // shift + right-click: the browser's own menu (open in new tab, copy link)
    e.preventDefault()
    cancel()
    void quickMenu(pc, kb ? pc : { x: e.clientX, y: e.clientY }, getDeps())
  }
  const onFold = (e: MouseEvent) => {
    const f = e.target instanceof Element ? e.target.closest('.pmore[data-fold]') : null
    if (!f || e.defaultPrevented || ownMenu(f)) return
    e.preventDefault()
    const pc = f.closest('.pcw')?.querySelector(SEL)
    if (pc) void quickMenu(pc, f, getDeps())
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== '.' || e.metaKey || e.ctrlKey || e.altKey) return
    const pc = e.target instanceof Element ? e.target.closest(SEL) : null
    if (!pc || ownMenu(pc)) return
    e.preventDefault()
    haptic(6)
    void quickMenu(pc, pc, getDeps())
  }
  /* lazily slide the colour still under the print, once per card (PeelImg listens for 'peelprep') */
  const peelTrigger = (e: Event) => {
    const tg = e.target
    if (!(tg instanceof Element)) return
    const h = tg.closest('.pcw, .peel-host, .peel') as HTMLElement | null
    if (!h || h.dataset.peel) return
    h.dataset.peel = '1'
    const list = h.matches('.peel') ? [h] : [...h.querySelectorAll('.peel')]
    list.forEach((p) => p.dispatchEvent(new Event('peelprep')))
  }

  document.addEventListener('pointerdown', onDown)
  document.addEventListener('pointermove', onMove)
  document.addEventListener('pointerup', cancel)
  document.addEventListener('pointercancel', cancel)
  document.addEventListener('click', onClickCapture, true)
  document.addEventListener('contextmenu', onContext)
  document.addEventListener('click', onFold)
  document.addEventListener('keydown', onKey)
  document.addEventListener('pointerover', peelTrigger, { passive: true })
  document.addEventListener('focusin', peelTrigger)
  document.addEventListener('pointerdown', peelTrigger, { passive: true, capture: true })
  return () => {
    cancel()
    document.removeEventListener('pointerdown', onDown)
    document.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerup', cancel)
    document.removeEventListener('pointercancel', cancel)
    document.removeEventListener('click', onClickCapture, true)
    document.removeEventListener('contextmenu', onContext)
    document.removeEventListener('click', onFold)
    document.removeEventListener('keydown', onKey)
    document.removeEventListener('pointerover', peelTrigger)
    document.removeEventListener('focusin', peelTrigger)
    document.removeEventListener('pointerdown', peelTrigger, { capture: true })
  }
}
