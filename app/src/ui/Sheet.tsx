/**
 * Bottom sheet (spec §12.5 container): surface, sheet radius, lift, grabber;
 * rises in --dur-sheet, dismisses in --dur-sheet-out (opacity-only under
 * reduced motion). At ≥1120px it becomes a centred dialog (max 560).
 * role=dialog + aria-modal, focus trapped, focus returns to the opener,
 * Esc / scrim tap / swipe-down on the grabber close it.
 */
import { useEffect, useId, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './IconButton'
import { useBodyScrollLock, useFocusTrap } from './focus'

export interface SheetProps {
  open: boolean
  onClose: () => void
  /** Visible heading in the sheet bar, with a Close button. Omit when the content renders its own bar. */
  title?: string
  /** id of a heading inside `children` (used when there's no `title`). */
  labelledBy?: string
  ariaLabel?: string
  children: ReactNode
  /** Pinned footer (above the safe area). */
  footer?: ReactNode
  /** Always at max height (search-first log sheet). */
  tall?: boolean
  /** Scrim tap and swipe-down close (default true). Esc and Close always work. */
  dismissible?: boolean
  /** Focus goes back here on close (default: whatever had focus on open). */
  returnFocusTo?: HTMLElement | null
  /** Called once the exit animation has finished and the sheet unmounted. */
  onExited?: () => void
  /** The scrolling body element, e.g. to scroll to top. */
  bodyRef?: RefObject<HTMLDivElement | null>
  className?: string
}

export function Sheet({ open, onClose, title, labelledBy, ariaLabel, children, footer, tall, dismissible = true, returnFocusTo, onExited, bodyRef, className = '' }: SheetProps) {
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  if (open && (!mounted || closing)) {
    // re-opened (or opened) during render: show immediately
    setMounted(true)
    setClosing(false)
  }
  if (!open && mounted && !closing) setClosing(true)

  const ref = useRef<HTMLDivElement>(null)
  const headingId = useId()
  const exited = useRef(onExited)
  useEffect(() => {
    exited.current = onExited
  }, [onExited])

  useBodyScrollLock(mounted)
  useFocusTrap(ref, mounted && !closing, onClose, returnFocusTo)

  // Unmount after the exit animation (with a timeout fallback).
  useEffect(() => {
    if (!closing) return
    const t = setTimeout(() => {
      setMounted(false)
      setClosing(false)
      exited.current?.()
    }, 320)
    return () => clearTimeout(t)
  }, [closing])

  // Swipe-down to dismiss on the grabber / bar.
  const drag = useRef<{ y: number; id: number } | null>(null)
  const onDown = (e: RPointerEvent) => {
    if (!dismissible || (e.target as HTMLElement).closest('button, a, input, textarea, select')) return
    drag.current = { y: e.clientY, id: e.pointerId }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: RPointerEvent) => {
    if (!drag.current || !ref.current) return
    const dy = Math.max(0, e.clientY - drag.current.y)
    ref.current.style.transform = `translateY(${dy}px)`
  }
  const onUp = (e: RPointerEvent) => {
    if (!drag.current || !ref.current) return
    const dy = e.clientY - drag.current.y
    drag.current = null
    ref.current.style.transform = ''
    if (dy > 80) onClose()
  }

  if (!mounted) return null
  return createPortal(
    <>
      <div className={`scrim${closing ? ' is-out' : ''}`} aria-hidden="true" onClick={dismissible ? onClose : undefined} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? headingId : labelledBy}
        aria-label={!title && !labelledBy ? ariaLabel : undefined}
        tabIndex={-1}
        className={`sheet${tall ? ' is-tall' : ''}${closing ? ' is-out' : ''} ${className}`}
      >
        <div className="grab-zone" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="grab" aria-hidden="true" />
          {title && (
            <div className="sh-bar">
              <h2 id={headingId} className="type-sheet-head text-ink">
                {title}
              </h2>
              <IconButton label="Close" icon="close" size={20} onClick={onClose} />
            </div>
          )}
        </div>
        <div className="sh-body" ref={bodyRef}>
          {children}
        </div>
        {footer && <div className="sh-foot">{footer}</div>}
      </div>
    </>,
    document.body,
  )
}
