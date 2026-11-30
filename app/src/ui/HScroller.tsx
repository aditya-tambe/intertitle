/**
 * A sideways scroller (spec §14): when it overflows it becomes a named
 * role=region, focusable when it holds nothing focusable, with a right-edge
 * fade until the end is reached.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'

export function HScroller({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  const [end, setEnd] = useState(false)
  const [focusableInside, setFocusableInside] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => {
      setOverflow(el.scrollWidth > el.clientWidth + 1)
      setEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2)
      setFocusableInside(!!el.querySelector('a, button, [tabindex]'))
    }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    el.addEventListener('scroll', check, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', check)
    }
  }, [])
  return (
    <div
      ref={ref}
      className={`hscroll${end || !overflow ? ' is-end' : ''} ${className}`}
      {...(overflow ? { role: 'region', 'aria-label': `${label}, scrolls sideways`, tabIndex: focusableInside ? undefined : 0 } : {})}
    >
      {children}
    </div>
  )
}
