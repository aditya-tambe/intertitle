/**
 * Toast (spec §12.11): a boxed hairline strip (48 tall, surface) 16px above the
 * tab bar, label text plus an optional quiet action ("Undo"). Auto-hides after
 * 5s, paused while hovered or focused. Announced via a polite live region.
 * One toast at a time; a new one replaces the old — except `queue: true`
 * toasts (follow-ups such as "off the watchlist"), which wait their turn, and
 * step back into the queue when a direct toast (an Undo) needs the slot.
 *
 *   const toast = useToast()
 *   toast.show({ text: 'Removed from watchlist', action: { label: 'Undo', onClick: restore } })
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export interface ToastOptions {
  text: string
  action?: { label: string; onClick: () => void }
  /** ms, default 5000. */
  duration?: number
  /** Wait for the current toast instead of replacing it. */
  queue?: boolean
}

export interface ToastApi {
  show: (o: ToastOptions) => number
  dismiss: (id?: number) => void
}

const Ctx = createContext<ToastApi | null>(null)

interface Live extends ToastOptions {
  id: number
}

let seq = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ toast: Live | null; waiting: Live[] }>({ toast: null, waiting: [] })
  const [paused, setPaused] = useState(false)
  const [bare, setBare] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { toast } = state

  const dismiss = useCallback(
    (id?: number) =>
      setState((s) => {
        if (id != null && s.toast?.id !== id) return { ...s, waiting: s.waiting.filter((w) => w.id !== id) }
        if (!s.toast) return s
        const [next, ...rest] = s.waiting
        return { toast: next ?? null, waiting: rest }
      }),
    [],
  )
  const show = useCallback((o: ToastOptions) => {
    const id = ++seq
    const live: Live = { ...o, id }
    setState((s) => {
      if (!s.toast) return { toast: live, waiting: s.waiting }
      if (o.queue) return { ...s, waiting: [...s.waiting, live] }
      // A queued follow-up that's showing steps back and waits for the direct toast.
      return { toast: live, waiting: s.toast.queue ? [s.toast, ...s.waiting] : s.waiting }
    })
    // No tab bar on screen (pushed screens, onboarding): sit near the bottom edge.
    setBare(!document.querySelector('[data-tabbar="on"]'))
    setPaused(false)
    return id
  }, [])

  useEffect(() => {
    if (!toast || paused) return
    timer.current = setTimeout(() => dismiss(toast.id), toast.duration ?? 5000)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [toast, paused, dismiss])

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss])
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className={`toast-region${bare ? ' is-bare' : ''}`} aria-live="polite" aria-atomic="true">
        {toast && (
          <div
            key={toast.id}
            className="toast"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            <span className="type-label text-ink">{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                className="btn-quiet"
                onClick={() => {
                  toast.action!.onClick()
                  dismiss(toast.id)
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </Ctx.Provider>
  )
}

// oxlint-disable-next-line react/only-export-components -- hook paired with its provider
export function useToast(): ToastApi {
  const c = useContext(Ctx)
  if (!c) throw new Error('useToast needs <ToastProvider>')
  return c
}
