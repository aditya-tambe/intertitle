/**
 * One diary month as a printed calendar block (mockup diary.js monthHTML / row / featRow): a giant month name with
 * a count sticker, the year when it isn't this one, the month's most-loved poster on desktop, then the rows.
 * 5★ nights with art print as full-bleed feature rows (the month's first two). Memoised on a signature string so a
 * like on one row never re-renders 1,500 others.
 */
import { memo } from 'react'
import { Link } from 'react-router'
import type { Entry, Media } from '../../db/db'
import { dayOf, MONTHS, parseLocalDate } from '../../lib/dates'
import { detailPathForKey } from '../../lib/routes'
import { mainTitle, plural, unitLabel } from '../../lib/text'
import { backdropUrl, posterUrl } from '../../lib/tmdb'
import { Icon } from '../../look/Icon'
import { Marks } from '../../look/PosterCard'
import { Stars } from '../../look/Stars'
import { Badge, Giant, HeroArt, Img } from '../../look/type'
import { twoLines } from '../../look/fit'

export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
const FULL_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const
export const monthName = (m: number) => MONTHS[m].toLowerCase()
const pad2 = (n: number) => String(n).padStart(2, '0')

export interface MonthData {
  key: string // "YYYY-MM"
  year: number
  month: number
  entries: Entry[]
}

/** Entries that print as feature rows: per month, the two earliest-watched 5★ entries that have art. */
export function featureSet(entries: Entry[], media: Map<string, Media> | undefined): Set<string> {
  const by = new Map<string, Entry[]>()
  for (const e of entries) {
    if (e.rating !== 10) continue
    const m = media?.get(e.mediaKey)
    if (!m || !(m.backdropPath || m.posterPath)) continue
    const k = e.watchedOn.slice(0, 7)
    const list = by.get(k)
    if (list) list.push(e)
    else by.set(k, [e])
  }
  const out = new Set<string>()
  by.forEach((list) =>
    list
      .sort((a, b) => (a.watchedOn < b.watchedOn ? -1 : a.watchedOn > b.watchedOn ? 1 : a.accession - b.accession))
      .slice(0, 2)
      .forEach((e) => out.add(e.id)),
  )
  return out
}

/** Highest rating, then loved, then most recent (the month's side art). */
function mostLoved(list: Entry[]): Entry | undefined {
  return list
    .slice()
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(b.liked) - Number(a.liked) || (a.watchedOn < b.watchedOn ? 1 : -1))[0]
}

interface RowProps {
  e: Entry
  m: Media | undefined
}

function Under({ liked }: { liked: boolean }) {
  return (
    <div className="sr-under" aria-hidden="true">
      <span className="sr-like">
        <Icon name="heart" />
        <b>{liked ? 'unlove' : 'love'}</b>
      </span>
      <span className="sr-acts">
        <button type="button" data-act="edit" tabIndex={-1}>
          <Icon name="pencil" />
          <b>edit</b>
        </button>
        <button type="button" data-act="del" tabIndex={-1}>
          <Icon name="trash" />
          <b>delete</b>
        </button>
      </span>
    </div>
  )
}

function SrWhen({ e, m }: RowProps) {
  const d = parseLocalDate(e.watchedOn)
  return <span className="sr-only">{`, ${m?.year ?? ''}, logged ${FULL_DAYS[d.getDay()]} ${dayOf(e.watchedOn)} ${monthName(d.getMonth())}`}</span>
}

function Meta({ e, m }: RowProps) {
  const unit = unitLabel(e)
  const bits = [m?.year ? String(m.year) : '', e.mediaKey.startsWith('tv:') ? (unit || 'series') : ''].filter(Boolean).join(' · ')
  return (
    <span className="dmeta">
      {bits ? <span className="meta">{bits}</span> : null}
      <Stars rating={(e.rating ?? 0) / 2} />
      <Marks liked={e.liked} rewatch={e.rewatch} />
    </span>
  )
}

const reviewText = (e: Entry) => (e.review.trim() ? (e.spoilers ? 'review hidden: spoilers.' : e.review.trim()) : '')

function Row({ e, m }: RowProps) {
  const d = parseLocalDate(e.watchedOn)
  const title = m?.title ?? 'untitled'
  const rev = reviewText(e)
  return (
    <li className={`swipe-row drow-n${e.rewatch ? ' rw' : ''}`} data-uid={e.id} data-key={e.mediaKey}>
      <Under liked={e.liked} />
      <div className="sr-top">
        <span className="dday" aria-hidden="true">
          <span className="disp dnum knock">{pad2(d.getDate())}</span>
          <span className="kick dwd">{DAYS[d.getDay()]}</span>
        </span>
        <span className="dpw" aria-hidden="true">
          <span className="shape dposter">{m?.posterPath ? <Img className="duo fade" src={posterUrl(m.posterPath, 'w185') ?? undefined} alt="" loading="lazy" /> : null}</span>
          {e.rewatch ? <span className="sticker stk stamp">again.</span> : null}
        </span>
        <div className="dmain">
          <Link className="disp dtitle pc-link" to={detailPathForKey(e.mediaKey)} data-key={e.mediaKey} draggable={false}>
            {title}
            <SrWhen e={e} m={m} />
          </Link>
          <Meta e={e} m={m} />
          {rev ? <p className="drev">{rev}</p> : null}
        </div>
        <button className="ibtn bare dmore" type="button" data-rowmenu="" aria-label={`Actions for ${title}`}>
          <Icon name="dots" />
        </button>
      </div>
    </li>
  )
}

function FeatRow({ e, m }: RowProps) {
  const d = parseLocalDate(e.watchedOn)
  const title = m?.title ?? 'untitled'
  const art = m?.backdropPath ? backdropUrl(m.backdropPath, 'w780') : posterUrl(m?.posterPath, 'w780')
  const rev = reviewText(e)
  return (
    <li className="swipe-row feat" data-uid={e.id} data-key={e.mediaKey}>
      <Under liked={e.liked} />
      <div className="sr-top feat-top">
        <div className="feat-art">
          <span className={`shape feat-img${m?.backdropPath ? '' : ' is-poster'}`} aria-hidden="true">
            {art ? <Img className="duo fade" src={art} alt="" loading="lazy" /> : null}
          </span>
          <span className="disp dnum knock" aria-hidden="true">
            {pad2(d.getDate())}
          </span>
          <Badge text="★★★★★ ✶ ★★★★★ ✶ " className="alt feat-badge" len={250} />
          <Link className="dtitle feat-t" to={detailPathForKey(e.mediaKey)} data-key={e.mediaKey} draggable={false}>
            <Giant text={twoLines(mainTitle(title, 30))} as="span" fit={0.92} max={34} maxD={48} className="over" lazy label={title} />
            <SrWhen e={e} m={m} />
            <span className="sr-only">, five stars</span>
          </Link>
        </div>
        <div className="feat-foot">
          <Meta e={e} m={m} />
          {rev ? <p className="feat-rev">{e.spoilers ? rev : `“${rev}”`}</p> : null}
        </div>
        <button className="ibtn bare dmore" type="button" data-rowmenu="" aria-label={`Actions for ${title}`}>
          <Icon name="dots" />
        </button>
      </div>
    </li>
  )
}

export interface DiaryMonthProps {
  g: MonthData
  index: number
  feats: Set<string>
  media: Map<string, Media> | undefined
  /** The desktop side poster (≥1000px only, so phones don't fetch it). */
  wide: boolean
  thisYear: number
  /** Changes whenever anything this block prints changes. */
  sig: string
}

function MonthBlock({ g, index, feats, media, wide, thisYear }: DiaryMonthProps) {
  const lov = mostLoved(g.entries)
  const lm = lov ? media?.get(lov.mediaKey) : undefined
  const side = wide && lm?.posterPath ? posterUrl(lm.posterPath, 'w342') : null
  const n = g.entries.length
  return (
    <section className={`blk ${index % 2 ? 'light' : 'dark'} month dmonth`} id={`m-${g.key}`} data-month={g.key} aria-labelledby={`mh-${g.key}`}>
      {index ? <div className="perf" aria-hidden="true" /> : null}
      <div className="m-side">
        <div className="m-head">
          <Giant text={`${monthName(g.month)}.`} as="h2" fit={0.99} max={190} id={`mh-${g.key}`} lazy label={`${monthName(g.month)} ${g.year}`} />
          <span className="sticker stk m-count" role="img" aria-label={plural(n, 'log')}>
            <b className="disp">{n}</b>
          </span>
        </div>
        {g.year !== thisYear ? <p className="kick m-yr">{g.year}</p> : null}
        {side ? (
          <div className="m-art">
            <HeroArt src={side} shape="rect" bleed="bottom" tilt={-3} w="160px" wD="160px" shapeClass />
          </div>
        ) : null}
      </div>
      <ol className="drows" role="list">
        {g.entries.map((e) => (feats.has(e.id) ? <FeatRow key={e.id} e={e} m={media?.get(e.mediaKey)} /> : <Row key={e.id} e={e} m={media?.get(e.mediaKey)} />))}
      </ol>
    </section>
  )
}

export const DiaryMonth = memo(MonthBlock, (a, b) => a.sig === b.sig && a.index === b.index && a.wide === b.wide && a.thisYear === b.thisYear)

/** What a month block prints: ids, edits, feature rows and the media each row shows. */
export function monthSig(g: MonthData, feats: Set<string>, media: Map<string, Media> | undefined): string {
  return g.entries.map((e) => `${e.id}:${e.updatedAt}:${feats.has(e.id) ? 1 : 0}:${media?.get(e.mediaKey)?.fetchedAt ?? 0}`).join(',')
}
