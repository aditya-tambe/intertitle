/**
 * Stats (PLAN.md §5 F5, spec §12.8, Plate VI). One hero (the year's count as
 * a 96 numeral that rolls on first view), then the stat blocks, then the tight
 * zone of sections: the punched calendar, months, ratings, directors as end
 * credits, habits, genres, countries, decades, the runtime dial, the goal
 * gauge and the Year-in-film card. Year switcher: All / 2026 / 2025 … (kept in
 * `?year=`). Desktop: the sections sit in a 3-column grid.
 *
 * Marker: on the hero's unit word ("Films"), and the tab underline drops to
 * ink. When the year has 5-star days, the calendar's marker dots are the
 * screen's marker and the hero marker is dropped (spec §12.8 item 3).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Header } from '../components/Header'
import { useLogSheet } from '../components/logSheet'
import { MONTHS, today } from '../lib/dates'
import type { RatingMode } from '../lib/editions'
import { paths } from '../lib/routes'
import { plural } from '../lib/text'
import { useSettings } from '../settings/settings'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { EmptyState } from '../ui/EmptyState'
import { RollingNumeral } from '../ui/RollingNumeral'
import { Segmented } from '../ui/Segmented'
import { Skeleton, Ledger, LedgerRow } from '../ui/bits'
import { TextField } from '../ui/TextField'
import { busiestMonth, computeStats, parseStatsYear, percent, statYears, type StatsSummary, type StatsYear } from '../features/stats/compute'
import { Credits, DecadeStrip, GoalGauge, Histogram, MonthBars, None, RuntimeDial, Section, StatRow, YearBars, YearCalendarView, type StatItem } from '../features/stats/charts'
import { YearInFilmLink } from '../features/stats/bits'
import { saveGoal, useGoal, useInkTabMarker, useStatsData } from '../features/stats/useStatsData'
import '../features/stats/stats.css'

const fmtDate = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}`

export function Stats() {
  const data = useStatsData()
  const [settings] = useSettings()
  const [params, setParams] = useSearchParams()
  const log = useLogSheet()
  const now = today()
  const thisYear = Number(now.slice(0, 4))

  const years = useMemo(() => (data ? statYears(data.entries, now) : [thisYear]), [data, now, thisYear])
  const fallbackYear = useMemo<StatsYear>(() => {
    if (!data) return thisYear
    const hasThis = data.entries.some((e) => e.watchedOn.startsWith(String(thisYear)))
    return hasThis ? thisYear : (years.find((y) => data.entries.some((e) => e.watchedOn.startsWith(String(y)))) ?? thisYear)
  }, [data, thisYear, years])
  const asked = parseStatsYear(params.get('year'))
  const year: StatsYear = asked ?? fallbackYear

  const stats = useMemo(() => (data ? computeStats(data.entries, data.media, year, { weekStart: settings.weekStart, now }) : undefined), [data, year, settings.weekStart, now])

  const fiveDays = (stats?.calendar?.fiveStarDays ?? 0) > 0
  const heroMarker = !!stats && stats.totals.logs > 0 && !fiveDays
  useInkTabMarker(!!stats && stats.archive > 0)

  const label = `Stats / ${year === 'all' ? 'All' : year}`

  if (!data || !stats)
    return (
      <>
        <Header label="Stats" />
        <div className="st-screen" aria-busy="true">
          <div className="st-hero">
            <Skeleton shape="text" count={2} />
          </div>
          <Skeleton shape="row" count={4} />
        </div>
      </>
    )

  if (stats.archive === 0)
    return (
      <>
        <Header label="Stats" />
        <div className="st-screen pt-12">
          <EmptyState
            plate={5}
            title="Every number starts with one film."
            marker="film"
            body="Log a film and the archive starts counting: hours, directors, and a calendar of your year."
            action={{ label: 'Log a film', onClick: () => log.open() }}
            secondary={{ label: 'Import from Letterboxd', to: paths.data }}
          />
        </div>
      </>
    )

  const select = (v: string) => {
    const next = new URLSearchParams(params)
    next.set('year', v)
    setParams(next, { replace: true })
  }

  return (
    <>
      <Header label={label} />
      <div className="st-screen">
        <div className="st-years">
          <Segmented label="Year" value={String(year)} onChange={select} options={[{ value: 'all', label: 'All' }, ...years.map((y) => ({ value: String(y), label: String(y) }))]} />
        </div>

        <Hero stats={stats} marker={heroMarker} />

        {/* Desktop: both rows flow into one 3-column hairline grid (3 × 3, PLAN §3.4). */}
        <div className="st-tiles">
        <StatRow
          label="The year in numbers"
          items={[
            { label: 'Hours', value: stats.totals.hours, unit: 'h', sr: plural(stats.totals.hours, 'hour') },
            { label: 'Directors', value: stats.totals.directors },
            { label: 'Countries', value: stats.totals.countries },
            { label: 'Rewatches', value: stats.totals.rewatches },
          ]}
        />
        <StatRow
          three
          label="Films and shows"
          items={[
            { label: 'Films', value: stats.totals.films },
            { label: 'Shows', value: stats.totals.shows },
            { label: 'Episodes', value: stats.totals.episodes },
            { label: 'Days out', value: stats.totals.activeDays, desktopOnly: true, sr: plural(stats.totals.activeDays, 'day') + ' at the pictures' },
            averageTile(stats, settings.rating),
          ]}
        />
        </div>

        <div className="st-grid">
          {stats.calendar ? (
            <Section className="st-span-2" label="The year, punched" aside={fiveDays ? '5★ days in marker' : `${plural(stats.calendar.watchedDays, 'day')} at the pictures`}>
              <YearCalendarView cal={stats.calendar} />
            </Section>
          ) : (
            <Section className="st-span-2" label="By year" aside={stats.since ? `since ${stats.since}` : ''}>
              {stats.years && stats.years.length ? <YearBars years={stats.years} /> : <None>Nothing logged yet.</None>}
            </Section>
          )}

          {stats.months && (
            <Section label="By month" aside={busiestMonth(stats.months) >= 0 ? `busiest: ${MONTHS[busiestMonth(stats.months)]}` : ''}>
              <MonthBars months={stats.months} />
            </Section>
          )}

          <Section label="Ratings" aside={avgText(stats, settings.rating)}>
            {stats.totals.rated ? <Histogram bins={stats.histogram} mode={settings.rating} /> : <None>No ratings yet.</None>}
          </Section>

          <Section label="Directors" aside="as end credits">
            {stats.directors.length ? (
              <Credits label="Top directors" lines={stats.directors.map((d) => ({ key: d.name, name: d.name, value: String(d.count), sr: plural(d.count, 'film') }))} />
            ) : (
              <None>Directors appear once film details have loaded.</None>
            )}
          </Section>

          <Section label="Habits">
            <Habits stats={stats} mode={settings.rating} />
          </Section>

          <Section label="Genres">
            {stats.genres.length ? (
              <Credits style="label" label="Top genres" lines={stats.genres.map((g) => ({ key: g.name, name: g.name, value: String(g.count), sr: plural(g.count, 'title') }))} />
            ) : (
              <None>No genres yet.</None>
            )}
          </Section>

          <Section label="Countries">
            {stats.countries.length ? (
              <Credits style="label" label="Top countries" lines={stats.countries.map((c) => ({ key: c.name, name: c.name, value: String(c.count), sr: plural(c.count, 'title') }))} />
            ) : (
              <None>No countries yet.</None>
            )}
          </Section>

          <Section label="Decades" aside="by release">
            {stats.decades.length ? <DecadeStrip decades={stats.decades} /> : <None>No release years yet.</None>}
          </Section>

          <Section label="Runtime" aside={dialCaption(stats)}>
            {stats.totals.minutes ? <Dial stats={stats} /> : <None>No runtimes yet.</None>}
          </Section>

          {year === thisYear && (
            <Section label="Goal" aside="films this year">
              <Goal year={thisYear} films={stats.totals.filmLogs} />
            </Section>
          )}

          {typeof year === 'number' && stats.totals.logs > 0 && (
            <div className="st-span-3">
              <YearInFilmLink year={year} count={stats.totals.logs} />
            </div>
          )}
        </div>
      </div>
    </>
  )
}

/** The ninth desktop tile: the average rating (or likes in Like mode). */
function averageTile(stats: StatsSummary, mode: RatingMode): StatItem {
  const t = stats.totals
  if (mode === 'like') return { label: 'Liked', value: t.liked, desktopOnly: true }
  if (t.average == null) return { label: 'Average', value: '–', desktopOnly: true, sr: 'No ratings yet' }
  if (mode === 'ten') return { label: 'Average', value: t.average.toFixed(1), unit: '/10', desktopOnly: true, sr: `${t.average.toFixed(1)} out of 10` }
  const v = (t.average / 2).toFixed(1)
  return { label: 'Average', value: v, unit: '/5', desktopOnly: true, sr: `${v} out of 5 stars` }
}

/* ---------- Hero --------------------------------------------------------- */

function Hero({ stats, marker }: { stats: StatsSummary; marker: boolean }) {
  const t = stats.totals
  const word = t.logs === t.filmLogs ? 'Films' : 'Watches'
  const when = stats.year === 'all' ? 'in the archive' : `in ${stats.year}`
  const caption =
    stats.year === 'all'
      ? stats.since
        ? `since ${stats.since} · ${plural(t.activeDays, 'day')} at the pictures`
        : ''
      : `${stats.archive} in the archive${stats.since ? ` since ${stats.since}` : ''}`
  return (
    <section className="st-hero" aria-label={`${t.logs} ${word.toLowerCase()} ${when}`}>
      <div className="st-atm" aria-hidden="true">
        <div className="atmos-beam" />
        <div className="atmos-shadow" />
      </div>
      <div className="st-hero-in" aria-hidden="true">
        <RollingNumeral value={t.logs} id={`stats-${stats.year}`} className="type-numeral text-ink" />
        <p className="st-hero-label type-label text-ink">
          {marker ? <span className="marker">{word}</span> : word} {when}
        </p>
        {caption && <p className="st-hero-cap type-caption text-muted">{caption}</p>}
      </div>
    </section>
  )
}

/* ---------- Sections ----------------------------------------------------- */

function avgText(s: StatsSummary, mode: 'stars' | 'ten' | 'like'): string {
  if (mode === 'like') return s.totals.liked ? `${s.totals.liked} liked` : ''
  const a = s.totals.average
  if (a == null) return ''
  return mode === 'ten' ? `avg ${a.toFixed(1)}` : `avg ${(a / 2).toFixed(1)}★`
}

function Habits({ stats, mode }: { stats: StatsSummary; mode: 'stars' | 'ten' | 'like' }) {
  const t = stats.totals
  const s = stats.streak
  const avg = t.average == null ? '—' : mode === 'ten' ? `${t.average.toFixed(1)} / 10` : `${(t.average / 2).toFixed(1)} / 5`
  return (
    <Ledger label="Habits">
      <LedgerRow label="Average">{avg}</LedgerRow>
      <LedgerRow label="Longest run">
        {s.days ? (
          <>
            {plural(s.days, 'day')}
            {s.days > 1 && s.start && s.end && <span className="type-caption text-muted"> · {fmtDate(s.start)} – {fmtDate(s.end)}</span>}
          </>
        ) : (
          '—'
        )}
      </LedgerRow>
      <LedgerRow label="Rewatches">
        {percent(t.rewatchShare)}%<span className="type-caption text-muted"> of {plural(t.logs, 'log')}</span>
      </LedgerRow>
      <LedgerRow label="Days">{plural(t.activeDays, 'day')} with a film</LedgerRow>
      <LedgerRow label="Liked">{t.liked}</LedgerRow>
      <LedgerRow label="Reviews">{t.reviews}</LedgerRow>
    </Ledger>
  )
}

function dialShare(s: StatsSummary): { frac: number; label: string; caption: string } {
  const h = s.totals.hours
  if (s.year !== 'all' && s.previousHours) {
    const prev = s.previousHours
    const frac = h / prev
    return {
      frac,
      caption: frac > 1 ? `past ${s.year - 1}’s ${prev} h` : `of ${s.year - 1}’s ${prev} h`,
      label: `${plural(h, 'hour')} watched, ${percent(frac)} percent of ${s.year - 1}’s ${prev}`,
    }
  }
  const frac = s.totals.minutes ? s.totals.filmMinutes / s.totals.minutes : 0
  return { frac, caption: `${percent(frac)}% films`, label: `${plural(h, 'hour')} watched, ${percent(frac)} percent of them films` }
}

const dialCaption = (s: StatsSummary) => (s.totals.minutes ? dialShare(s).caption : '')

function Dial({ stats }: { stats: StatsSummary }) {
  const d = dialShare(stats)
  return <RuntimeDial hours={stats.totals.hours} frac={d.frac} label={d.label} />
}

function Goal({ year, films }: { year: number; films: number }) {
  const goal = useGoal(year)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    // After the dialog's focus trap settles, put the caret in the field.
    const t = setTimeout(() => {
      input.current?.focus()
      input.current?.select()
    }, 30)
    return () => clearTimeout(t)
  }, [open])
  const start = () => {
    setDraft(goal ? String(goal) : '52')
    setError(null)
    setOpen(true)
  }
  const save = async () => {
    const n = Number(draft)
    if (draft.trim() === '') {
      await saveGoal(year, null)
      setOpen(false)
      return
    }
    if (!Number.isInteger(n) || n < 1 || n > 9999) {
      setError('A whole number from 1 to 9999.')
      return
    }
    await saveGoal(year, n)
    setOpen(false)
  }
  if (goal === undefined) return null
  return (
    <>
      {goal ? (
        <div className="grid gap-1">
          <GoalGauge value={films} goal={goal} />
          <p className="type-caption text-muted">
            {films >= goal ? 'Goal reached.' : `${plural(goal - films, 'film')} to go.`}{' '}
            <Button variant="quiet" onClick={start}>
              Change goal
            </Button>
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-3">
          <p className="type-caption text-muted">No goal for {year}.</p>
          <Button variant="quiet" onClick={start}>
            Set a goal
          </Button>
        </div>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Films in ${year}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void save()}>
              Save goal
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <TextField ref={input} label="Goal" inputMode="numeric" pattern="[0-9]*" value={draft} onChange={setDraft} error={error} hint="Leave empty to clear the goal." />
        </form>
      </Dialog>
    </>
  )
}
