/**
 * Segmented control (spec §12.2): a connected boxed strip, cells 32 visual /
 * 44 hit, the active cell inverted. Wraps onto a second row when narrow.
 * A radiogroup: arrow keys move the choice.
 */
import { useRef, type KeyboardEvent, type ReactNode } from 'react'

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  /** Accessible name when label isn't text. */
  ariaLabel?: string
}

export interface SegmentedProps<T extends string> {
  value: T
  options: SegmentedOption<T>[]
  onChange: (v: T) => void
  /** Accessible group name (required). */
  label: string
  className?: string
}

export function Segmented<T extends string>({ value, options, onChange, label, className = '' }: SegmentedProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent) => {
    const i = options.findIndex((o) => o.value === value)
    let n = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % options.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + options.length) % options.length
    else if (e.key === 'Home') n = 0
    else if (e.key === 'End') n = options.length - 1
    if (n < 0) return
    e.preventDefault()
    onChange(options[n].value)
    ref.current?.querySelectorAll<HTMLButtonElement>('button')[n]?.focus()
  }
  return (
    <div ref={ref} role="radiogroup" aria-label={label} className={`seg ${className}`} onKeyDown={onKeyDown}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} aria-label={o.ariaLabel} tabIndex={on ? 0 : -1} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
