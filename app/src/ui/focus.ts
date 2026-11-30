/** Modal plumbing shared by Sheet and Dialog: focus trap, focus return, scroll lock. */
import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

export function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('inert') && el.offsetParent !== null)
}

let locks = 0
/** Lock page scroll while any modal is open (ref-counted). */
export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    if (locks++ === 0) document.documentElement.style.overflow = 'hidden'
    return () => {
      if (--locks === 0) document.documentElement.style.overflow = ''
    }
  }, [active])
}

type Trap = { root: HTMLElement; esc: RefObject<(() => void) | undefined> }
/** Active traps, innermost (most recently opened) last. */
const traps: Trap[] = []

/**
 * Esc is handled once, on document, in the bubble phase. Sheets and dialogs are
 * portalled into document.body, where React 19 dispatches their synthetic
 * events, so by the time the native event reaches document every React
 * onKeyDown inside (an open tag listbox, a star preview) has run and may have
 * called preventDefault to keep Esc for itself.
 */
function onDocumentKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented || !traps.length) return
  const target = e.target instanceof Node ? e.target : null
  // The trap that owns the focused element; otherwise the innermost one.
  let trap = traps[traps.length - 1]
  if (target) {
    for (let i = traps.length - 1; i >= 0; i--) {
      if (traps[i].root.contains(target)) {
        trap = traps[i]
        break
      }
    }
  }
  const fn = trap.esc.current
  if (!fn) return
  e.preventDefault()
  fn()
}

/**
 * Trap Tab inside `ref` while active; Esc calls onEscape unless an inner
 * control already claimed it with preventDefault. On activation focus moves to
 * [data-autofocus] (or the container); on deactivation focus returns to
 * whatever had it before (or `returnTo`).
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean, onEscape?: () => void, returnTo?: HTMLElement | null) {
  const esc = useRef(onEscape)
  useEffect(() => {
    esc.current = onEscape
  }, [onEscape])
  useEffect(() => {
    if (!active) return
    const root = ref.current
    if (!root) return
    const previous = returnTo ?? (document.activeElement as HTMLElement | null)
    const first = root.querySelector<HTMLElement>('[data-autofocus]')
    ;(first ?? root).focus({ preventScroll: true })
    const trap: Trap = { root, esc }
    traps.push(trap)
    if (traps.length === 1) document.addEventListener('keydown', onDocumentKey)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const list = focusables(root)
      if (!list.length) {
        e.preventDefault()
        root.focus()
        return
      }
      const firstEl = list[0]
      const lastEl = list[list.length - 1]
      const cur = document.activeElement
      if (e.shiftKey && (cur === firstEl || cur === root)) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && cur === lastEl) {
        e.preventDefault()
        firstEl.focus()
      }
    }
    root.addEventListener('keydown', onKey)
    return () => {
      root.removeEventListener('keydown', onKey)
      const i = traps.indexOf(trap)
      if (i >= 0) traps.splice(i, 1)
      if (!traps.length) document.removeEventListener('keydown', onDocumentKey)
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true })
    }
    // returnTo is read once at activation on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ref])
}
