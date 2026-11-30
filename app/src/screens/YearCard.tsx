/**
 * Year in film (`/year/:year`, PLAN.md §5 F5, spec §12.8 item 8, Plate VI
 * "year"). A pushed screen (no tab bar), so the count carries the marker:
 * the arch holds Plate VIII (160) + caption, the year as numeral-xl, "[86
 * films], one year.", the sprocket rule, the punched calendar (5★ days read
 * as watched here, since the marker is spent on the count) and the top 5
 * films as end credits. Share exports the 1080×1920 "Programme" PNG (canvas),
 * via the share sheet with files when the device has one, else a download.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { Header } from '../components/Header'
import { useLogSheet } from '../components/logSheet'
import { today } from '../lib/dates'
import { shareOrDownload } from '../lib/files'
import { paths, detailPathForKey } from '../lib/routes'
import { plural } from '../lib/text'
import { useSettings } from '../settings/settings'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { Plate } from '../ui/Plate'
import { Skeleton } from '../ui/bits'
import { useToast } from '../ui/Toast'
import { computeStats, parseStatsYear, topFilms } from '../features/stats/compute'
import { Credits, YearCalendarView } from '../features/stats/charts'
import { countPhrase, creditValue, programmeFileName, renderProgramme, type ProgrammeInput } from '../features/stats/programme'
import { useStatsData } from '../features/stats/useStatsData'
import '../features/stats/stats.css'

export function YearCard() {
  const { year: raw } = useParams()
  const parsed = parseStatsYear(raw)
  const year = typeof parsed === 'number' ? parsed : null
  const data = useStatsData()
  const [settings] = useSettings()
  const toast = useToast()
  const log = useLogSheet()
  const now = today()

  const stats = useMemo(() => (data && year != null ? computeStats(data.entries, data.media, year, { weekStart: settings.weekStart, now }) : undefined), [data, year, settings.weekStart, now])
  const top = useMemo(() => {
    if (!data || year == null) return []
    return topFilms(
      data.entries.filter((e) => e.watchedOn.startsWith(`${year}-`)),
      data.media,
      5,
    )
  }, [data, year])

  const input = useMemo<ProgrammeInput | null>(
    () =>
      stats && year != null && stats.totals.logs > 0
        ? { year, totals: stats.totals, films: top, theme: settings.theme, rating: settings.rating, posters: settings.posters !== 'hide' }
        : null,
    [stats, year, top, settings.theme, settings.rating, settings.posters],
  )

  // Pre-render the PNG shortly after the card settles, so Share can hand the
  // file to the share sheet while the tap still counts as a user gesture.
  const cache = useRef<{ input: ProgrammeInput | null; mode: string; blob: Promise<Blob> | null }>({ input: null, mode: '', blob: null })
  const mode = `${settings.theme}|${settings.mode}|${settings.type}|${settings.accent}|${settings.customAccent ?? ''}`
  useEffect(() => {
    if (!input) return
    const t = setTimeout(() => {
      const p = renderProgramme(input)
      p.catch(() => {})
      cache.current = { input, mode, blob: p }
    }, 900)
    return () => clearTimeout(t)
  }, [input, mode])

  const [busy, setBusy] = useState(false)
  const share = async () => {
    if (!input || busy || year == null) return
    setBusy(true)
    try {
      const c = cache.current
      const blob = await (c.input === input && c.mode === mode && c.blob ? c.blob : renderProgramme(input))
      const file = new File([blob], programmeFileName(year), { type: 'image/png' })
      const how = await shareOrDownload(file, { title: `${year} in film`, text: `${countPhrase(input.totals)}, one year.` })
      if (how === 'downloaded') toast.show({ text: 'Programme saved to your downloads' })
    } catch {
      toast.show({ text: 'Couldn’t print the programme. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  if (year == null)
    return (
      <>
        <Header label="Year" back />
        <div className="st-year">
          <EmptyState plate={3} title="That year isn’t in the archive." marker="year" action={{ label: 'Back to Stats', to: paths.stats }} />
        </div>
      </>
    )

  if (!data || !stats)
    return (
      <>
        <Header label={`Year / ${year}`} back />
        <div className="st-year" aria-busy="true">
          <Skeleton shape="cover" />
          <Skeleton shape="text" count={3} />
        </div>
      </>
    )

  if (!stats.totals.logs)
    return (
      <>
        <Header label={`Year / ${year}`} back />
        <div className="st-year">
          <EmptyState
            plate={7}
            title={`Nothing logged in ${year} yet.`}
            marker={String(year)}
            body="Films you log with a date in this year fill the programme."
            action={{ label: 'Log a film', onClick: () => log.open() }}
            secondary={{ label: 'Back to Stats', to: paths.stats }}
          />
        </div>
      </>
    )

  const t = stats.totals
  const facts = [plural(t.hours, 'hour'), t.directors ? plural(t.directors, 'director') : '', t.episodes ? plural(t.episodes, 'episode') : '', t.rewatches ? plural(t.rewatches, 'rewatch', 'rewatches') : ''].filter(Boolean).join(' · ')

  return (
    <>
      <Header
        label={`Year / ${year}`}
        back
        actions={<IconButton label={busy ? 'Printing the programme…' : 'Share the programme'} icon="share" size={20} onClick={() => void share()} disabled={busy} aria-busy={busy} />}
      />
      <article className="st-year" aria-labelledby="year-title">
        <div className="arch-wrap">
          <div className="arch">
            <Plate index={7} width={160} label="Plate VIII, The Seat: the back of an empty cinema seat facing a screen lit by the beam" />
            <h2 id="year-title" className="type-numeral-xl tnum text-ink" style={{ marginTop: 12, fontSize: 'min(var(--type-numeral-xl-size), 40cqi)' }}>
              <span className="vh">Your year in film, </span>
              {year}
            </h2>
            <p className="type-quote text-ink" style={{ textIndent: 0, marginTop: 6 }}>
              {/* The marker sits behind the count only (one numeral, §3.8/§12.8), not the word. */}
              <span className="marker tnum">{t.logs}</span>
              {countPhrase(t).slice(String(t.logs).length)}, one year.
            </p>
            <p className="type-caption text-muted">{facts}</p>
            <div className="sprocket" aria-hidden="true" />
            {stats.calendar && <YearCalendarView cal={stats.calendar} marker={false} showKey={false} />}
            {top.length > 0 && (
              <Credits
                label={`Top ${top.length === 1 ? 'film' : `${top.length} films`} of ${year}`}
                lines={top.map((f) => {
                  const value = creditValue({ rating: f.rating, liked: f.liked, year: f.media?.year }, settings.rating)
                  return {
                    key: f.mediaKey,
                    name: f.media?.title ?? 'Untitled',
                    value,
                    sr: f.rating != null && settings.rating !== 'like' ? (settings.rating === 'ten' ? `${f.rating} out of 10` : `${value.replace('★', '')} out of 5`) : undefined,
                    to: detailPathForKey(f.mediaKey),
                  }
                })}
              />
            )}
          </div>
        </div>
        <div className="st-year-actions">
          <Button variant="primary" icon={<Icon name="share" size={20} />} onClick={() => void share()} disabled={busy} aria-busy={busy}>
            {busy ? 'Printing…' : 'Share the programme'}
          </Button>
          <p className="type-caption text-muted">A 1080 × 1920 image, sized for stories.</p>
        </div>
      </article>
    </>
  )
}
