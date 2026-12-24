/**
 * Diary swipe rows (mockup diary.js mount): one set of delegated pointer listeners on the page.
 * Drag a row right past 90px to toggle love; left past 60px to reveal edit / delete (the row stays open until
 * another row is touched or anything else is clicked). The ⋯ button opens the row menu; the revealed buttons
 * carry data-act. Rows are `.swipe-row[data-uid] > .sr-top` (the moving face) over `.sr-under`.
 * Transforms and the open/armed classes are set on the DOM directly: React never owns those.
 */
import { useEffect, type RefObject } from 'react'
import { SPRING, animOK } from '../../look/motion'

export interface SwipeHandlers {
  like: (id: string, li: HTMLElement) => void
  edit: (id: string) => void
  del: (id: string, li: HTMLElement) => void
  menu: (id: string, anchor: HTMLElement) => void
  /** A click on [data-jump] (month index). */
  jump?: (target: string) => void
  /** A click on a run row's [data-runtoggle]: open or fold the binge's episode rows. */
  toggle?: (id: string, li: HTMLElement) => void
}

const OPEN_X = -150
const NUDGE_KEY = 'intertitle-swipe-nudged'

function snap(top: HTMLElement, x: number) {
  const from = top.style.transform || 'translateX(0px)'
  top.style.transform = x ? `translateX(${x}px)` : ''
  if (animOK() && top.animate) top.animate([{ transform: from }, { transform: `translateX(${x}px)` }], { duration: 520, easing: SPRING })
}

function setActsFocusable(li: Element, on: boolean) {
  li.querySelectorAll<HTMLButtonElement>('.sr-acts button').forEach((b) => {
    b.tabIndex = on ? 0 : -1
  })
  li.querySelector('.sr-under')?.setAttribute('aria-hidden', on ? 'false' : 'true')
}

export function useSwipeRows(root: RefObject<HTMLElement | null>, h: SwipeHandlers) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    let open: HTMLElement | null = null
    let suppress = false
    let drag: { top: HTMLElement; li: HTMLElement; id: number; sx: number; sy: number; base: number; lock: 'x' | 'y' | null; dx: number } | null = null

    const closeOpen = (except?: HTMLElement) => {
      if (open && open !== except) {
        snap(open, 0)
        open.parentElement?.classList.remove('open')
        if (open.parentElement) setActsFocusable(open.parentElement, false)
        open = null
      }
    }

    const onDown = (e: PointerEvent) => {
      const t = e.target instanceof Element ? e.target : null
      const top = t?.closest<HTMLElement>('.sr-top')
      // a run row's whole face is its open/fold button, so that one still swipes
      if (!top || !el.contains(top) || e.button !== 0 || t?.closest('button:not([data-runtoggle])')) return
      const li = top.parentElement as HTMLElement
      drag = { top, li, id: e.pointerId, sx: e.clientX, sy: e.clientY, base: li.classList.contains('open') ? OPEN_X : 0, lock: null, dx: 0 }
    }
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const dx = e.clientX - drag.sx
      const dy = e.clientY - drag.sy
      if (!drag.lock) {
        if (Math.hypot(dx, dy) < 8) return
        drag.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'
        if (drag.lock === 'x') {
          closeOpen(drag.top)
          try {
            drag.top.setPointerCapture(e.pointerId)
          } catch {
            /* the pointer may already be gone */
          }
          drag.li.classList.add('swiping')
        }
      }
      if (drag.lock !== 'x') return
      let x = drag.base + dx
      if (x > 120) x = 120 + (x - 120) * 0.3
      if (x < -190) x = -190 + (x + 190) * 0.3
      drag.dx = x
      drag.top.style.transform = `translateX(${x}px)`
      drag.li.style.setProperty('--sw', x.toFixed(1))
      drag.li.classList.toggle('arm-like', x > 90)
      drag.li.classList.toggle('arm-acts', x < -60)
    }
    const onEnd = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const d = drag
      drag = null
      if (d.lock !== 'x') return
      d.li.classList.remove('swiping', 'arm-like', 'arm-acts')
      d.li.style.removeProperty('--sw')
      suppress = true
      setTimeout(() => {
        suppress = false
      }, 0)
      const uid = d.li.dataset.uid ?? ''
      if (d.dx > 90) {
        snap(d.top, 0)
        d.li.classList.remove('open')
        h.like(uid, d.li)
        return
      }
      if (d.dx < -60) {
        snap(d.top, OPEN_X)
        d.li.classList.add('open')
        open = d.top
        setActsFocusable(d.li, true)
        return
      }
      snap(d.top, 0)
      d.li.classList.remove('open')
      setActsFocusable(d.li, false)
    }
    const onClick = (e: MouseEvent) => {
      if (suppress) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      const t = e.target instanceof Element ? e.target : null
      if (!t) return
      const jump = t.closest<HTMLElement>('[data-jump]')
      if (jump && h.jump) {
        e.preventDefault()
        h.jump(jump.dataset.jump ?? '')
        return
      }
      const tog = t.closest<HTMLElement>('[data-runtoggle]')
      const togLi = tog?.closest<HTMLElement>('.swipe-row')
      if (tog && togLi && h.toggle) {
        e.preventDefault()
        if (open) {
          // a tap on an open (swiped) row closes it first, like anywhere else
          const wasThis = togLi.classList.contains('open')
          closeOpen()
          if (wasThis) return
        }
        h.toggle(togLi.dataset.uid ?? '', togLi)
        return
      }
      const act = t.closest<HTMLElement>('[data-act]')
      if (act) {
        const li = act.closest<HTMLElement>('.swipe-row')
        if (!li) return
        e.preventDefault()
        const uid = li.dataset.uid ?? ''
        closeOpen()
        if (act.dataset.act === 'edit') h.edit(uid)
        else h.del(uid, li)
        return
      }
      const m = t.closest<HTMLElement>('[data-rowmenu]')
      if (m) {
        const li = m.closest<HTMLElement>('.swipe-row')
        if (li) {
          e.preventDefault()
          h.menu(li.dataset.uid ?? '', m)
        }
        return
      }
      if (open && !t.closest('.swipe-row.open')) {
        e.preventDefault()
        closeOpen()
      }
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onEnd)
    el.addEventListener('pointercancel', onEnd)
    el.addEventListener('click', onClick, true)
    // teach the swipe once by showing it, instead of a printed "swipe right to love, left to edit" (AUDIT-PLAN D11):
    // on a touch screen, the first row slides open a little and back, the first time the diary has rows
    let nudgeT = 0
    try {
      if (!localStorage.getItem(NUDGE_KEY) && matchMedia('(hover: none)').matches && animOK()) {
        nudgeT = window.setTimeout(() => {
          const top = el.querySelector<HTMLElement>('.swipe-row .sr-top')
          if (!top || top.getBoundingClientRect().bottom > innerHeight || !top.animate) return
          localStorage.setItem(NUDGE_KEY, '1')
          top.animate(
            [{ transform: 'translateX(0)' }, { transform: 'translateX(-72px)', offset: 0.35 }, { transform: 'translateX(-72px)', offset: 0.6 }, { transform: 'translateX(0)' }],
            { duration: 1300, easing: 'cubic-bezier(.3, .7, .2, 1)' },
          )
        }, 1200)
      }
    } catch {
      /* storage blocked: no nudge */
    }
    return () => {
      clearTimeout(nudgeT)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onEnd)
      el.removeEventListener('pointercancel', onEnd)
      el.removeEventListener('click', onClick, true)
    }
    // handlers are stable (useStable) by contract
  }, [root, h])
}
