/**
 * The log sheet's calendar, drawn in the app's own type and colours (the phone's date picker can't be styled). It
 * opens under the date chips: a month of days, or twelve months when you tap the title, to get to older films fast.
 * Days after `max` can't be picked. Keyboard: arrows move by day and week, Home/End by week, PageUp/PageDown by
 * month (with Shift, by year), Enter picks, Esc closes.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { addDays, addMonths, dayOf, monthCells, monthOf, MONTHS, parseLocalDate, today, WEEKDAYS, weekStartOf, yearOf, type LocalDate } from '../../lib/dates'
import { useSettings } from '../../settings/settings'
import { Icon } from '../../look/Icon'
import { haptic } from '../../look/motion'

export interface DatePickerProps {
  id?: string
  value: LocalDate
  min: LocalDate
  max: LocalDate
  onPick: (d: LocalDate) => void
  onClose: () => void
}

const spoken = (d: LocalDate) => `${WEEKDAYS[parseLocalDate(d).getDay()]} ${dayOf(d)} ${MONTHS[monthOf(d)]} ${yearOf(d)}`
const p2 = (n: number) => String(n).padStart(2, '0')

export function DatePicker({ id, value, min, max, onPick, onClose }: DatePickerProps) {
  const [{ weekStart }] = useSettings()
  const root = useRef<HTMLDivElement>(null)
  const clamp = (d: LocalDate) => (d < min ? min : d > max ? max : d)
  /** The day the keyboard is on; its month is the one showing. */
  const [day, setDay] = useState<LocalDate>(() => clamp(value))
  const [months, setMonths] = useState(false)
  const now = today()
  const year = yearOf(day)
  const month = monthOf(day)

  // the keyboard's day takes the focus when it was moved from the grid (not when ‹ › turned the page)
  const refocus = useRef(true)
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    root.current?.querySelector<HTMLElement>('[data-on]')?.focus({ preventScroll: true })
  }, [day, months])
  useLayoutEffect(() => {
    root.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  const turn = (n: number) => {
    setDay((d) => clamp(addMonths(d, months ? n * 12 : n)))
    haptic(4)
  }
  const first = `${year}-${p2(month + 1)}-01`
  const canBack = months ? year > yearOf(min) : first > min
  const canNext = months ? year < yearOf(max) : addMonths(first, 1) <= max

  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation() // Esc closes the calendar, not the sheet
      onClose()
      return
    }
    if (!(e.target as Element).closest('.cal-days, .cal-months')) return
    let to: LocalDate | null = null
    if (months) {
      const n = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3, PageUp: -12, PageDown: 12 } as Record<string, number>)[e.key]
      if (n) to = addMonths(day, n)
    } else {
      const n = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key]
      if (n) to = addDays(day, n)
      else if (e.key === 'Home') to = weekStartOf(day, weekStart)
      else if (e.key === 'End') to = addDays(weekStartOf(day, weekStart), 6)
      else if (e.key === 'PageUp' || e.key === 'PageDown') to = addMonths(day, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1))
    }
    if (!to) return
    e.preventDefault()
    e.stopPropagation()
    to = clamp(to)
    if (to === day) return
    refocus.current = true
    setDay(to)
  }

  const cells = monthCells(year, month, weekStart)
  const heads = weekStart === 'mon' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6]
  const title = months ? String(year) : `${MONTHS[month].toLowerCase()} ${year}`
  const unit = months ? 'year' : 'month'

  return (
    <div className="cal" id={id} ref={root} role="dialog" aria-label="Pick a date" onKeyDown={onKey}>
      <div className="cal-head">
        <button className="ibtn bare" type="button" aria-label={`Previous ${unit}`} disabled={!canBack} onClick={() => turn(-1)}>
          <Icon name="back" />
        </button>
        <button
          className="disp cal-title"
          type="button"
          aria-expanded={months}
          aria-label={months ? `${year}. Back to days` : `${MONTHS[month]} ${year}. Pick a month`}
          onClick={() => {
            refocus.current = true
            setMonths((m) => !m)
          }}
        >
          {title}
        </button>
        <button className="ibtn bare" type="button" aria-label={`Next ${unit}`} disabled={!canNext} onClick={() => turn(1)}>
          <Icon name="forward" />
        </button>
      </div>
      <span className="sr-only" role="status">
        {title}
      </span>
      {months ? (
        <div className="cal-months">
          {MONTHS.map((name, m) => {
            const from = `${year}-${p2(m + 1)}-01`
            const on = m === month
            return (
              <button
                type="button"
                key={name}
                data-on={on || undefined}
                tabIndex={on ? 0 : -1}
                aria-label={`${name} ${year}`}
                aria-pressed={yearOf(value) === year && monthOf(value) === m}
                disabled={from > max || addDays(addMonths(from, 1), -1) < min}
                onClick={() => {
                  refocus.current = true
                  setDay(clamp(addMonths(`${year}-01-${p2(dayOf(day))}`, m)))
                  setMonths(false)
                }}
              >
                {name.slice(0, 3).toLowerCase()}
              </button>
            )
          })}
        </div>
      ) : (
        <>
          <div className="cal-wd" aria-hidden="true">
            {heads.map((w) => (
              <span key={w}>{WEEKDAYS[w][0].toLowerCase()}</span>
            ))}
          </div>
          <div className="cal-days">
            {cells.map((d, i) =>
              d ? (
                <button
                  type="button"
                  key={d}
                  data-on={d === day || undefined}
                  tabIndex={d === day ? 0 : -1}
                  aria-label={spoken(d)}
                  aria-pressed={d === value}
                  aria-current={d === now ? 'date' : undefined}
                  disabled={d < min || d > max}
                  onClick={() => onPick(d)}
                >
                  {dayOf(d)}
                </button>
              ) : (
                <span key={`x${i}`} />
              ),
            )}
          </div>
        </>
      )}
    </div>
  )
}
