/**
 * Search pieces, in the mockup's markup (search.js): diary rows, the person row, the top-result card, moods,
 * the skeleton. SearchOverlay.tsx puts them together.
 */
import { Link } from 'react-router'
import type { Entry, Media } from '../../db/db'
import { daysBetween, formatShortDate, today, yearOf } from '../../lib/dates'
import { backdropUrl, imageUrl, posterUrl } from '../../lib/tmdb'
import { detailPathForKey } from '../../lib/routes'
import { Icon } from '../../look/Icon'
import { Img } from '../../look/type'
import { Marks } from '../../look/PosterCard'
import { Stars } from '../../look/Stars'
import type { Hit } from './api'
import type { MOODS } from './rank'

/* ---------------- formatting (core.js fmtDay / fmtRuntime) ---------------- */

function fmtDay(s: string): string {
  const n = daysBetween(s, today())
  if (n === 0) return 'today'
  if (n === 1) return 'yesterday'
  return `${formatShortDate(s).toLowerCase()}${yearOf(s) !== yearOf(today()) ? ` ${yearOf(s)}` : ''}`
}

function fmtRuntime(m?: number | null): string {
  if (!m) return ''
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

/* ---------------- a diary row ---------------- */

export function DiaryRow({ entry, media }: { entry: Entry; media: Media }) {
  const src = posterUrl(media.posterPath, 'w185')
  return (
    <Link className="drow" to={detailPathForKey(entry.mediaKey)} data-key={entry.mediaKey} aria-label={`${media.title}${media.year ? `, ${media.year}` : ''}, logged ${fmtDay(entry.watchedOn)}`}>
      <span className="shape dthumb">{src ? <Img className="duo fade" src={src} alt="" loading="lazy" /> : null}</span>
      <span className="dmain">
        <b className="disp h4">{media.title}</b>
        <span className="meta">
          {fmtDay(entry.watchedOn)} <Stars rating={(entry.rating ?? 0) / 2} /> <Marks liked={entry.liked} rewatch={entry.rewatch} />
        </span>
      </span>
      <span className="arr" aria-hidden="true">
        →
      </span>
    </Link>
  )
}

/* ---------------- a person ---------------- */

export interface PersonRowData {
  name: string
  id: number | null
  profilePath: string | null
  /** Your diary titles they directed / are in; your list titles with them. */
  dirN: number
  castN: number
  listed: boolean
}

export function PersonRow({ p, onPick }: { p: PersonRowData; onPick: (p: PersonRowData) => void }) {
  const cap = p.dirN ? `directed ${p.dirN} in your diary →` : p.castN ? `in ${p.castN} of your diary →` : p.listed ? 'on your list →' : 'everything they made →'
  const src = imageUrl(p.profilePath, 'w185')
  return (
    <button className="sx-person" type="button" data-person={p.name} data-pid={p.id ?? ''} aria-label={`Show films with ${p.name}`} onClick={() => onPick(p)}>
      <span className="sxp-face circ">
        {src ? (
          <Img className="duo fade" src={src} alt="" />
        ) : (
          <b aria-hidden="true">{initials(p.name)}</b>
        )}
      </span>
      <span className="sxp-txt">
        <span className="disp sxp-name knock">{p.name.toLowerCase()}.</span>
        <span className="cap">{cap}</span>
      </span>
    </button>
  )
}

/* ---------------- the top result ---------------- */

export interface TopCardProps {
  hit: Hit
  /** Full details when known (runtime, director, seasons). */
  details?: Media
  /** Your entries for it, newest first. */
  mine: Entry[]
  onLog: () => void
}

export function TopCard({ hit, details, mine, onLog }: TopCardProps) {
  const isTv = hit.type === 'tv'
  const year = hit.year ?? details?.year
  const meta = isTv ? [year, tvMeta(details)] : [year, fmtRuntime(details?.runtime), details?.directors?.[0]]
  const art = backdropUrl(hit.backdropPath ?? details?.backdropPath, 'w780') ?? posterUrl(hit.posterPath, 'w780')
  const poster = posterUrl(hit.posterPath ?? details?.posterPath, 'w342')
  return (
    <article className="tile light sx-topcard" data-key={hit.key}>
      <Link className="stc-link" to={detailPathForKey(hit.key)} data-key={hit.key} aria-label={`Top result: ${hit.title}${year ? `, ${year}` : ''}`}>
        <span className="stc-art shape">{art ? <Img className="duo fade" src={art} alt="" /> : null}</span>
        <span className="stc-poster shape">{poster ? <Img className="duo fade" src={poster} alt="" /> : null}</span>
        <span className="kick stc-k">top result{isTv ? ' · series' : ''}</span>
        <span className="disp stc-t">{hit.title}</span>
        <span className="meta stc-m">
          {meta.filter(Boolean).join(' · ')}
          {mine.length ? ` · on your diary ×${mine.length}` : ''}
        </span>
      </Link>
      <div className="stc-act">
        <button className="btn popb sm" type="button" data-open-log={hit.key} onClick={(e) => (e.preventDefault(), onLog())}>
          log it <Icon name="plus" />
        </button>
        {mine.length ? (
          <span className="cap">
            <Stars rating={(mine[0].rating ?? 0) / 2} /> {fmtDay(mine[0].watchedOn)}
          </span>
        ) : null}
      </div>
    </article>
  )
}

function tvMeta(m?: Media): string {
  if (!m) return ''
  const n = m.numberOfSeasons ?? m.seasons?.length
  const st = m.status ? (m.status === 'Ended' || m.status === 'Canceled' ? 'ended' : 'ongoing') : ''
  return [n ? `${n} season${n === 1 ? '' : 's'}` : '', st].filter(Boolean).join(' · ')
}

/* ---------------- moods (zero state) ---------------- */


export function MoodTile({ mood, i, onPick }: { mood: (typeof MOODS)[number]; i: number; onPick: (genre: number) => void }) {
  const [a, b] = mood.word.split('|')
  const src = backdropUrl(mood.art, 'w780')
  return (
    <button type="button" className={`mood tile ${i % 2 ? 'light' : 'deepbg'}`} data-mood={mood.genre} style={{ ['--i' as string]: i }} onClick={() => onPick(mood.genre)}>
      <span className={`mood-art shape ${mood.shape}`}>{src ? <Img className="duo fade" src={src} alt="" loading="lazy" /> : null}</span>
      <span className="mood-w disp knock">
        {a}
        {b ? (
          <>
            <br />
            {b}
          </>
        ) : null}
      </span>
    </button>
  )
}

/* ---------------- skeleton ---------------- */

export const SkeletonTop = () => <div className="sk sk-top" />
export const SkeletonGrid = () => (
  <>
    {Array.from({ length: 9 }, (_, i) => (
      <div className="sk sk-p" data-key="sk" key={i} />
    ))}
  </>
)
