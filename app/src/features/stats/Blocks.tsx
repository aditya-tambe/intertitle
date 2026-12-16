/**
 * The typographic charts of "your year" (mockup stats.js): giant number lines, directors as type sized by rank
 * (with their TMDB portrait in the coin, else the poster of your best film of theirs, else an initial), decades as
 * a film strip, genres as stickers, ratings as stacks of punched ticket stubs, weekdays as columns.
 * Every chart is normalised to its own maximum, so a 2,000-film import and a ten-film year both read.
 */
import { useLayoutEffect, useRef } from 'react'
import { useQueries } from '@tanstack/react-query'
import type { Media } from '../../db/db'
import { imageUrl, posterUrl, tmdb } from '../../lib/tmdb'
import { plural } from '../../lib/text'
import { useMediaQuery } from '../../lib/useMedia'
import type { WeekStart } from '../../lib/dates'
import { fitGiant, twoLines } from '../../look/fit'
import { wob } from '../../look/motion'
import { starWords } from '../../look/starText'
import { Giant, Img } from '../../look/type'
import type { DecadeCount, Ranked } from './compute'
import { genreWord } from './year'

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
  // a phone prints each name on one line, fitted to the row (two-line names read as two people, E7)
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
              {src ? <Img className={face ? 'fade' : 'duo fade'} src={src} alt="" loading="lazy" style={face ? undefined : { filter: 'var(--lv,) url(#duo)' }} /> : <span className="coin-i">{d.name[0]?.toLowerCase()}</span>}
            </span>
            <Giant text={desk ? twoLines(d.name.toLowerCase(), 13) : d.name.toLowerCase()} as="span" fit={0.9} max={DIR_SIZES[rk]} maxD={DIR_SIZES_D[rk]} className="dir-n" label={d.name} />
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
          {top?.posterPath ? <Img className="duo fade" src={posterUrl(top.posterPath, 'w342') ?? undefined} alt="" loading="lazy" /> : null}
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
