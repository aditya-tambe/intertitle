/**
 * The numeral roll (spec §10): the hero count rolls up in tabular figures over
 * --dur-roll with ease-out, only on first view per session (per `id`); later
 * changes roll from the old value (a new accession = one roll). Static under
 * reduced motion. The accessible text is always the final value.
 */
import { useEffect, useRef, useState } from 'react'

const seen = new Set<string>()

export function RollingNumeral({ value, id, className = '' }: { value: number; /** session key, e.g. "today-count" */ id: string; className?: string }) {
  const first = !seen.has(id)
  const [shown, setShown] = useState(first ? 0 : value)
  const from = useRef(first ? 0 : value)
  useEffect(() => {
    seen.add(id)
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = from.current
    from.current = value
    if (reduced || start === value) {
      setShown(value)
      return
    }
    const t0 = performance.now()
    const dur = 600
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur)
      setShown(Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, id])
  return (
    <span className={`tnum ${className}`}>
      <span aria-hidden="true">{shown}</span>
      <span className="vh">{value}</span>
    </span>
  )
}
