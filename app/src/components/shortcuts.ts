/**
 * Keyboard (mockup app.js): ⌘/Ctrl+K and '/' open search, 'L' opens log (this title, on a film page), 'g' then t/d/s/y/m jumps, '?' shows the
 * keys in a toast, Esc closes (menu → log → search). Pull-down-to-search on phone (#pull).
 */
import { useEffect, useRef } from 'react'
import { closeMenu } from '../look/menuStore'
import { overlayEscape, type OverlayApi } from '../look/overlay'
import { isMac, toast } from '../look/toastStore'
import { getLogTarget } from '../look/logTarget'

const JUMP: Record<string, string> = { t: '/', d: '/diary', s: '/shelf', y: '/stats', m: '/settings' }

/** When 'g' was pressed (ms). Screens with their own letter keys (the Today deck's 's') yield while a jump is pending. */
let gArmed = 0
export const jumpPending = () => gArmed > 0 && Date.now() - gArmed < 1000

export function useShortcuts(api: OverlayApi, navigate: (to: string) => void) {
  const ref = useRef({ api, navigate })
  ref.current = { api, navigate }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { api: o, navigate: go } = ref.current
      const tgt = e.target instanceof Element ? e.target : document.body
      const typing = tgt.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (o.current === 'search') document.getElementById('sx-q')?.focus()
        else o.openSearch()
        return
      }
      if (e.key === 'Escape') {
        if (closeMenu()) return
        if (o.current === 'log') {
          e.preventDefault()
          if (!overlayEscape()) o.close()
          return
        }
        if (o.current === 'search') {
          e.preventDefault()
          o.close()
        }
        return
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (o.current) return
      if (e.key === '/') {
        e.preventDefault()
        o.openSearch()
        return
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault()
        // on a film / show page, L logs that title (like the log ring's "log this")
        const t = getLogTarget()
        o.openLog(t ? { mediaKey: t } : {})
        return
      }
      if (e.key === '?') {
        toast(`${isMac ? '⌘K' : 'Ctrl K'} search · L log · G then T / D / S / Y to jump · esc closes`, { ms: 4200 })
        return
      }
      if (e.key === 'g') {
        gArmed = Date.now()
        return
      }
      if (gArmed && Date.now() - gArmed < 1000) {
        const to = JUMP[e.key]
        gArmed = 0
        if (to) {
          e.preventDefault()
          go(to)
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}

/** Pull the page down at the top to open search (phone only). */
export function usePullToSearch(openSearch: () => void) {
  const open = useRef(openSearch)
  open.current = openSearch
  useEffect(() => {
    const main = document.getElementById('main')
    const view = document.getElementById('view')
    const pull = document.getElementById('pull')
    if (!main || !view || !pull) return
    let pd: { y: number; x: number; dy: number } | null = null
    const reset = () => {
      pd = null
      pull.classList.remove('armed')
      pull.style.transition = view.style.transition = 'transform .5s cubic-bezier(.2,1.3,.32,1)'
      pull.style.transform = ''
      view.style.transform = ''
      setTimeout(() => {
        pull.style.transition = view.style.transition = ''
      }, 520)
    }
    const onStart = (e: TouchEvent) => {
      if (main.scrollTop > 0 || e.touches.length > 1 || innerWidth >= 1000) return
      if (e.target instanceof Element && e.target.closest('.car-track, .deck, .lg-stars, .stars-in, .swipe-row, input, textarea, [data-no-pull]')) return
      pd = { y: e.touches[0].clientY, x: e.touches[0].clientX, dy: 0 }
    }
    const onMove = (e: TouchEvent) => {
      if (!pd) return
      const dy = e.touches[0].clientY - pd.y
      const dx = e.touches[0].clientX - pd.x
      if (dy < 0 || Math.abs(dx) > Math.abs(dy)) {
        if (dy < -4) reset()
        return
      }
      pd.dy = dy
      const p = Math.min(1, dy / 110)
      pull.style.transform = `translate(-50%, ${-80 + p * 100}px) rotate(${(1 - p) * -8}deg)`
      pull.classList.toggle('armed', p >= 1)
      view.style.transform = `translateY(${Math.min(dy * 0.4, 70)}px)`
    }
    const onEnd = () => {
      if (!pd) return
      const go = pd.dy >= 110
      reset()
      if (go) open.current()
    }
    main.addEventListener('touchstart', onStart, { passive: true })
    main.addEventListener('touchmove', onMove, { passive: true })
    main.addEventListener('touchend', onEnd)
    main.addEventListener('touchcancel', reset)
    return () => {
      main.removeEventListener('touchstart', onStart)
      main.removeEventListener('touchmove', onMove)
      main.removeEventListener('touchend', onEnd)
      main.removeEventListener('touchcancel', reset)
    }
  }, [])
}
