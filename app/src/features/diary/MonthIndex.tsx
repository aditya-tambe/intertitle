/**
 * Desktop (≥1120) sticky month index on the right of the diary (PLAN §3.4):
 * months with their counts, grouped by year; the month in view is ink, 600
 * and carries a 3px ink rule (state is never colour alone). Hidden on phones.
 */
import { memo } from 'react'
import { MONTHS } from '../../lib/dates'
import { plural } from '../../lib/text'
import type { DiaryMonth } from './filter'

export interface MonthIndexProps {
  months: DiaryMonth[]
  active: string | null
  onJump: (key: string) => void
}

export const MonthIndex = memo(function MonthIndex({ months, active, onJump }: MonthIndexProps) {
  if (months.length < 2) return <div className="diary-index" aria-hidden="true" />
  const years: { year: number; months: DiaryMonth[] }[] = []
  for (const m of months) {
    const last = years[years.length - 1]
    if (last && last.year === m.year) last.months.push(m)
    else years.push({ year: m.year, months: [m] })
  }
  return (
    <nav className="diary-index" aria-label="Months">
      {years.map((y) => (
        <div key={y.year}>
          <p className="di-year type-label text-ink-2">{y.year}</p>
          <ol>
            {y.months.map((m) => (
              <li key={m.key}>
                <button
                  type="button"
                  aria-current={m.key === active ? 'true' : undefined}
                  aria-label={`${MONTHS[m.month]} ${m.year}, ${plural(m.items.length, 'entry', 'entries')}`}
                  onClick={() => onJump(m.key)}
                >
                  <span className="type-label">{MONTHS[m.month].slice(0, 3)}</span>
                  <span className="di-n type-caption">{m.items.length}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </nav>
  )
})
