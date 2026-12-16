/**
 * Your year (mockup e-app/js/stats.js, calm copy from f-calm): giant numerals that count up on the first visit of
 * a session, directors as type with their portraits, decades as a film strip, genres as stickers, ratings as
 * ticket stubs, weekdays as columns, and the year card (share it as a 9:16 PNG; /year/:year shows it alone).
 * ?year=2024 or ?year=all picks the year when the journal spans more than one; it opens on this year, or the newest
 * year with entries. Letterboxd "watched, no date" imports only count toward all time (compute.ts).
 */
import { useEffect, useMemo, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Topbar } from '../components/Topbar'
import { MONTHS, today } from '../lib/dates'
import { paths } from '../lib/routes'
import { plural } from '../features/stats/year'
import { posterUrl } from '../lib/tmdb'
import { useSettings } from '../settings/settings'
import { Badge, Giant, HeroArt } from '../look/type'
import { animOK, countUp } from '../look/motion'
import { busiestMonth, computeStats, parseStatsYear, topFilms, type StatsYear } from '../features/stats/compute'
import { useStatsData } from '../features/stats/useStatsData'
import { bestPosters, cardLine, decadePosters, defaultStatsYear, directorPosters, weekdays, yearList, yearsWithEntries } from '../features/stats/year'
import { DecadeStrip, Directors, Genres, NumLine, Ratings, Weekdays } from '../features/stats/Blocks'
import { YearCardBlock, type CardData } from '../features/stats/Card'
import '../features/stats/stats.css'

const SEEN = 'intertitle.seen.stats'
const DAYS_LONG = ['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur']

/** First visit this session (and motion allowed): the numbers count up and the stubs punch in. Read once per mount. */
function useFirstVisit(): boolean {
  const first = useRef<boolean | null>(null)
  if (first.current === null) {
    let seen = true
    try {
      seen = !!sessionStorage.getItem(SEEN)
    } catch {
      seen = false
    }
    first.current = !seen && animOK()
  }
  return first.current
}

export function Stats() {
  const data = useStatsData()
  const [settings] = useSettings()
  const [params] = useSearchParams()
  const first = useFirstVisit()
  const heroRef = useRef<HTMLElement>(null)
  const now = today()
  const thisYear = Number(now.slice(0, 4))

  const years = useMemo(() => (data ? yearsWithEntries(data.entries) : []), [data])
  const year: StatsYear = parseStatsYear(params.get('year')) ?? (data ? defaultStatsYear(data.entries, now) : thisYear)
  const v = useMemo(() => {
    if (!data) return null
    const { entries, media } = data
    const s = computeStats(entries, media, year, { weekStart: settings.weekStart })
    const { list, fives } = yearList(entries, year)
    const wd = weekdays(list)
    const fan = bestPosters(list, media, 4)
    const hero = bestPosters(list, media, 1, true)[0] ?? fan[0]
    const films = topFilms(list, media, 5).map((t) => ({ title: t.media?.title ?? 'untitled', rating: t.rating, liked: t.liked, year: t.media?.year, key: t.mediaKey, posterPath: t.media?.posterPath }))
    return { s, list, fives, wd, fan, hero, films, dirPosters: directorPosters(list, media), decPosters: decadePosters(list, media) }
  }, [data, year, settings.weekStart])

  /* count up once per session, when the numbers first arrive */
  const counted = useRef(false)
  useEffect(() => {
    if (!v || counted.current) return
    counted.current = true
    if (first && v.s.totals.logs) countUp(heroRef.current)
    try {
      sessionStorage.setItem(SEEN, '1')
    } catch {
      /* private mode */
    }
  }, [v, first])

  const t = v?.s.totals
  const label = year === 'all' ? 'all time' : String(year)
  const kicker =
    year === 'all'
      ? `all time${v?.s.since ? ` · since ${v.s.since}` : ''}`
      : year === thisYear
        ? `${year} so far · up to ${Number(now.slice(8, 10))} ${MONTHS[Number(now.slice(5, 7)) - 1].toLowerCase()}`
        : `${year} · the whole year`
  const busiest = v?.s.months ? busiestMonth(v.s.months) : -1
  const bestDay = v ? v.wd.indexOf(Math.max(...v.wd)) : -1
  const cap = !t
    ? ''
    : t.logs
      ? `${plural(t.films, 'film')} and ${plural(t.shows, 'show')}. ${t.liked} loved. ${v.fives} five-star${v.fives === 1 ? '' : 's'}.`
      : year === 'all'
        ? 'nothing logged yet.'
        : `nothing logged in ${year} yet.`
  const cap2 = t?.logs ? [busiest >= 0 ? `busiest month: ${MONTHS[busiest].toLowerCase()}.` : '', Math.max(...(v?.wd ?? [0])) > 0 ? `you mostly watch on ${DAYS_LONG[bestDay]}days.` : ''].filter(Boolean).join(' ') : ''
  const avg = t?.average != null ? t.average / 2 : null
  const avgLine = avg == null ? 'no ratings yet.' : `average ${avg.toFixed(1)} stars${avg >= 4 ? '. generous.' : avg < 2.5 ? '. a tough crowd.' : '.'}`
  const old = v ? v.s.decades.filter((d) => d.decade < 1980).reduce((a, d) => a + d.count, 0) : 0
  const card: CardData | null = v && t ? { label, logs: t.logs, hours: t.hours, liked: t.liked, line: cardLine(v.s.directors, v.wd, t.logs), fan: v.fan, films: v.films } : null
  const heroArt = v?.hero ? posterUrl(v.hero.posterPath, 'w342') : null
  const showPicker = years.length > 1 || (years.length === 1 && years[0] !== thisYear)

  return (
    <div className="page">
      <section className={`blk dark stats-hero${heroArt ? ' has-art' : ''}`} ref={heroRef}>
        <Topbar />
        <p className="kick rise" style={{ ['--i' as string]: 0 }}>
          {kicker}
        </p>
        <Giant text={year === 'all' ? 'all of it.' : 'your year.'} fit={0.74} max={260} className="st-yr" dot={<Badge text={`${label} ✶ a very good year ✶ `} className="alt st-badge" />} />
        {t && !t.logs ? (
          /* an empty year says what it will be, not "0 logs. 0 hours. 0 regrets." (AUDIT-PLAN D12) */
          <div className="st-none rise" style={{ ['--i' as string]: 1 }}>
            <p className="disp h3">fills in as you log.</p>
            <p className="cap">every film you log adds to the count, the hours, your directors and the decades you live in.</p>
            <button className="btn popb" type="button" data-open-log="">
              log your first <span className="plus" aria-hidden="true">+</span>
            </button>
          </div>
        ) : t ? (
          <div className="nums">
            <NumLine n={t.logs} word={t.logs === 1 ? 'log.' : 'logs.'} i={0} />
            <NumLine n={t.hours} word={t.hours === 1 ? 'hour.' : 'hours.'} i={1} />
            <NumLine n={0} word="regrets." i={2} />
          </div>
        ) : null}
        {t && t.logs ? (
          <p className="cap rise st-cap" style={{ ['--i' as string]: 3 }}>
            {cap}
            {cap2 ? (
              <>
                <br />
                {cap2}
              </>
            ) : null}
          </p>
        ) : null}
        {showPicker ? (
          <nav className="chips rise st-years" style={{ ['--i' as string]: 4 }} aria-label="Year">
            {[...new Set([...years, thisYear])]
              .sort((a, b) => b - a)
              .map((y) => (
                <Link className="chip" to={`?year=${y}`} replace preventScrollReset aria-current={year === y ? 'true' : undefined} key={y}>
                  {y}
                </Link>
              ))}
            <Link className="chip" to="?year=all" replace preventScrollReset aria-current={year === 'all' ? 'true' : undefined}>
              all time
            </Link>
          </nav>
        ) : null}
        {heroArt ? <HeroArt src={heroArt} shape="circle" w="260px" wD="260px" className="st-art" shapeClass /> : null}
      </section>

      {v && t ? (
        <>
          <div className="st-pair">
            <section className="blk light st-dirs" aria-labelledby="sd-h">
              <h2 className="disp sec-t" id="sd-h">
                top directors.
              </h2>
              {v.s.directors.length ? (
                <>
                  <Directors dirs={v.s.directors} posters={v.dirPosters} />
                  {v.s.directors[0].count > Math.max(1, v.s.directors[1]?.count ?? 0) ? (
                    <p className="cap">{`${v.s.directors[0].name.toLowerCase()} leads with ${plural(v.s.directors[0].count, 'film')}.`}</p>
                  ) : null}
                </>
              ) : (
                <div className="st-empty">
                  <p className="cap">directors show up once you log some films.</p>
                  <p className="st-empty-act">
                    <Link className="btn primary" to={paths.data}>
                      bring your letterboxd ↑
                    </Link>
                  </p>
                </div>
              )}
            </section>
            <section className="blk dark st-dec" aria-labelledby="sdc-h">
              <h2 className="disp sec-t" id="sdc-h">
                decades.
              </h2>
              <DecadeStrip decades={v.s.decades} posters={v.decPosters} />
              {v.s.decades.length ? <p className="cap">{old ? `${plural(old, 'title')} from before 1980.` : 'all from 1980 on.'}</p> : null}
            </section>
          </div>

          <section className="blk light st-genres" aria-labelledby="sg-h">
            <h2 className="disp sec-t" id="sg-h">
              genres.
            </h2>
            <Genres genres={v.s.genres} />
          </section>

          <div className="st-pair">
            <section className="blk dark st-rate" aria-labelledby="sr-h">
              <h2 className="disp sec-t" id="sr-h">
                how you rate.
              </h2>
              <Ratings hist={v.s.histogram} first={first} />
              <p className="cap">{avgLine}</p>
            </section>
            <section className="blk light st-week" aria-labelledby="sw-h">
              <h2 className="disp sec-t" id="sw-h">
                which nights.
              </h2>
              <Weekdays wd={v.wd} weekStart={settings.weekStart} />
              <p className="cap">{t.activeDays ? `${plural(t.activeDays, 'day')} with something on.` : 'no dated logs yet.'}</p>
            </section>
          </div>

          {card && t.logs ? (
            <section className="blk light st-card-blk" aria-labelledby="sc-h">
              <h2 className="disp sec-t" id="sc-h">
                your year card.
              </h2>
              <YearCardBlock d={card} shareName={year}>
                {year !== 'all' ? (
                  <Link className="btn ghost" to={paths.year(year)}>
                    open the card <span className="arr" aria-hidden="true">→</span>
                  </Link>
                ) : null}
              </YearCardBlock>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
