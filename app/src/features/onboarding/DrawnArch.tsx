/**
 * The Arch, drawn (spec §4.3 + §10 "Arch draw: on first launch only,
 * stroke-dashoffset animates over 900ms with in-out").
 *
 * The same portal as ui/Arch (a semicircle whose diameter is the frame width,
 * then straight legs; 1px `--arch-stroke`, no fill), but as an SVG path sized
 * to the box so it can be drawn. Under reduced motion `--dur-arch` is 0, so it
 * simply appears.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** Draw once per page load (onboarding is the first launch). */
let drawnThisLoad = false

/** The baseline under the legs, overhanging each by 6px (like the app's .arch::after). */
// oxlint-disable-next-line react/only-export-components -- pure geometry
export function basePath(w: number, h: number): string {
  return `M-6 ${h - 0.5}H${w + 6}`
}

/** The portal outline for a w×h box (half-pixel inset so the 1px line is crisp). */
// oxlint-disable-next-line react/only-export-components -- pure geometry, unit-tested
export function archPath(w: number, h: number): string {
  const s = 0.5
  const r = Math.max(0, w / 2 - s)
  const spring = Math.min(h, w / 2)
  return `M${s} ${h}V${spring}A${r} ${r} 0 0 1 ${w - s} ${spring}V${h}`
}

export function DrawnArch({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ w: number; h: number } | null>(null)
  const [draw] = useState(() => !drawnThisLoad)

  useLayoutEffect(() => {
    drawnThisLoad = true
  }, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setBox((b) => (b && b.w === el.offsetWidth && b.h === el.offsetHeight ? b : { w: el.offsetWidth, h: el.offsetHeight }))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={ref} className={`ob-arch ${className}`}>
      {box && box.w > 0 && (
        <svg className="ob-arch-line" width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`} aria-hidden="true" focusable="false">
          <path d={archPath(box.w, box.h)} pathLength={1} className={draw ? 'is-drawing' : undefined} />
          <path d={basePath(box.w, box.h)} className={`ob-arch-base${draw ? ' is-drawing' : ''}`} />
        </svg>
      )}
      <div className="ob-arch-body">{children}</div>
    </div>
  )
}
