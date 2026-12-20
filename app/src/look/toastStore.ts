/**
 * The one toast (core.js toast): call toast() from anywhere. <ToastHost/> (rendered by the app shell) shows it.
 *   toast('on the list.')
 *   toast('logged.', { undo: () => restore(), action: { label: 'see it →', href: '/diary?uid=…' }, logged: true })
 * Undo: the button, or ⌘Z / Ctrl+Z while the toast is up (never while typing). Hover/focus pauses the
 * draining bar; fling sideways (or swipe down) to dismiss. Every toast is spoken through the #live region.
 */
import { animOK } from './motion'

export interface ToastAction {
  label: string
  /** An in-app path ("/diary?uid=…"): rendered as a router link. */
  href?: string
  /** Or a handler (e.g. "reload" for an app update). */
  onClick?: () => void
}
export interface ToastOptions {
  /** Shows an "undo" button (and ⌘Z). Called once if the reader undoes. */
  undo?: () => void
  /** A secondary action ("see it →"). The toast hides when it's used. */
  action?: ToastAction
  /** How long it stays up. Default 3200ms, 8000ms with undo. */
  ms?: number
  /** What the screen reader hears, if different from the text. */
  speak?: string
  /** Something was just logged: the log ring whirls once. */
  logged?: boolean
}
export interface ToastMessage {
  n: number
  msg: string
  opts: ToastOptions
}

let current: ToastMessage | null = null
let seq = 0
const listeners = new Set<() => void>()
export const toastSnapshot = () => current
export function subscribeToast(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** Show a toast (replacing any toast on screen). */
export function toast(msg: string, opts: ToastOptions = {}) {
  current = { n: ++seq, msg, opts }
  listeners.forEach((l) => l())
  if (opts.logged) ringSpin()
}

/* the host registers how to hide (it owns the element and the timers) */
let hideImpl: (() => void) | null = null
export const registerToastHide = (fn: (() => void) | null) => {
  hideImpl = fn
}
/** Hide the toast now. */
export function hideToast() {
  hideImpl?.()
}

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '')

/** The diary tab takes the new entry: its icon jumps and a dot lands on it (AUDIT-PLAN D20). */
function diaryGot() {
  const t = document.querySelector<HTMLElement & { _gotT?: number }>('.tabbar .tab[data-tab="diary"]')
  if (!t) return
  t.classList.remove('got')
  void t.offsetWidth
  t.classList.add('got')
  clearTimeout(t._gotT)
  t._gotT = window.setTimeout(() => t.classList.remove('got'), 1400)
}

/** The log ring whirls once when something gets logged, and the diary tab catches it. */
export function ringSpin() {
  const b = document.querySelector<HTMLElement & { _burstT?: number }>('.logbtn')
  if (!b || !animOK()) return
  diaryGot()
  b.classList.remove('burst')
  void b.offsetWidth
  b.classList.add('burst')
  clearTimeout(b._burstT)
  const off = () => {
    b.classList.remove('burst')
    clearTimeout(b._burstT)
  }
  b.addEventListener('animationend', function h(e) {
    if ((e as AnimationEvent).animationName === 'ringburst') {
      b.removeEventListener('animationend', h)
      off()
    }
  })
  b._burstT = window.setTimeout(off, 1500)
}
