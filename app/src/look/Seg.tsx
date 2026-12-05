/**
 * <Seg>: a segmented control with the sliding pill (`.seg.has-pill` + `.seg-pill`, motion.css).
 *   <Seg label="Sort" value={sort} onChange={setSort} options={[{ value: 'date', label: 'date' }, …]} />
 * Buttons carry aria-pressed, as in the mockup.
 */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { PILLS_EVENT, placePill } from './pills'

export interface SegOption<V extends string> {
  value: V
  label: string
  /** Accessible name if the label is terse. */
  aria?: string
}
export interface SegProps<V extends string> {
  options: readonly SegOption<V>[]
  value: V
  onChange: (v: V) => void
  /** Group name for assistive tech. */
  label: string
  className?: string
}

export function Seg<V extends string>({ options, value, onChange, label, className = '' }: SegProps<V>) {
  const ref = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const place = () => placePill(pill.current, ref.current?.querySelector<HTMLElement>('button[aria-pressed="true"]') ?? null)
  useLayoutEffect(place, [value, options])
  useEffect(() => {
    const on = () => place()
    document.addEventListener(PILLS_EVENT, on)
    return () => document.removeEventListener(PILLS_EVENT, on)
  })
  return (
    <div className={`seg has-pill${className ? ` ${className}` : ''}`} role="group" aria-label={label} ref={ref}>
      <span className="seg-pill" aria-hidden="true" ref={pill} />
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={o.value === value} aria-label={o.aria} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
