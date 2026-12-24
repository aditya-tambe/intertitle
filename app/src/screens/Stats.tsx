/**
 * Your year (mockup e-app/js/stats.js, calm copy from f-calm), told in order:
 *   how much: giant numerals that count up on the first visit of a session, and the hours against last year;
 *   when: every night as twelve punched months, the months (or, for all time, the years) as columns, the longest run;
 *   what: directors as type with their portraits, decades as a film strip, genres as stickers, languages and
 *     countries as bars;
 *   how: ratings as ticket stubs, weekdays as columns;
 *   tv: episodes, hours and the shows; then the year card (share it as a 9:16 PNG; /year/:year shows it alone).
 * ?year=2024 or ?year=all picks the year when the journal spans more than one; it opens on this year, or the newest
 * year with entries. Letterboxd "watched, no date" imports only count toward all time (compute.ts).
 */
import { useEffect, useMemo, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Topbar } from '../components/Topbar'
import { MONTHS, today } from '../lib/dates'
import { paths } from '../lib/routes'
import { posterUrl } from '../lib/tmdb'
import { useSettings } from '../settings/settings'
import { Badge, Giant, HeroArt } from '../look/type'
import { animOK, countUp } from '../look/motion'
import { computeStats, hoursChange, parseStatsYear, topFilms, type StatsYear } from '../features/stats/compute'
import { useStatsData } from '../features/stats/useStatsData'
import {
  bestPosters,
  busiestLine,
  cardLine,
  countryWord,
  decadePosters,
  defaultStatsYear,
  deltaLine,
  directorPosters,
  plural,
  runDates,
  weekdays,
  yearList,
  yearsWithEntries,
} from '../features/stats/year'
import { DecadeStrip, Directors, EveryNight, Genres, MonthBars, NumLine, NumLines, RankBars, Ratings, ShowBars, Weekdays, YearBars } from '../features/stats/Blocks'
import { YearCardBlock, type CardData } from '../features/stats/Card'
import '../features/stats/stats.css'

const SEEN = 'intertitle.seen.stats'
const DAYS_LONG = ['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur']
const lower = (s: string) => s.toLowerCase()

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
    return { s, media, list, fives, wd, fan, hero, films, dirPosters: directorPosters(list, media), decPosters: decadePosters(list, media) }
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
  const running = year === thisYear
  const kicker =
    year === 'all'
      ? `all time${v?.s.since ? ` · since ${v.s.since}` : ''}`
      : running
        ? `${year} so far · up to ${Number(now.slice(8, 10))} ${MONTHS[Number(now.slice(5, 7)) - 1].toLowerCase()}`
        : `${year} · the whole year`
  const bestDay = v ? v.wd.indexOf(Math.max(...v.wd)) : -1
  const cap = !t
    ? ''
    : t.logs
      ? `${plural(t.films, 'film')} and ${plural(t.shows, 'show')}. ${t.liked} loved. ${v.fives} five-star${v.fives === 1 ? '' : 's'}.`
      : year === 'all'
        ? 'nothing logged yet.'
        : `nothing logged in ${year} yet.`
  const delta = t?.logs && year !== 'all' && v ? deltaLine(hoursChange(t.hours, v.s.compareHours), year, running, v.s.compareHours ?? 0) : null
  const avg = t?.average != null ? t.average / 2 : null
  const avgLine = avg == null ? 'no ratings yet.' : `average ${avg.toFixed(1)} stars${avg >= 4 ? '. generous.' : avg < 2.5 ? '. a tough crowd.' : '.'}`
  const old = v ? v.s.decades.filter((d) => d.decade < 1980).reduce((a, d) => a + d.count, 0) : 0
  const card: CardData | null = v && t ? { label, logs: t.logs, hours: t.hours, liked: t.liked, line: cardLine(v.s.directors, v.wd, t.logs), fan: v.fan, films: v.films } : null
  const heroArt = v?.hero ? posterUrl(v.hero.posterPath, 'w342') : null
  const showPicker = years.length > 1 || (years.length === 1 && years[0] !== thisYear)

  /* when */
  const cal = v?.s.calendar ?? null
  const upTo = year === 'all' ? 11 : year < thisYear ? 11 : year > thisYear ? -1 : Number(now.slice(5, 7)) - 1
  const monthCap = v?.s.months ? busiestLine(v.s.months, (i) => MONTHS[i].toLowerCase()) : ''
  const yearCap = v?.s.years ? busiestLine(v.s.years.map((y) => y.count), (i) => String(v.s.years![i].year)) : ''
  const run = v?.s.streak
  const runN = run?.days ?? 0
  /* what */
  const langs = v?.s.languages ?? []
  const langCap = !langs.length
    ? ''
    : langs.length === 1
      ? `all in ${lower(langs[0].name)}.`
      : `${plural(langs.length, 'language')}, ${lower(langs[0].name)} most of all.`
  const countries = v?.s.countries ?? []
  const countryCap = !countries.length ? '' : t && t.countries > 1 ? `${plural(t.countries, 'country', 'countries')} on screen.` : `all from ${countryWord(countries[0].name)}.`
  /* tv */
  const tv = v?.s.tv
  const shows = v?.s.shows ?? []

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
          <NumLines>
            <NumLine n={t.logs} word={t.logs === 1 ? 'log.' : 'logs.'} i={0} />
            <NumLine n={t.hours} word={t.hours === 1 ? 'hour.' : 'hours.'} i={1} />
            {delta ? (
              <p className="kick st-delta rise" style={{ ['--i' as string]: 2 }}>
                <span aria-hidden="true">{delta.text}</span>
                <span className="sr-only">{delta.spoken}</span>
              </p>
            ) : null}
            <NumLine n={0} word="regrets." i={2} />
          </NumLines>
        ) : null}
        {t && t.logs ? (
          <p className="cap rise st-cap" style={{ ['--i' as string]: 3 }}>
            {cap}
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
          {/* ---- when ---- */}
          {cal ? (
            <section className="blk light st-cal" aria-labelledby="sn-h">
              <h2 className="disp sec-t" id="sn-h">
                every night.
              </h2>
              <EveryNight cal={cal} weekStart={settings.weekStart} />
              <p className="cap">
                {cal.watchedDays
                  ? `${plural(cal.watchedDays, 'night')} with something on${cal.fiveStarDays ? `, ${cal.fiveStarDays === 1 ? 'one' : cal.fiveStarDays} of them five-star` : ''}.`
                  : 'every night you log punches a hole in it.'}
              </p>
            </section>
          ) : null}

          {/* an empty year keeps the empty calendar (what it will be) and leaves the other new blocks out */}
          {t.logs ? (
            <div className="st-pair">
              <section className="blk dark st-when" aria-labelledby="sm-h">
                <h2 className="disp sec-t" id="sm-h">
                  {year === 'all' ? 'by year.' : 'by month.'}
                </h2>
                {year === 'all' ? <YearBars years={v.s.years ?? []} /> : <MonthBars months={v.s.months ?? []} upTo={upTo} />}
                <p className="cap">{(year === 'all' ? yearCap : monthCap) || (year === 'all' ? 'each year you log rises here.' : 'each month you log rises here.')}</p>
              </section>
              <section className="blk light st-run" aria-labelledby="sl-h">
                <h2 className="disp sec-t" id="sl-h">
                  longest run.
                </h2>
                {runN > 1 ? (
                  <>
                    <Giant as="p" text={`${runN} nights.`} fit={0.9} max={190} maxD={150} className="st-run-n" />
                    <p className="cap">in a row, {runDates(run!.start, run!.end, year === 'all')}.</p>
                  </>
                ) : (
                  <>
                    <Giant as="p" text={runN ? 'one night.' : 'not yet.'} fit={0.9} max={150} maxD={120} className="st-run-n" />
                    <p className="cap">{runN ? 'at a time, so far. two nights in a row starts a run.' : 'two nights in a row starts a run.'}</p>
                  </>
                )}
              </section>
            </div>
          ) : null}

          {/* ---- what ---- */}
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

          {t.logs ? (
            <div className="st-pair">
              <section className="blk dark st-langs" aria-labelledby="sla-h">
                <h2 className="disp sec-t" id="sla-h">
                  languages.
                </h2>
                {langs.length ? <RankBars items={langs} word={lower} /> : null}
                <p className="cap">{langCap || 'languages fill in as your titles’ details load.'}</p>
              </section>
              <section className="blk light st-countries" aria-labelledby="sco-h">
                <h2 className="disp sec-t" id="sco-h">
                  countries.
                </h2>
                {countries.length ? <RankBars items={countries} word={countryWord} /> : null}
                <p className="cap">{countryCap || 'countries fill in as your titles’ details load.'}</p>
              </section>
            </div>
          ) : null}

          {/* ---- how ---- */}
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
              <p className="cap">{Math.max(...v.wd) > 0 ? `you mostly watch on ${DAYS_LONG[bestDay]}days.` : 'no dated logs yet.'}</p>
            </section>
          </div>

          {/* ---- tv ---- */}
          {t.logs ? (
            <section className="blk dark st-tv" aria-labelledby="stv-h">
              <h2 className="disp sec-t" id="stv-h">
                tv.
              </h2>
              {tv && shows.length ? (
                <div className="st-tv-grid">
                  <div className="st-tv-nums">
                    <p className="disp st-tv-n">
                      <b>{tv.episodes.toLocaleString('en-GB')}</b> {tv.episodes === 1 ? 'episode.' : 'episodes.'}
                    </p>
                    <p className="disp st-tv-n">
                      <b>{tv.hours.toLocaleString('en-GB')}</b> {tv.hours === 1 ? 'hour.' : 'hours.'}
                    </p>
                    <p className="cap">
                      {plural(t.shows, 'show')}
                      {t.hours ? `, ${Math.round((tv.hours / t.hours) * 100)}% of your hours` : ''}.
                    </p>
                  </div>
                  <ShowBars shows={shows} media={v.media} />
                </div>
              ) : (
                <div className="st-empty">
                  <p className="cap">{year === 'all' ? 'no shows logged yet.' : `no shows logged in ${year}.`} the episodes you log land here.</p>
                  <p className="st-empty-act">
                    <button className="btn ghost" type="button" data-open-log="">
                      log an episode <span className="plus" aria-hidden="true">+</span>
                    </button>
                  </p>
                </div>
              )}
            </section>
          ) : null}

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
