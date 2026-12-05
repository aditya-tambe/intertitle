/**
 * A screen-owned poster menu (mockup ui.js longPress + the shelf's keydown): long-press, right-click, the
 * ContextMenu key / Shift+F10 / '.' on a focused card, inside `root` (which carries data-own-menu so the global
 * quick menu stays out of it). Pass the element (a state callback ref, so it can appear later). `selector` picks the cards; `open(el, at)` shows the menu.
 */
import { useEffect } from 'react'
import { haptic } from '../../look/motion'
import { menuOpen } from '../../look/menuStore'

export function useOwnMenu(host: HTMLElement | null, selector: string, open: (el: HTMLElement, at: Element | { x: number; y: number }) => void) {
  useEffect(() => {
    if (!host) return
    let t = 0
    let start: { x: number; y: number; el: HTMLElement } | null = null
    let fired = false
    const cancel = () => {
      clearTimeout(t)
      start?.el.classList.remove('pressing')
      start = null
    }
    const onDown = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>(selector) : null
      if (!el || !host.contains(el) || e.button !== 0) return
      fired = false
      start = { x: e.clientX, y: e.clientY, el }
      if (el.classList.contains('spine')) el.classList.add('pressing')
      const pt = { x: e.clientX, y: e.clientY }
      clearTimeout(t)
      t = window.setTimeout(() => {
        fired = true
        el.classList.remove('pressing')
        if (menuOpen()) return
        haptic(10)
        open(el, pt)
      }, 470)
    }
    const onMove = (e: PointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 9) cancel()
    }
    const onClick = (e: MouseEvent) => {
      if (!fired) return
      fired = false
      e.preventDefault()
      e.stopPropagation()
    }
    const onContext = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>(selector) : null
      if (!el || !host.contains(el)) return
      const kb = e.clientX === 0 && e.clientY === 0
      if (e.shiftKey && !kb) return
      e.preventDefault()
      cancel()
      open(el, kb ? el : { x: e.clientX, y: e.clientY })
    }
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>(selector) : null
      if (!el || !host.contains(el)) return
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10') || (e.key === '.' && !e.metaKey && !e.ctrlKey && !e.altKey)) {
        e.preventDefault()
        open(el, el)
      }
    }
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', cancel)
    host.addEventListener('pointercancel', cancel)
    host.addEventListener('click', onClick, true)
    host.addEventListener('contextmenu', onContext)
    host.addEventListener('keydown', onKey)
    return () => {
      cancel()
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', cancel)
      host.removeEventListener('pointercancel', cancel)
      host.removeEventListener('click', onClick, true)
      host.removeEventListener('contextmenu', onContext)
      host.removeEventListener('keydown', onKey)
    }
  }, [host, selector, open])
}
