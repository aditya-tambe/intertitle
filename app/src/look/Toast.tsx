/**
 * <ToastHost/>: the one #toast element (core.js toast, ported). Render it once inside the router; call toast()
 * from look/toast.ts anywhere. The element's show/paused/nudge/dragging classes and the timers are driven
 * imperatively (as in the mockup); React only renders the text and the buttons.
 */
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { Link } from 'react-router'
import { animOK, announce } from './motion'
import { isMac, registerToastHide, subscribeToast, toastSnapshot } from './toastStore'

export function ToastHost() {
  const msg = useSyncExternalStore(subscribeToast, toastSnapshot, toastSnapshot)
  const ref = useRef<HTMLDivElement>(null)
  const TS = useRef({ timer: 0, hideT: 0, remain: 0, started: 0, paused: false, undo: null as null | (() => void) })

  // the imperative half: timers, pause, hide, fling; wired once
  const api = useRef<{ run: () => void; hide: () => void; pause: () => void; resume: () => void } | null>(null)
  useEffect(() => {
    const t = ref.current
    if (!t) return
    const S = TS.current
    const run = () => {
      clearTimeout(S.timer)
      S.started = performance.now()
      S.timer = window.setTimeout(hide, S.remain)
    }
    const pause = () => {
      if (S.paused || !t.classList.contains('show')) return
      S.paused = true
      clearTimeout(S.timer)
      S.remain = Math.max(600, S.remain - (performance.now() - S.started))
      t.classList.add('paused')
    }
    const resume = () => {
      if (!S.paused) return
      S.paused = false
      t.classList.remove('paused')
      if (t.classList.contains('show')) run()
    }
    function hide() {
      clearTimeout(S.timer)
      S.undo = null
      S.paused = false
      if (t && t.contains(document.activeElement)) document.getElementById('main')?.focus({ preventScroll: true })
      t!.classList.remove('show', 'paused', 'nudge')
      t!.setAttribute('inert', '')
    }
    api.current = { run, hide, pause, resume }
    registerToastHide(hide)

    let drag: { x: number; y: number; dx: number; dy: number; id: number; moved: boolean; samples: [number, number][] } | null = null
    let dragJustEnded = false
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') pause()
    }
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !t.contains(document.activeElement) && !drag) resume()
    }
    const onFocusOut = (e: FocusEvent) => {
      if (!t.contains(e.relatedTarget as Node | null) && !t.matches(':hover')) resume()
    }
    const onClickCapture = (e: MouseEvent) => {
      if (dragJustEnded) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const onDown = (e: PointerEvent) => {
      if (!t.classList.contains('show') || (e.pointerType === 'mouse' && e.button !== 0)) return
      drag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, id: e.pointerId, moved: false, samples: [[performance.now(), e.clientX]] }
    }
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      drag.dx = e.clientX - drag.x
      drag.dy = e.clientY - drag.y
      drag.samples.push([performance.now(), e.clientX])
      if (drag.samples.length > 5) drag.samples.shift()
      if (!drag.moved && Math.hypot(drag.dx, drag.dy) > 8) {
        drag.moved = true
        try {
          t.setPointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
        t.classList.add('dragging')
        pause()
      }
      if (drag.moved) t.style.transform = `translate(calc(-50% + ${drag.dx}px), ${Math.max(0, drag.dy)}px) rotate(${(drag.dx / 28).toFixed(2)}deg)`
    }
    const onEnd = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return
      const g = drag
      drag = null
      if (!g.moved) return
      dragJustEnded = true
      setTimeout(() => {
        dragJustEnded = false
      }, 60)
      t.classList.remove('dragging')
      const [t0, x0] = g.samples[0]
      const [t1, x1] = g.samples[g.samples.length - 1]
      const vx = (x1 - x0) / Math.max(1, t1 - t0)
      const side = Math.abs(g.dx) > 60 || Math.abs(vx) > 0.5
      const down = g.dy > 40 && g.dy > Math.abs(g.dx) * 1.5
      if (side || down) {
        const s = Math.sign(g.dx || vx) || 1
        t.style.transition = 'transform .22s cubic-bezier(.4,0,1,1), opacity .22s'
        t.style.transform = down && !side ? 'translate(-50%, 140px)' : `translate(calc(-50% + ${s * (innerWidth * 0.8)}px), ${Math.max(0, g.dy)}px) rotate(${s * 14}deg)`
        t.style.opacity = '0'
        setTimeout(() => {
          hide()
          t.style.transition = 'none'
          t.style.transform = ''
          t.style.opacity = ''
          void t.offsetWidth
          t.style.transition = ''
        }, 220)
      } else {
        t.style.transform = '' // the base transition springs it home
        resume()
      }
    }
    // ⌘Z / Ctrl+Z undoes whatever the visible toast offers (never while typing; no bare Z)
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return
      const tgt = e.target instanceof Element ? e.target : document.body
      if (tgt.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return
      const u = t.classList.contains('show') ? t.querySelector<HTMLButtonElement>('.toast-undo') : null
      if (!u) return
      e.preventDefault()
      u.click()
    }
    t.addEventListener('pointerenter', onEnter)
    t.addEventListener('pointerleave', onLeave)
    t.addEventListener('focusin', pause)
    t.addEventListener('focusout', onFocusOut)
    t.addEventListener('click', onClickCapture, true)
    t.addEventListener('pointerdown', onDown)
    t.addEventListener('pointermove', onMove)
    t.addEventListener('pointerup', onEnd)
    t.addEventListener('pointercancel', onEnd)
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(S.timer)
      registerToastHide(null)
      t.removeEventListener('pointerenter', onEnter)
      t.removeEventListener('pointerleave', onLeave)
      t.removeEventListener('focusin', pause)
      t.removeEventListener('focusout', onFocusOut)
      t.removeEventListener('click', onClickCapture, true)
      t.removeEventListener('pointerdown', onDown)
      t.removeEventListener('pointermove', onMove)
      t.removeEventListener('pointerup', onEnd)
      t.removeEventListener('pointercancel', onEnd)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  // a new message: show (or nudge, when one is already up), restart the bar, speak it
  useLayoutEffect(() => {
    const t = ref.current
    const S = TS.current
    if (!t || !msg || !api.current) return
    const replacing = t.classList.contains('show')
    clearTimeout(S.hideT)
    S.undo = msg.opts.undo ?? null
    const ms = msg.opts.ms ?? (msg.opts.undo ? 8000 : 3200)
    S.remain = ms
    S.paused = false
    t.classList.remove('paused', 'dragging')
    t.style.setProperty('--toast-ms', `${ms}ms`)
    const bar = t.querySelector<HTMLElement>('.toast-bar')
    if (bar) {
      bar.style.animation = 'none'
      void bar.offsetWidth
      bar.style.animation = ''
    }
    t.removeAttribute('inert')
    if (replacing) {
      if (animOK()) {
        t.classList.remove('nudge')
        void t.offsetWidth
        t.classList.add('nudge')
      }
    } else {
      t.style.transform = ''
      t.style.opacity = ''
      t.classList.add('show')
    }
    announce(msg.opts.speak || msg.msg)
    api.current.run()
  }, [msg])

  const hide = () => api.current?.hide()
  const opts = msg?.opts ?? {}
  return (
    <div className="toast" id="toast" ref={ref} {...{ inert: true }}>
      <span className="toast-msg" aria-hidden="true">
        {msg?.msg}
      </span>
      <span className="toast-acts">
        {opts.action ? (
          opts.action.href ? (
            <Link className="toast-act" to={opts.action.href} onClick={hide}>
              {opts.action.label}
            </Link>
          ) : (
            <button
              className="toast-act"
              type="button"
              onClick={() => {
                const fn = opts.action?.onClick
                hide()
                fn?.()
              }}
            >
              {opts.action.label}
            </button>
          )
        ) : null}
        {opts.undo ? (
          <button
            className="toast-undo"
            type="button"
            onClick={() => {
              const fn = TS.current.undo
              hide()
              fn?.()
            }}
          >
            undo
            <kbd className="toast-kbd" aria-hidden="true">
              {isMac ? '⌘Z' : 'Ctrl Z'}
            </kbd>
          </button>
        ) : null}
      </span>
      <i className="toast-bar" aria-hidden="true" />
    </div>
  )
}
