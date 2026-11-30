/**
 * Stars (spec §12.10): one drawn star with blunted, slightly concave sides,
 * 1px outline; filled = ink 85% inside an ink line; half = the same glyph
 * clipped on its vertical axis. Sizes 14 (lists), 20 (detail), 28 (sheet).
 *
 * Without onChange it's a display (role=img). With onChange it's the half-star
 * input: tap the left/right half of a star, drag to scrub, arrow keys / Home /
 * End preview, Enter or Space commits. Only the active star takes the accent,
 * and only while scrubbing.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ratingAtFraction, ratingLabel, ratingText, starStates, type StarState } from '../lib/rating'

/** 10-point star path on a 24 grid (port of core.js STAR_D). */
// oxlint-disable-next-line react/only-export-components -- the star outline is part of the kit (ui/index.ts) for non-React SVG uses
export const STAR_PATH = (() => {
  const pts: [number, number][] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 4.4 : 10
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push([12 + r * Math.cos(a), 12.6 + r * Math.sin(a)])
  }
  return 'M' + pts.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join('L') + 'Z'
})()

export function Star({ state, size = 14, active = false }: { state: StarState; size?: number; active?: boolean }) {
  return (
    <svg className={`star ${state}${active ? ' is-active' : ''}`} viewBox="0 0 24 24" style={{ ['--ss' as string]: `${size}px` }} aria-hidden="true" focusable="false">
      <path className="se" d={STAR_PATH} />
      <path className="sf" d={STAR_PATH} />
    </svg>
  )
}

export interface StarsProps {
  /** 1–10 (half stars) or null. */
  value: number | null
  size?: 14 | 20 | 28
  /** Makes it an input; called with the committed value (1–10). */
  onChange?: (v: number) => void
  /** Called while scrubbing / keyboard previewing (null when the preview ends). */
  onPreview?: (v: number | null) => void
  readOnly?: boolean
  /** Accessible name for the input (default "Rating"). */
  label?: string
  className?: string
}

export function Stars({ value, size = 14, onChange, onPreview, readOnly, label = 'Rating', className = '' }: StarsProps) {
  const interactive = !!onChange && !readOnly
  const [preview, setPreview] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  /** The preview came from the arrow keys (only then does Esc cancel it instead of closing). */
  const keyed = useRef(false)
  const onPreviewRef = useRef(onPreview)
  useEffect(() => {
    onPreviewRef.current = onPreview
  })
  // A committed or reset value (a save, an Undo) ends any preview left over from a pointer.
  useEffect(() => {
    if (dragging.current) return
    keyed.current = false
    setPreview(null)
    onPreviewRef.current?.(null)
  }, [value])

  const shown = preview ?? value
  const states = starStates(shown)
  const activeIdx = preview != null ? Math.ceil(preview / 2) - 1 : -1

  if (!interactive) {
    if (value == null) return null
    return (
      <span className={`stars${size >= 28 ? ' is-lg' : ''} ${className}`} role="img" aria-label={ratingLabel(value, 'stars')}>
        {states.map((s, i) => (
          <Star key={i} state={s} size={size} />
        ))}
      </span>
    )
  }

  const setP = (v: number | null, fromKeys = false) => {
    keyed.current = v != null && fromKeys
    setPreview(v)
    onPreview?.(v)
  }
  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return ratingAtFraction((e.clientX - r.left) / r.width)
  }
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    dragging.current = true
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* no active pointer (synthetic events): scrubbing still works without capture */
    }
    e.currentTarget.focus({ preventScroll: true })
    setP(at(e))
  }
  const onPointerMove = (e: PointerEvent) => {
    if (dragging.current) setP(at(e))
  }
  const onPointerUp = (e: PointerEvent) => {
    if (!dragging.current) return
    dragging.current = false
    const v = at(e)
    setP(null)
    onChange!(v)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const cur = preview ?? value ?? 0
    let n: number | null = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') n = Math.min(10, cur + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') n = Math.max(1, cur - 1)
    else if (e.key === 'Home') n = 1
    else if (e.key === 'End') n = 10
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const v = preview ?? value
      if (v != null) {
        setP(null)
        onChange!(v)
      }
      return
    } else if (e.key === 'Escape' && preview != null) {
      // Esc cancels a keyboard preview; a stale pointer preview never swallows it (the sheet closes).
      const wasKeyed = keyed.current
      setP(null)
      if (wasKeyed) e.preventDefault()
      return
    }
    if (n != null) {
      e.preventDefault()
      setP(n, true)
    }
  }

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={1}
      aria-valuemax={10}
      aria-valuenow={shown ?? undefined}
      aria-valuetext={shown != null ? `${ratingText(shown)} out of 5 stars${preview != null ? ', press Enter to save' : ''}` : 'Unrated'}
      className={`rater-cells stars${size >= 28 ? ' is-lg' : ''}${preview != null ? ' is-editing' : ''} ${className}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        dragging.current = false
        setP(null)
      }}
      onLostPointerCapture={() => {
        if (!dragging.current) return
        dragging.current = false
        setP(null)
      }}
      onKeyDown={onKeyDown}
      onBlur={() => preview != null && !dragging.current && setP(null)}
    >
      {states.map((s, i) => (
        <span key={i} className="cellh">
          <Star state={s} size={size} active={i === activeIdx} />
        </span>
      ))}
    </div>
  )
}
