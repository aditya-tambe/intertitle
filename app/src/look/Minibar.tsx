/**
 * Calm only: the page title hands over to a slim header once it scrolls away (port of f-calm/js/minibar.js).
 * Watches #view for new pages, observes the page's first .giant inside the .main scroller, and prints the bar in
 * whatever pair the page is printed in (a film page keeps its own). Tap the bar to go back to the top.
 * Decorative for assistive tech (aria-hidden; the page's own h1 is the title).
 */
import { useEffect, useRef } from 'react'
import { reduce } from './motion'

const titleOf = (g: Element) => {
  const sr = g.querySelector('.sr-only')
  return ((sr && sr.textContent) || g.getAttribute('aria-label') || g.textContent || '').replace(/\s+/g, ' ').trim()
}

export function Minibar() {
  const barRef = useRef<HTMLDivElement>(null)
  const labelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const main = document.getElementById('main')
    const view = document.getElementById('view')
    const bar = barRef.current
    const label = labelRef.current
    if (!main || !view || !bar || !label) return
    let io: IntersectionObserver | null = null
    let watched: Element | null = null
    let raf = 0

    const place = () => {
      const r = main.getBoundingClientRect()
      bar.style.left = `${Math.round(r.left)}px`
      bar.style.width = `${Math.round(r.width)}px`
    }
    const paint = (g: Element) => {
      const host = g.closest('.film[data-pal]')
      if (host) {
        const cs = getComputedStyle(host)
        bar.style.setProperty('--paper', cs.getPropertyValue('--paper'))
        bar.style.setProperty('--ink', cs.getPropertyValue('--ink'))
      } else {
        bar.style.removeProperty('--paper')
        bar.style.removeProperty('--ink')
      }
    }
    const bind = () => {
      const g = view.querySelector('.page .giant')
      if (g === watched) {
        if (g) label.textContent = titleOf(g)
        return
      }
      watched = g
      io?.disconnect()
      bar.classList.remove('on')
      if (!g) return
      label.textContent = titleOf(g)
      paint(g)
      place()
      io = new IntersectionObserver(
        ([e]) => {
          const gone = !e.isIntersecting && e.boundingClientRect.bottom < (e.rootBounds ? e.rootBounds.top + 60 : 60)
          bar.classList.toggle('on', gone)
        },
        { root: main, rootMargin: '-56px 0px 0px 0px', threshold: 0 },
      )
      io.observe(g)
    }
    const schedule = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(bind)
    }
    const mo = new MutationObserver(schedule)
    mo.observe(view, { childList: true, subtree: true })
    // a film can change pair while you're on it
    const mp = new MutationObserver((recs) => {
      if (watched && recs.some((r) => r.target instanceof Element && r.target.matches('.film'))) paint(watched)
    })
    mp.observe(view, { attributes: true, subtree: true, attributeFilter: ['data-pal', 'style'] })
    const onClick = () => main.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' })
    label.addEventListener('click', onClick)
    window.addEventListener('resize', place)
    bind()
    return () => {
      cancelAnimationFrame(raf)
      io?.disconnect()
      mo.disconnect()
      mp.disconnect()
      label.removeEventListener('click', onClick)
      window.removeEventListener('resize', place)
    }
  }, [])

  return (
    <div className="minibar" aria-hidden="true" ref={barRef}>
      <button type="button" tabIndex={-1} ref={labelRef} />
    </div>
  )
}
