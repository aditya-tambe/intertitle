/**
 * A year card on its own (/year/:year): the printed 9:16 card in the app pair (reprint ↻ cycles pairs), the
 * share button (a 1080×1920 PNG drawn on a canvas; Web Share with a file where it works, else a download), and the
 * year's top films underneath. The stats page links here.
 */
import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { Topbar } from '../components/Topbar'
import { today } from '../lib/dates'
import { paths } from '../lib/routes'
import { plural } from '../features/stats/year'
import { useSettings } from '../settings/settings'
import { Giant } from '../look/type'
import { PosterCard } from '../look/PosterCard'
import { computeStats, parseStatsYear, topFilms } from '../features/stats/compute'
import { useStatsData } from '../features/stats/useStatsData'
import { bestPosters, cardLine, weekdays, yearList } from '../features/stats/year'
import { YearCardBlock, type CardData } from '../features/stats/Card'
import '../features/stats/stats.css'

export function YearCard() {
  const { year: raw = '' } = useParams()
  const parsed = parseStatsYear(raw)
  const year = typeof parsed === 'number' ? parsed : Number(today().slice(0, 4))
  const data = useStatsData()
  const [settings] = useSettings()
  const v = useMemo(() => {
    if (!data) return null
    const { entries, media } = data
    const s = computeStats(entries, media, year, { weekStart: settings.weekStart })
    const { list } = yearList(entries, year)
    const wd = weekdays(list)
    const top = topFilms(list, media, 5)
    const card: CardData = {
      label: String(year),
      logs: s.totals.logs,
      hours: s.totals.hours,
      liked: s.totals.liked,
      line: cardLine(s.directors, wd, s.totals.logs),
      fan: bestPosters(list, media, 4),
      films: top.map((t) => ({ title: t.media?.title ?? 'untitled', rating: t.rating, liked: t.liked, year: t.media?.year })),
    }
    return { s, card, top }
  }, [data, year, settings.weekStart])

  return (
    <div className="page">
      <section className="blk light yc-head">
        <Topbar back />
        <Giant text={`${year}.`} fit={0.9} max={300} />
        <p className="cap rise" style={{ ['--i' as string]: 1 }}>
          {v ? (v.s.totals.logs ? `your ${year} on one card. ${plural(v.s.totals.logs, 'log')}, ${plural(v.s.totals.hours, 'hour')}.` : `nothing logged in ${year}.`) : ' '}
        </p>
      </section>
      {v && v.s.totals.logs ? (
        <>
          <section className="blk light st-card-blk" aria-label="The card">
            <YearCardBlock d={v.card} shareName={year}>
              <Link className="btn ghost" to={`${paths.stats}?year=${year}`}>
                the numbers <span className="arr" aria-hidden="true">→</span>
              </Link>
            </YearCardBlock>
          </section>
          {v.top.length ? (
            <section className="blk dark yc-top" aria-labelledby="yt-h">
              <h2 className="disp sec-t" id="yt-h">
                top of the year.
              </h2>
              <div className="pgrid" role="list">
                {v.top.map((t) => (
                  <div role="listitem" key={t.mediaKey}>
                    <PosterCard mediaKey={t.mediaKey} title={t.media?.title ?? 'untitled'} year={t.media?.year} posterPath={t.media?.posterPath} stars={t.rating != null ? t.rating / 2 : 0} liked={t.liked} sub={t.watches > 1 ? `${t.watches} watches` : ''} />
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : v ? (
        <section className="blk dark d-empty">
          <p className="disp h3">a blank year.</p>
          <p className="cap">log something and the card prints itself.</p>
          <p className="d-empty-act">
            <Link className="btn popb" to={paths.stats}>
              back to your year
            </Link>
          </p>
        </section>
      ) : null}
    </div>
  )
}
