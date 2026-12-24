/**
 * Stars: display (only the earned ones, like a ticket punch) and the half-star input (log.js wireStars).
 */
import { useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { RATING_QUIPS, STAR_PATH, ratingFromDigit, snapRating, starWords } from './starText'
import { haptic } from './motion'

export interface StarsProps {
  /** 0–5 in halves. Renders nothing for 0. */
  rating: number
  /** Size class: 'lg' (20px), 'xl' (30px), '40' (40px); default 12px. */
  size?: 'lg' | 'xl' | '40'
  className?: string
}

/** Display stars: `<span class="stars" role="img" aria-label="three stars">`. The svgs are hidden, or
 *  screen readers stop on each star as an unlabelled image inside the labelled one. */
export function Stars({ rating, size, className = '' }: StarsProps) {
  if (!rating) return null
  const full = Math.floor(rating)
  const half = rating % 1 >= 0.5
  const cls = ['stars', size ? `s-${size}` : '', className].filter(Boolean).join(' ')
  return (
    <span className={cls} role="img" aria-label={starWords(rating)}>
      {Array.from({ length: full }, (_, i) => (
        <svg viewBox="0 0 24 24" key={i} aria-hidden="true" focusable="false">
          <path d={STAR_PATH} />
        </svg>
      ))}
      {half ? (
        <svg viewBox="0 0 24 24" className="half" aria-hidden="true" focusable="false">
          <path d={STAR_PATH} style={{ clipPath: 'inset(0 50% 0 0)' }} />
        </svg>
      ) : null}
    </span>
  )
}

export interface StarsInputProps {
  /** 0–5 in halves (0 = no rating). */
  value: number
  onChange: (v: number) => void
  /** id for the slider (the log sheet uses "lg-stars"). */
  id?: string
  className?: string
  /** Accessible name. Default "Rating, drag or use arrow keys". */
  label?: string
  /** Keys 1–5 / 0 / − on the slider itself (default true). The log sheet also listens on the document. */
  digitKeys?: boolean
  style?: CSSProperties
}

const valText = (r: number) => (r ? `${starWords(r)} — ${RATING_QUIPS[r]}` : 'no rating yet')

/**
 * The half-star slider: drag or tap across five stars (tapping the rating you already have clears it), arrows ±½,
 * Home/End, digits 1–5 (the same digit again gives the half). Markup: .lg-stars > .lst (--f fill 0..1) > svg .o/.f.
 */
export function StarsInput({ value, onChange, id, className = '', label = 'Rating, drag or use arrow keys', digitKeys = true, style }: StarsInputProps) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; start: number; first: number; moved: boolean } | null>(null)
  const set = (v: number) => {
    const n = snapRating(v)
    if (n === value) return
    haptic(n === 5 ? [6, 24, 10] : 5)
    onChange(n)
  }
  const valAt = (x: number) => {
    const r = ref.current!.getBoundingClientRect()
    const rel = Math.max(0, Math.min(1, (x - r.left) / r.width)) * 5
    return Math.max(0.5, Math.ceil(rel * 2) / 2)
  }
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const m: Record<string, number> = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }
    if (e.key in m) {
      e.preventDefault()
      e.stopPropagation()
      set(value + m[e.key])
    } else if (e.key === 'Home') {
      e.preventDefault()
      set(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      set(5)
    } else if (digitKeys && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const c = e.nativeEvent.code
      if (/^(Digit|Numpad)[0-5]$/.test(c)) {
        e.preventDefault()
        e.stopPropagation()
        set(ratingFromDigit(value, Number(c.slice(-1))))
      } else if (c === 'Minus' || c === 'NumpadSubtract') {
        e.preventDefault()
        e.stopPropagation()
        set(value - 0.5)
      }
    }
  }
  return (
    <div
      ref={ref}
      className={`lg-stars${value === 5 ? ' five' : ''}${className ? ` ${className}` : ''}`}
      id={id}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={value}
      aria-valuetext={valText(value)}
      style={style}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        try {
          ref.current?.setPointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
        const v = valAt(e.clientX)
        drag.current = { id: e.pointerId, start: value, first: v, moved: false }
        set(v)
        ref.current?.focus({ preventScroll: true })
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || e.pointerId !== d.id) return
        const v = valAt(e.clientX)
        if (v !== d.first) d.moved = true
        set(v)
      }}
      onPointerUp={(e) => {
        const d = drag.current
        if (!d || e.pointerId !== d.id) return
        // tapping the rating you already have clears it
        if (!d.moved && d.first === d.start) onChange(0)
        drag.current = null
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
      onKeyDown={onKeyDown}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <span className="lst" data-i={i} style={{ ['--f' as string]: Math.max(0, Math.min(1, value - i)) }} key={i}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path className="o" d={STAR_PATH} />
            <path className="f" d={STAR_PATH} />
          </svg>
        </span>
      ))}
    </div>
  )
}
