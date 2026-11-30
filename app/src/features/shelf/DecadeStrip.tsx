/**
 * Decade strip (spec §12.3, Plate V): a connected boxed strip
 * ALL · 50s · 60s · … with the count under each decade in caption, cells 44
 * tall, the active cell inverted in every edition. Scrolls sideways with snap
 * and fades out at its right edge until the end. A radiogroup: arrow keys,
 * Home and End move the choice; focus follows.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { decadeLabel, decadeName, type Decade, type DecadeCount } from './model'

export interface DecadeStripProps {
  value: Decade
  decades: DecadeCount[]
  total: number
  /** "titles" / "films" / "shows", for the spoken counts. */
  noun: string
  onChange(d: Decade): void
  centered?: boolean
}

export function DecadeStrip({ value, decades, total, noun, onChange, centered }: DecadeStripProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [end, setEnd] = useState(true)
  const cells: { d: Decade; label: string; count: number; name: string }[] = [
    { d: 'all', label: 'All', count: total, name: `All decades, ${total} ${noun}` },
    ...decades.map((x) => ({ d: x.decade as Decade, label: decadeLabel(x.decade), count: x.count, name: `${decadeName(x.decade)}, ${x.count} ${noun}` })),
  ]

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => setEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    el.addEventListener('scroll', check, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', check)
    }
  }, [decades.length])

  // keep the active cell in view (e.g. after a reload with a saved decade)
  useEffect(() => {
    // (by hand, not scrollIntoView, so the page itself never scrolls; .decades is position: relative)
    const strip = ref.current
    const el = strip?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (!strip || !el) return
    if (el.offsetLeft < strip.scrollLeft) strip.scrollLeft = el.offsetLeft
    else if (el.offsetLeft + el.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = el.offsetLeft + el.offsetWidth - strip.clientWidth
  }, [value])

  const onKeyDown = (e: KeyboardEvent) => {
    const i = cells.findIndex((c) => c.d === value)
    let n = -1
    if (e.key === 'ArrowRight') n = Math.min(cells.length - 1, i + 1)
    else if (e.key === 'ArrowLeft') n = Math.max(0, i - 1)
    else if (e.key === 'Home') n = 0
    else if (e.key === 'End') n = cells.length - 1
    if (n < 0) return
    e.preventDefault()
    onChange(cells[n].d)
    ref.current?.querySelectorAll<HTMLButtonElement>('button')[n]?.focus()
  }

  return (
    <div className={`decades-wrap${centered ? ' is-centered' : ''}`}>
      <div ref={ref} role="radiogroup" aria-label="Decade" className={`decades no-scrollbar${end ? ' is-end' : ''}`} onKeyDown={onKeyDown}>
        {cells.map((c) => {
          const on = c.d === value
          return (
            <button key={String(c.d)} type="button" role="radio" aria-checked={on} aria-label={c.name} tabIndex={on ? 0 : -1} onClick={() => onChange(c.d)}>
              <span className="type-label" aria-hidden="true">
                {/* "50s": the plural s stays lower case under the label caps (spec §12.3). */}
                {c.d !== 'all' && c.label.endsWith('s') ? (
                  <>
                    {c.label.slice(0, -1)}
                    <span className="normal-case">s</span>
                  </>
                ) : (
                  c.label
                )}
              </span>
              <span className="decade-count tnum" aria-hidden="true">
                {c.count}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
