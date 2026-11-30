/**
 * Date strip (spec §12.2, log sheet): 7 cells for today and the previous 6 days
 * (weekday label above, day numeral below, selected = 1px ink box) and a last
 * "Earlier…" cell that opens a native date input. Never allows a future date.
 * Every cell keeps a 44px hit: where the strip is narrower than 8 × 44 (a
 * 375 phone), the oldest day steps aside and "Earlier…" covers it.
 * Also exports DateLine: "Watched today · Sun 29 Nov ⌄" which expands the strip.
 */
import { useId, useState } from 'react'
import { addDays, dayOf, isFuture, isValidLocalDate, today, watchedPhrase, weekdayShort, formatShortDate, type LocalDate } from '../lib/dates'
import { Icon } from './Icon'

export interface DateStripProps {
  value: LocalDate
  onChange: (d: LocalDate) => void
  /** Latest allowed date (default today). */
  max?: LocalDate
  label?: string
  className?: string
}

export function DateStrip({ value, onChange, max, label = 'Date watched', className = '' }: DateStripProps) {
  const end = max ?? today()
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6))
  const earlier = !days.includes(value)
  return (
    <div role="group" aria-label={label} className={`datestrip-wrap ${className}`}>
      <div className="datestrip">
      {days.map((d) => (
        <button key={d} type="button" aria-pressed={d === value} aria-label={d === end ? `Today, ${formatShortDate(d)}` : formatShortDate(d)} onClick={() => onChange(d)}>
          <span className="type-label text-ink-2" aria-hidden="true">
            {weekdayShort(d)}
          </span>
          <span className="ds-day" aria-hidden="true">
            {dayOf(d)}
          </span>
        </button>
      ))}
      <div className="ds-earlier">
        <button type="button" aria-pressed={earlier} tabIndex={-1} aria-hidden="true" className="h-full w-full">
          <span className="type-label text-ink-2">{earlier ? weekdayShort(value) : 'Earlier'}</span>
          <span className="ds-day">{earlier ? dayOf(value) : '…'}</span>
        </button>
        <input
          type="date"
          aria-label={earlier ? `Earlier date, ${formatShortDate(value)}` : 'Pick an earlier date'}
          max={end}
          value={value}
          onChange={(e) => {
            const v = e.target.value
            if (isValidLocalDate(v) && !isFuture(v, end)) onChange(v)
          }}
        />
      </div>
      </div>
    </div>
  )
}

/** The collapsed date line with the expandable strip under it. */
export function DateLine({ value, onChange, className = '' }: { value: LocalDate; onChange: (d: LocalDate) => void; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const phrase = watchedPhrase(value)
  return (
    <div className={className}>
      <button type="button" className="dateline type-caption" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {phrase.startsWith('Watched today') || phrase.startsWith('Watched yesterday') ? `${phrase} · ${formatShortDate(value)}` : phrase}
        <Icon name={open ? 'chevup' : 'chevdown'} size={16} />
      </button>
      {open && (
        <div id={id}>
          <DateStrip value={value} onChange={onChange} />
        </div>
      )}
    </div>
  )
}
