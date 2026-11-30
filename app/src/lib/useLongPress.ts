/**
 * Long-press (450ms, with an 8ms haptic where supported) and right-click both
 * fire `onLongPress` (spec §12.4). Spread the returned handlers on the target.
 * A click that ends a long-press is swallowed, so a cover doesn't also navigate.
 */
import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

export interface LongPressHandlers {
  onPointerDown: (e: PointerEvent) => void
  onPointerMove: (e: PointerEvent) => void
  onPointerUp: () => void
  onPointerCancel: () => void
  onPointerLeave: () => void
  onContextMenu: (e: MouseEvent) => void
  onClickCapture: (e: MouseEvent) => void
}

export function useLongPress(onLongPress: (() => void) | undefined, ms = 450): LongPressHandlers {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const start = useRef<[number, number] | null>(null)
  const fired = useRef(false)
  const cb = useRef(onLongPress)
  useEffect(() => {
    cb.current = onLongPress
  }, [onLongPress])

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    start.current = null
  }, [])

  useEffect(() => cancel, [cancel])

  return {
    onPointerDown: (e) => {
      if (!cb.current || (e.pointerType === 'mouse' && e.button !== 0)) return
      fired.current = false
      start.current = [e.clientX, e.clientY]
      timer.current = setTimeout(() => {
        fired.current = true
        try {
          navigator.vibrate?.(8)
        } catch {
          /* no haptics */
        }
        cb.current?.()
      }, ms)
    },
    onPointerMove: (e) => {
      if (start.current && Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) > 8) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (e) => {
      if (!cb.current) return
      e.preventDefault()
      // A touch long-press may already have fired; don't fire twice.
      const already = fired.current
      cancel()
      if (!already) cb.current()
    },
    onClickCapture: (e) => {
      if (fired.current) {
        fired.current = false
        e.preventDefault()
        e.stopPropagation()
      }
    },
  }
}
