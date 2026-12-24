/**
 * The typographic charts of "your year" (mockup stats.js): giant number lines, directors as type sized by rank
 * (with their TMDB portrait in the coin, else the poster of your best film of theirs, else an initial), decades as
 * a film strip, genres as stickers, ratings as stacks of punched ticket stubs, weekdays as columns.
 * Also: the year as twelve punched months, months / years as columns, languages and countries as bars, shows as bars.
 * Every chart is normalised to its own maximum, so a 2,000-film import and a ten-film year both read.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { Media } from '../../db/db'
import { imageUrl, posterUrl, tmdb } from '../../lib/tmdb'
import { plural } from '../../lib/text'
import { useMediaQuery } from '../../lib/useMedia'
import type { WeekStart } from '../../lib/dates'
import { fitGiant, fitMany, twoLines } from '../../look/fit'
import { wob } from '../../look/motion'
import { starWords } from '../../look/starText'
import { Giant, Img } from '../../look/type'
import { weekdayIndex, type DecadeCount, type Ranked, type ShowTally, type YearCalendar } from './compute'
import { genreWord, monthShort } from './year'

/* ---------------- number lines ---------------- */
export function NumLine({ n, word, i }: { n: number; word: string; i: number }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (ref.current) fitGiant(ref.current)
  }, [n, word])
  return (
    <p className="giant numl" data-fit="0.98" data-max="260" style={{ ['--i' as string]: i }} ref={ref}>
      <span className="sr-only">{`${n.toLocaleString('en-GB')} ${word}`}</span>
      <span className="gi" aria-hidden="true">
        <span className="gl">
          <span className="ch nl" style={{ ['--ci' as string]: i * 3 }} data-count={n}>
            {n.toLocaleString('en-GB')}
          </span>
          {' '}
          <span className="ch nw" style={{ ['--ci' as string]: i * 3 + 1 }}>
            {word}
          </span>
        </span>
      </span>
    </p>
  )
}

/**
 * The hero's number lines, printed at one size: the smallest any of them fits to. Each line filling the width on
 * its own made "17 logs." half the size of "98 hours." on desktop and the biggest line on a phone (D1).
 * Every line refits first (a changed count can raise the smallest), then the others copy its size and tracking;
 * again whenever the Layout refits giants (resize, fonts).
 */
export function NumLines({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const even = () => {
      const ls = [...box.querySelectorAll<HTMLElement>('.numl')]
      ls.forEach((l) => delete l.dataset.fitKey)
      fitMany(ls)
      const size = (l: HTMLElement) => parseFloat(l.style.fontSize) || Infinity
      const least = ls.reduce<HTMLElement | null>((a, l) => (!a || size(l) < size(a) ? l : a), null)
      if (!least) return
      for (const l of ls) {
        if (l === least) continue
        l.style.fontSize = least.style.fontSize
        l.style.letterSpacing = least.style.letterSpacing
        l.style.fontVariationSettings = least.style.fontVariationSettings
        l.style.fontOpticalSizing = least.style.fontOpticalSizing
      }
    }
    even()
    document.addEventListener('giantsfitted', even)
    return () => document.removeEventListener('giantsfitted', even)
  })
  return (
    <div className="nums" ref={ref}>
      {children}
    </div>
  )
}

/* ---------------- directors ---------------- */
const DIR_SIZES = [52, 40, 32, 28, 24]
const DIR_SIZES_D = [88, 64, 48, 36, 30]
interface PersonHit {
  results?: { name: string; profile_path: string | null; known_for_department?: string }[]
}

export function Directors({ dirs, posters }: { dirs: Ranked[]; posters: Map<string, Media> }) {
  const top = dirs.slice(0, 5)
  const people = useQueries({
    queries: top.map((d) => ({
      queryKey: ['person-portrait', d.name],
      queryFn: async () => {
        const r = await tmdb<PersonHit>('/search/person', { query: d.name, include_adult: 'false' })
        const hit = (r.results ?? []).find((p) => p.profile_path && p.known_for_department === 'Directing') ?? (r.results ?? []).find((p) => p.profile_path)
        return hit?.profile_path ?? null
      },
      staleTime: 7 * 24 * 3600 * 1000,
      retry: false,
    })),
  })
  const counts = [...new Set(top.map((d) => d.count))].sort((a, b) => b - a)
  // everyone tied (often one film each): no one is the leader, so nobody gets the giant size
  const tied = counts.length === 1
  // each name prints on one line, fitted to the row (two-line names read as two people, E7); only the leader on
  // desktop keeps the poster-style break, where its giant size has the room (D7)
  const desk = useMediaQuery('(min-width: 1000px)')
  return (
    <ol className="dirs" role="list">
      {top.map((d, i) => {
        const rk = tied ? 3 : Math.min(4, counts.indexOf(d.count))
        const face = people[i]?.data ? imageUrl(people[i].data, 'w185') : null
        const poster = posters.get(d.name)
        const src = face ?? (poster ? posterUrl(poster.posterPath, 'w185') : null)
        return (
          <li className={`dir r${rk}`} key={d.name}>
            <span className="shape circ dir-coin" aria-hidden="true">
              {src ? <Img className="fade" src={src} alt="" loading="lazy" /> : <span className="coin-i">{d.name[0]?.toLowerCase()}</span>}
            </span>
            <Giant text={desk && rk === 0 ? twoLines(d.name.toLowerCase(), 13) : d.name.toLowerCase()} as="span" fit={0.9} max={DIR_SIZES[rk]} maxD={DIR_SIZES_D[rk]} className="dir-n" label={d.name} />
            <span className="kick dir-c">
              <span className="sr-only">, </span>
              {plural(d.count, 'film')}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/* ---------------- decades ---------------- */
export function DecadeStrip({ decades, posters }: { decades: DecadeCount[]; posters: Map<number, Media> }) {
  if (!decades.length) return <p className="cap">no decades yet.</p>
  // only decades with something in them (an empty decade printed as a blank frame read as a missing poster)
  const list = decades.filter((d) => d.count > 0).sort((a, b) => a.decade - b.decade)
  const max = Math.max(1, ...list.map((d) => d.count))
  const frames = []
  for (const { decade: d, count: c } of list) {
    const top = posters.get(d)
    frames.push(
      <div className="dec-f" role="listitem" aria-label={`${d}s: ${plural(c, 'title')}`} style={{ ['--r' as string]: (c / max).toFixed(3) }} key={d}>
        <span className="shape dec-img" aria-hidden="true">
          {top?.posterPath ? <Img className="fade" src={posterUrl(top.posterPath, 'w342') ?? undefined} alt="" loading="lazy" /> : null}
        </span>
        <span className="kick dec-c" aria-hidden="true">
          {d}s · {c}
        </span>
      </div>,
    )
  }
  return (
    <div className="dec-strip" tabIndex={0} aria-label="Decades, scroll sideways">
      <div className="dec-track" role="list">
        {frames}
      </div>
    </div>
  )
}

/* ---------------- genres ---------------- */
export function Genres({ genres }: { genres: Ranked[] }) {
  if (!genres.length) return <p className="cap">no genres yet.</p>
  const maxG = Math.max(1, ...genres.map((g) => g.count))
  return (
    <div className="stickers" role="list">
      {genres.map((g, i) => (
        <span
          className={`sticker sk-${i % 4}`}
          role="listitem"
          aria-label={`${genreWord(g.name)}, ${plural(g.count, 'title')}`}
          style={{ ['--s' as string]: (0.55 + 0.45 * (g.count / maxG)).toFixed(3), ['--len' as string]: Math.max(...genreWord(g.name).split(' ').map((w) => w.length)), ['--r' as string]: `${wob(i * 13 + 5, 9).toFixed(1)}deg`, ['--i' as string]: i }}
          key={g.name}
        >
          <b className="disp" aria-hidden="true">
            {genreWord(g.name)}
          </b>
          <span className="meta" aria-hidden="true">
            {g.count}
          </span>
        </span>
      ))}
    </div>
  )
}

/* ---------------- ratings: ticket stubs ---------------- */
const RATE_LABELS = ['½', '1', '1½', '2', '2½', '3', '3½', '4', '4½', '5']
export function Ratings({ hist, first }: { hist: number[]; first: boolean }) {
  const max = Math.max(1, ...hist)
  return (
    <div className={`rh${first ? ' first' : ''}`}>
      <div className="rh-cols">
        {hist.map((c, i) => {
          const n = c ? Math.max(1, Math.round((c / max) * 12)) : 0
          return (
            <div className="rh-col" role="img" aria-label={`${starWords((i + 1) / 2)}: ${c ? plural(c, 'title') : 'none'}`} key={i}>
              {c ? <span className="kick rh-n">{c}</span> : null}
              <span className="rh-stack">
                {n ? Array.from({ length: n }, (_, k) => <i style={{ ['--j' as string]: k, ['--c' as string]: i }} className={k === n - 1 ? 'top' : undefined} key={k} />) : <span className="rh-zero" />}
              </span>
              <span className="rh-l">{RATE_LABELS[i]}</span>
            </div>
          )
        })}
      </div>
      <span className="rh-unit" aria-hidden="true">
        ★
      </span>
    </div>
  )
}

/* ---------------- weekdays ---------------- */
const DAY_SHORT = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
export function Weekdays({ wd, weekStart }: { wd: number[]; weekStart: WeekStart }) {
  const order = weekStart === 'mon' ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6]
  const max = Math.max(1, ...wd)
  return (
    <div className="cols st-wd" role="list">
      {order.map((d, i) => (
        <div className="col" role="listitem" aria-label={`${DAY_SHORT[d]}: ${plural(wd[d], 'log')}`} key={d}>
          <span className="meta" aria-hidden="true">
            {wd[d]}
          </span>
          <span className="col-b" style={{ ['--h' as string]: (wd[d] / max).toFixed(3), ['--i' as string]: i }} aria-hidden="true" />
          <span className="disp col-l" aria-hidden="true">
            {DAY_SHORT[d].slice(0, 2)}
          </span>
        </div>
      ))}
    </div>
  )
}

/* ---------------- every night: the year as twelve punched months ---------------- */
const MONTH_LONG = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const KIND_WORD = { watched: 'watched', rewatch: 'rewatch', five: 'five stars' } as const

/**
 * One small month calendar per month (weekday columns, the week starting where the person likes it), a dot per day:
 * filled when something was logged, a ring when every log that night was a rewatch, a star for a five-star night,
 * faint for nothing, fainter still for days to come. Two inks only. Each month speaks its own count.
 */
export function EveryNight({ cal, weekStart }: { cal: YearCalendar; weekStart: WeekStart }) {
  const months = Array.from({ length: 12 }, (_, i) => cal.days.filter((d) => Number(d.date.slice(5, 7)) === i + 1))
  const heads = weekStart === 'mon' ? ['m', 't', 'w', 't', 'f', 's', 's'] : ['s', 'm', 't', 'w', 't', 'f', 's']
  return (
    <>
      <ol className="ev" role="list">
        {months.map((days, i) => {
          const lead = days.length ? weekdayIndex(days[0].date, weekStart) : 0
          const nights = days.filter((d) => d.count > 0).length
          const fives = days.filter((d) => d.kind === 'five').length
          const future = days.length > 0 && days[0].future
          const said = future ? 'still to come' : nights ? `${plural(nights, 'night')}${fives ? `, ${fives} five-star` : ''}` : 'nothing logged'
          return (
            <li className={`ev-m${future ? ' fut' : ''}`} style={{ ['--m' as string]: i }} key={i} aria-label={`${MONTH_LONG[i]}: ${said}`}>
              <span className="kick ev-l" aria-hidden="true">
                {monthShort(i)}
                {nights ? <b>{nights}</b> : null}
              </span>
              <span className="ev-g" aria-hidden="true">
                {i === 0 ? heads.map((h, k) => <span className="ev-h" key={`h${k}`}>{h}</span>) : null}
                {days.map((d, k) => (
                  <i
                    className={d.kind !== 'none' ? `k-${d.kind}` : d.future ? 'fut' : undefined}
                    style={k === 0 ? { gridColumnStart: lead + 1 } : undefined}
                    title={d.count ? `${Number(d.date.slice(8, 10))} ${monthShort(i)}: ${plural(d.count, 'log')}${d.kind === 'watched' ? '' : `, ${KIND_WORD[d.kind as keyof typeof KIND_WORD]}`}` : undefined}
                    key={d.date}
                  />
                ))}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="meta ev-key" aria-hidden="true">
        <span>
          <i className="k-watched" /> watched
        </span>
        <span>
          <i className="k-rewatch" /> only rewatches
        </span>
        <span>
          <i className="k-five" /> a five-star night
        </span>
      </p>
    </>
  )
}

/* ---------------- months of a year / years of all time: columns ---------------- */
export function MonthBars({ months, upTo }: { months: number[]; upTo: number }) {
  const max = Math.max(1, ...months)
  return (
    <div className="cols st-mo" role="list">
      {months.map((c, i) => (
        <div className={`col${i > upTo ? ' fut' : ''}`} role="listitem" aria-label={`${MONTH_LONG[i]}: ${i > upTo ? 'still to come' : plural(c, 'log')}`} key={i}>
          <span className="meta" aria-hidden="true">
            {i > upTo || !c ? '' : c}
          </span>
          {i > upTo ? <span className="col-z" aria-hidden="true" /> : <span className="col-b" style={{ ['--h' as string]: (c / max).toFixed(3), ['--i' as string]: i }} aria-hidden="true" />}
          <span className="disp col-l" aria-hidden="true">
            {monthShort(i)[0]}
            <span className="col-x">{monthShort(i).slice(1)}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

export function YearBars({ years }: { years: { year: number; count: number }[] }) {
  if (!years.length) return <p className="cap">no dated logs yet.</p>
  const max = Math.max(1, ...years.map((y) => y.count))
  return (
    <div className="st-yrs-wrap" tabIndex={years.length > 10 ? 0 : undefined} aria-label={years.length > 10 ? 'Logs per year, scroll sideways' : undefined}>
      <div className={`cols st-yrs${years.length > 10 ? ' many' : ''}`} role="list">
        {years.map((y, i) => (
          <div className="col" role="listitem" aria-label={`${y.year}: ${plural(y.count, 'log')}`} key={y.year}>
            <span className="meta" aria-hidden="true">
              {y.count || ''}
            </span>
            <span className="col-b" style={{ ['--h' as string]: (y.count / max).toFixed(3), ['--i' as string]: Math.min(i, 12) }} aria-hidden="true" />
            <span className="disp col-l" aria-hidden="true">
              ’{String(y.year).slice(2)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------------- ranked bars: languages, countries, shows ---------------- */
export function RankBars({ items, word, unit = 'title', limit = 6 }: { items: { name: string; count: number; key?: string }[]; word: (name: string) => string; unit?: string; limit?: number }) {
  const top = items.slice(0, limit)
  const max = Math.max(1, ...top.map((r) => r.count))
  return (
    <ol className="bars st-bars" role="list">
      {top.map((r, i) => (
        <li key={r.key ?? r.name} aria-label={`${word(r.name)}, ${plural(r.count, unit)}`}>
          <span className="bar-l" aria-hidden="true">
            <b className="disp">{word(r.name)}</b>
            <span className="meta">{r.count.toLocaleString('en-GB')}</span>
          </span>
          <span className="bar" aria-hidden="true">
            <i style={{ ['--w' as string]: (r.count / max).toFixed(3), ['--i' as string]: i }} />
          </span>
        </li>
      ))}
    </ol>
  )
}

/** The shows block's bars: a show's title, its episodes. */
export function ShowBars({ shows, media }: { shows: ShowTally[]; media: Map<string, Media> }) {
  return <RankBars items={shows.map((s) => ({ key: s.mediaKey, name: media.get(s.mediaKey)?.title ?? 'a show', count: s.episodes }))} word={(n) => n.toLowerCase()} unit="episode" limit={5} />
}
