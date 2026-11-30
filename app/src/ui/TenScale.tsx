/**
 * 10-point input (spec §12.10): a hairline 0–10 scale with 11 ticks (major at
 * 0, 5, 10, numbered), a 2px ink needle (accent while editing). Tap or drag to
 * set; arrow keys preview by 1, Enter / Space commits.
 */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { tenAtFraction } from '../lib/rating'

export interface TenScaleProps {
  value: number | null
  onChange: (v: number) => void
  onPreview?: (v: number | null) => void
  label?: string
  className?: string
}

export function TenScale({ value, onChange, onPreview, label = 'Rating out of 10', className = '' }: TenScaleProps) {
  const [preview, setPreview] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const shown = preview ?? value
  const setP = (v: number | null) => {
    setPreview(v)
    onPreview?.(v)
  }
  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return tenAtFraction((e.clientX - r.left) / r.width)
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
        onChange(v)
      }
      return
    }
    if (n != null) {
      e.preventDefault()
      setP(n)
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
      aria-valuetext={shown != null ? `${shown} out of 10${preview != null ? ', press Enter to save' : ''}` : 'Unrated'}
      className={`ten${preview != null ? ' is-editing' : ''} ${className}`}
      onPointerDown={(e) => {
        e.preventDefault()
        dragging.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.focus({ preventScroll: true })
        setP(at(e))
      }}
      onPointerMove={(e) => dragging.current && setP(at(e))}
      onPointerUp={(e) => {
        if (!dragging.current) return
        dragging.current = false
        setP(null)
        onChange(at(e))
      }}
      onPointerCancel={() => {
        dragging.current = false
        setP(null)
      }}
      onKeyDown={onKeyDown}
      onBlur={() => preview != null && !dragging.current && setP(null)}
    >
      <i className="ten-base" aria-hidden="true" />
      {Array.from({ length: 11 }, (_, i) => (
        <span key={i} aria-hidden="true">
          <i className={`ten-tick${i % 5 ? '' : ' is-major'}`} style={{ left: `${i * 10}%` }} />
          {i % 5 === 0 && (
            <span className="ten-num" style={{ left: `${i * 10}%` }}>
              {i}
            </span>
          )}
        </span>
      ))}
      {shown != null && <i className="ten-needle" style={{ left: `${shown * 10}%` }} aria-hidden="true" />}
    </div>
  )
}
