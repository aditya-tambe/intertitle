/**
 * Hand-built stats pieces (spec §12.8), ported from _source/app.js
 * (statsHTML / calendarHTML / histHTML / creditsHTML / dialHTML):
 * StatRow + StatBlock, Section, YearCalendarView, Histogram, MonthBars,
 * Credits, DecadeStrip, RuntimeDial, GoalGauge. Plain SVG / CSS, tokens only.
 */
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { MONTHS } from '../../lib/dates'
import { ratingText } from '../../lib/rating'
import type { RatingMode } from '../../lib/editions'
import type { DecadeCount, YearCalendar } from './compute'
import './stats.css'

/* ---------- Section ------------------------------------------------------ */

export function Section({ label, aside, children, className = '' }: { label: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId()
  return (
    <section className={`st-sec ${className}`} aria-labelledby={id}>
      <div className="st-sec-h">
        <h2 id={id} className="type-label text-ink-2">
          {label}
        </h2>
        {aside != null && aside !== '' && <span className="type-caption text-muted">{aside}</span>}
      </div>
      <div className="st-sec-b">{children}</div>
    </section>
  )
}

/** A quiet line for a section with nothing to show yet. */
export function None({ children }: { children: ReactNode }) {
  return <p className="st-none type-caption text-muted">{children}</p>
}

/* ---------- Stat blocks -------------------------------------------------- */

export interface StatItem {
  label: string
  value: ReactNode
  /** Unit in Newsreader italic ("h"). */
  unit?: string
  /** Full accessible reading ("212 hours"). */
  sr?: string
  /** Only in the desktop 3-column tile grid (it completes the 3 × 3). */
  desktopOnly?: boolean
}

/** Blocks side by side with 1px vertical rules; values at headline size (only the hero is 96). */
export function StatRow({ items, three = false, label }: { items: StatItem[]; three?: boolean; label: string }) {
  return (
    <dl className={`st-row${three ? ' is-3' : ''}`} aria-label={label}>
      {items.map((it) => (
        <div key={it.label} className={`st-block${it.desktopOnly ? ' st-desk' : ''}`}>
          <dt className="type-label text-ink-2">{it.label}</dt>
          <dd className="st-v m-0 tnum">
            <span aria-hidden={it.sr ? true : undefined}>
              {it.value}
              {it.unit && <span className="type-unit text-ink-2">{it.unit}</span>}
            </span>
            {it.sr && <span className="vh">{it.sr}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/* ---------- Calendar ----------------------------------------------------- */

const KIND_CLASS = { none: '', watched: 'w', rewatch: 'r', five: 'f' } as const

/**
 * The 365-dot "ticket-punch" calendar: 53 (or 54) columns × 7 rows of 4px dots
 * on a 7px pitch. Empty = 1px star-empty ring, watched = ink, rewatch-only =
 * 1.5px ink ring, 5★ = marker (pass `marker={false}` where the screen's
 * marker is already used: those days then read as watched, and the key says so).
 * A named, focusable sideways region (spec §14).
 */
export function YearCalendarView({ cal, marker = true, showKey = true }: { cal: YearCalendar; marker?: boolean; showKey?: boolean }) {
  const pads = Array.from({ length: cal.offset }, (_, i) => <i key={`p${i}`} className="is-pad" />)
  const cells = cal.days.map((d) => {
    const k = d.kind === 'five' && !marker ? 'watched' : d.kind
    return <i key={d.date} className={KIND_CLASS[k]} />
  })
  const summary =
    `${cal.year}: films on ${cal.watchedDays} ${cal.watchedDays === 1 ? 'day' : 'days'}` +
    (cal.fiveStarDays ? `, ${cal.fiveStarDays} of them five-star` : '') +
    '.'
  return (
    <div className="st-cal-wrap">
      <div className="st-cal" role="region" aria-label={`Year calendar, one dot per day, scrolls sideways. ${summary}`} tabIndex={0}>
        <div className="st-cal-in" aria-hidden="true" style={{ width: `calc(${cal.columns} * (var(--cal-dot) + var(--cal-gap)) - var(--cal-gap))` }}>
          <div className="st-cal-grid">
            {pads}
            {cells}
          </div>
          <div className="st-cal-months type-caption text-muted">
            {cal.monthColumns.map((c, m) => (
              <span key={m} style={{ left: `calc(${c} * (var(--cal-dot) + var(--cal-gap)))` }}>
                {MONTHS[m][0]}
              </span>
            ))}
          </div>
        </div>
      </div>
      {showKey && (
        <div className="st-cal-key type-caption text-muted" aria-hidden="true">
          <span>
            <i className="w" />
            Watched
          </span>
          <span>
            <i className="r" />
            Rewatch only
          </span>
          {marker && cal.fiveStarDays > 0 && (
            <span>
              <i className="f" />
              Five stars
            </span>
          )}
        </div>
      )}
    </div>
  )
}

/* ---------- Bars --------------------------------------------------------- */

/**
 * Outlined 1px ink bars with an 85% ink fill up to the value (§12.8; the 45°
 * hatch belongs to skeletons), counts in caption above, bin labels below.
 * No axes.
 */
export function Bars({ values, labels, label, max: maxIn }: { values: number[]; labels: string[]; label: string; max?: number }) {
  const max = Math.max(1, maxIn ?? Math.max(...values, 0))
  const reading = values.map((v, i) => `${labels[i]}: ${v}`).join(', ')
  return (
    <div role="img" aria-label={`${label}. ${reading}`} style={{ ['--n' as string]: values.length }}>
      <div className="st-hist" aria-hidden="true">
        {values.map((v, i) => (
          <div key={i} className="b">
            <span className="type-caption text-muted tnum">{v || ''}</span>
            <div className={`bar${v ? '' : ' is-zero'}`} style={{ height: v ? Math.max(3, (v / max) * 92) : 0 }}>
              {v > 0 && <i />}
            </div>
          </div>
        ))}
      </div>
      <div className="st-hist-x type-caption text-muted" aria-hidden="true">
        {labels.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
    </div>
  )
}

/** The ratings histogram: 10 half-star bins (½ … 5), or 1–10 on the ten-point style. */
export function Histogram({ bins, mode }: { bins: number[]; mode: RatingMode }) {
  const labels = bins.map((_, i) => (mode === 'ten' ? String(i + 1) : ratingText(i + 1)))
  return <Bars values={bins} labels={labels} label={mode === 'ten' ? 'Ratings out of 10' : 'Ratings in stars'} />
}

/** Logs per month (J F M …). */
export function MonthBars({ months }: { months: number[] }) {
  return <Bars values={months} labels={MONTHS.map((m) => m[0])} label="Logs per month" />
}

/** Logs per year (all time): the last 12 years at most, labelled ’19 ’20 …. */
export function YearBars({ years }: { years: { year: number; count: number }[] }) {
  const last = years.slice(-12)
  return <Bars values={last.map((y) => y.count)} labels={last.map((y) => `’${String(y.year).slice(2)}`)} label="Logs per year" />
}

/* ---------- Credits ------------------------------------------------------ */

export interface CreditLine {
  key: string
  name: string
  value: string
  /** Accessible reading of the value ("14 films"). */
  sr?: string
  to?: string
  lang?: string
}

/**
 * End credits: names in Cormorant Garamond 600 all-small-caps (from the
 * precomposed lowercase, so a macron sits on its letter, spec §5.1), dotted
 * rule-strong leaders, tabular counts in label style. `label` style sets
 * non-personal names (genres, countries) in the tracked Jost label instead.
 */
export function Credits({ lines, style = 'names', label }: { lines: CreditLine[]; style?: 'names' | 'label'; label: string }) {
  return (
    <ol className={`st-credits${style === 'label' ? ' is-label' : ''}`} aria-label={label}>
      {lines.map((l) => {
        const text = style === 'names' ? l.name.normalize('NFC').toLocaleLowerCase() : l.name
        return (
          <li key={l.key}>
            {l.to ? (
              <Link to={l.to} className="nm" lang={l.lang}>
                <span aria-hidden="true">{text}</span>
                <span className="vh">{l.name}</span>
              </Link>
            ) : (
              <span className="nm" lang={l.lang}>
                <span aria-hidden="true">{text}</span>
                <span className="vh">{l.name}</span>
              </span>
            )}
            <i className="lead" aria-hidden="true" />
            <span className="ct">
              <span aria-hidden={l.sr ? true : undefined}>{l.value}</span>
              {l.sr && <span className="vh">, {l.sr}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/* ---------- Decades ------------------------------------------------------ */

/** A connected boxed strip `40s / 3 · 50s / 12 …` (display only). */
export function DecadeStrip({ decades }: { decades: DecadeCount[] }) {
  return (
    <div className="st-decades-wrap" role="region" aria-label="Titles by release decade, scrolls sideways" tabIndex={0}>
      <ul className="st-decades">
        {decades.map((d) => (
          <li key={d.decade}>
            <span className="type-label dl text-ink">{d.label}</span>
            <span className="type-caption text-muted tnum">
              <span className="vh">: </span>
              {d.count}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------- Runtime dial ------------------------------------------------- */

/** A 160 circle with 60 ticks (every 5th 8px), an ink arc for the share, hours at 56 in the centre. */
export function RuntimeDial({ hours, frac, label }: { hours: number; frac: number; label: string }) {
  const f = Math.max(0, Math.min(1, frac))
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i * 6 * Math.PI) / 180
    const r1 = 79
    const r2 = i % 5 ? 75 : 71
    return `M${(80 + r1 * Math.sin(a)).toFixed(1)} ${(80 - r1 * Math.cos(a)).toFixed(1)}L${(80 + r2 * Math.sin(a)).toFixed(1)} ${(80 - r2 * Math.cos(a)).toFixed(1)}`
  }).join('')
  const A = f * 2 * Math.PI
  const R0 = 64
  const x = 80 + R0 * Math.sin(A)
  const y = 80 - R0 * Math.cos(A)
  const arc =
    f >= 0.999
      ? `M80 16A64 64 0 1 1 79.99 16`
      : f > 0
        ? `M80 16A64 64 0 ${f > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`
        : ''
  return (
    <div className="st-dial" role="img" aria-label={label}>
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="79" fill="none" stroke="var(--color-rule-strong)" strokeWidth="1" />
        <path d={ticks} stroke="var(--color-ink-2)" strokeWidth="1" fill="none" />
        <circle cx="80" cy="80" r="64" fill="none" stroke="var(--color-rule)" strokeWidth="1" />
        {arc && <path d={arc} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" strokeLinecap="round" />}
      </svg>
      <div className="c" aria-hidden="true">
        <span className="n tnum">{hours}</span>
        <span className="type-label text-ink-2" style={{ marginTop: 4 }}>
          Hours
        </span>
      </div>
    </div>
  )
}

/* ---------- Goal gauge --------------------------------------------------- */

/** An 8px pill track (1px ink outline, ink fill) with `86 / 120` in caption at the right. */
export function GoalGauge({ value, goal }: { value: number; goal: number }) {
  const pct = goal > 0 ? Math.min(100, (value / goal) * 100) : 0
  return (
    <div className="st-gauge">
      <div className="track" role="progressbar" aria-label="Goal" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(value, goal)} aria-valuetext={`${value} of ${goal}`}>
        <i style={{ width: `${pct.toFixed(1)}%` }} />
      </div>
      <span className="type-caption text-ink-2 tnum" aria-hidden="true">
        {value} / {goal}
      </span>
    </div>
  )
}
