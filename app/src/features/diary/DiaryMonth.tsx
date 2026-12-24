/**
 * One diary month as a printed calendar block (mockup diary.js monthHTML / row / featRow): a giant month name with
 * a count sticker, the year when it isn't this one, the month's most-loved poster on desktop, then the rows.
 * 5★ nights with art print as full-bleed feature rows (the month's first two). Memoised on a signature string so a
 * like on one row never re-renders 1,500 others.
 * A binge (a show's entries on one day) prints as one run row: the show, "S2·E1–E10", the count and the best rating,
 * over a little pile of posters. Tapping it opens the episode rows under it (Diary.tsx keeps which runs are open).
 * The "no date" section (entries saved as watched some time ago) prints last, its rows without a day numeral.
 */
import { memo } from 'react'
import { Link } from 'react-router'
import type { Entry, Media } from '../../db/db'
import { dayOf, MONTHS, parseLocalDate } from '../../lib/dates'
import { detailPathForKey } from '../../lib/routes'
import { mainTitle, unitLabel } from '../../lib/text'
import { backdropUrl, posterUrl } from '../../lib/tmdb'
import { Icon } from '../../look/Icon'
import { Marks } from '../../look/PosterCard'
import { Stars } from '../../look/Stars'
import { Badge, Giant, HeroArt, Img } from '../../look/type'
import { twoLines } from '../../look/fit'
import { rowEntries, rowsPhrase, runCount, runLabel, runSummary, tallyRows, type DiaryRow, type DiaryRun } from './filter'

export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
const FULL_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const
export const monthName = (m: number) => MONTHS[m].toLowerCase()
const pad2 = (n: number) => String(n).padStart(2, '0')

export interface MonthData {
  key: string // "YYYY-MM", or "undated"
  year: number
  month: number
  /** Every entry in the block, diary order. */
  entries: Entry[]
  /** What prints: entries, with binges folded into runs. */
  rows: DiaryRow[]
  /** The "no date" section. */
  undated?: boolean
}

/** The block's heading words: "december" or "no date". */
export const blockName = (g: Pick<MonthData, 'month' | 'undated'>) => (g.undated ? 'no date' : monthName(g.month))

/**
 * Entries that print as feature rows: per month, the two earliest-watched 5★ entries that have art. Only single rows
 * in dated months (a binge's episodes and the "no date" section never print as features).
 */
export function featureSet(months: MonthData[], media: Map<string, Media> | undefined): Set<string> {
  const out = new Set<string>()
  for (const g of months) {
    if (g.undated) continue
    g.rows
      .flatMap((r) => (r.kind === 'entry' ? [r.entry] : []))
      .filter((e) => {
        const m = e.rating === 10 ? media?.get(e.mediaKey) : undefined
        return !!m && !!(m.backdropPath || m.posterPath)
      })
      .sort((a, b) => (a.watchedOn < b.watchedOn ? -1 : a.watchedOn > b.watchedOn ? 1 : a.accession - b.accession))
      .slice(0, 2)
      .forEach((e) => out.add(e.id))
  }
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
  /** In the "no date" section: no day numeral. */
  nodate?: boolean
}

function Under({ liked, run }: { liked: boolean; run?: { open: boolean } }) {
  return (
    <div className="sr-under" aria-hidden="true">
      <span className="sr-like">
        <Icon name="heart" />
        <b>{liked ? 'unlove' : 'love'}{run ? ' all' : ''}</b>
      </span>
      <span className="sr-acts">
        <button type="button" data-act="edit" tabIndex={-1}>
          <Icon name={run ? 'arrow' : 'pencil'} />
          <b>{run ? (run.open ? 'fold' : 'open') : 'edit'}</b>
        </button>
        <button type="button" data-act="del" tabIndex={-1}>
          <Icon name="trash" />
          <b>{run ? 'delete all' : 'delete'}</b>
        </button>
      </span>
    </div>
  )
}

/** What a screen reader hears after the title: the year and when it was watched. */
function whenWords(watchedOn: string, nodate: boolean | undefined): string {
  if (nodate) return 'watched some time ago'
  const d = parseLocalDate(watchedOn)
  return `logged ${FULL_DAYS[d.getDay()]} ${dayOf(watchedOn)} ${monthName(d.getMonth())}`
}

function SrWhen({ e, m, nodate }: RowProps) {
  return <span className="sr-only">{`, ${m?.year ?? ''}, ${whenWords(e.watchedOn, nodate)}`}</span>
}

function Day({ on }: { on: string }) {
  const d = parseLocalDate(on)
  return (
    <span className="dday" aria-hidden="true">
      <span className="disp dnum knock">{pad2(d.getDate())}</span>
      <span className="kick dwd">{DAYS[d.getDay()]}</span>
    </span>
  )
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

function Row({ e, m, nodate }: RowProps) {
  const title = m?.title ?? 'untitled'
  const rev = reviewText(e)
  return (
    <li className={`swipe-row drow-n${e.rewatch ? ' rw' : ''}${nodate ? ' nodate' : ''}`} data-uid={e.id} data-key={e.mediaKey}>
      <Under liked={e.liked} />
      <div className="sr-top">
        {nodate ? null : <Day on={e.watchedOn} />}
        <span className="dpw" aria-hidden="true">
          <span className="shape dposter">{m?.posterPath ? <Img className="fade" src={posterUrl(m.posterPath, 'w185') ?? undefined} alt="" loading="lazy" /> : null}</span>
          {e.rewatch ? <span className="sticker stk stamp">again.</span> : null}
        </span>
        <div className="dmain">
          <Link className="disp dtitle pc-link" to={detailPathForKey(e.mediaKey)} data-key={e.mediaKey} draggable={false}>
            {title}
            <SrWhen e={e} m={m} nodate={nodate} />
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

/** An episode's name, when the show's season has been opened before (cached on the media row). */
function episodeName(e: Entry, m: Media | undefined): string {
  if (e.season == null || e.episode == null) return ''
  return m?.seasons?.find((s) => s.number === e.season)?.episodes?.find((x) => x.number === e.episode)?.name ?? ''
}

/** One entry inside an open run: the unit is the title (the run row above already names the show and the day). */
function EpRow({ e, m, runId, k, nodate }: RowProps & { runId: string; k: number }) {
  const title = m?.title ?? 'untitled'
  const unit = unitLabel(e) || 'series'
  const name = episodeName(e, m)
  const rev = reviewText(e)
  return (
    <li className="swipe-row drow-n run-ep" data-uid={e.id} data-key={e.mediaKey} data-run-of={runId} style={{ ['--k' as string]: Math.min(k, 12) }}>
      <Under liked={e.liked} />
      <div className="sr-top">
        <span className="ep-thread" aria-hidden="true" />
        <div className="dmain">
          <Link className="disp dtitle ep-t" to={detailPathForKey(e.mediaKey)} data-key={e.mediaKey} draggable={false}>
            {unit}
            <span className="sr-only">{`, ${title}${name ? `, ${name}` : ''}, ${whenWords(e.watchedOn, nodate)}`}</span>
          </Link>
          <span className="dmeta">
            {name ? (
              <span className="meta ep-name" aria-hidden="true">
                {name}
              </span>
            ) : null}
            <Stars rating={(e.rating ?? 0) / 2} />
            <Marks liked={e.liked} rewatch={e.rewatch} />
          </span>
          {rev ? <p className="drev">{rev}</p> : null}
        </div>
        <button className="ibtn bare dmore" type="button" data-rowmenu="" aria-label={`Actions for ${title} ${unit}`}>
          <Icon name="dots" />
        </button>
      </div>
    </li>
  )
}

/** A binge folded into one row; tapping it opens the episodes under it. */
function RunRow({ run, m, open, nodate }: { run: DiaryRun; m: Media | undefined; open: boolean; nodate?: boolean }) {
  const title = m?.title ?? 'untitled'
  const s = runSummary(run.entries)
  const label = runLabel(run.entries)
  const count = runCount(run.entries)
  const mixed = new Set(run.entries.map((e) => e.rating ?? 0)).size > 1
  const poster = m?.posterPath ? posterUrl(m.posterPath, 'w185') : null
  return (
    <li className={`swipe-row drow-n drun${open ? ' run-open' : ''}${nodate ? ' nodate' : ''}`} data-uid={run.id} data-key={run.mediaKey}>
      <Under liked={s.allLiked} run={{ open }} />
      <div className="sr-top">
        {nodate ? null : <Day on={run.watchedOn} />}
        <span className="dpw run-pile" aria-hidden="true">
          <span className="shape dposter run-sheet" />
          <span className="shape dposter run-sheet" />
          <span className="shape dposter">{poster ? <Img className="fade" src={poster} alt="" loading="lazy" /> : null}</span>
          <span className="sticker stk stamp run-x">×{run.entries.length}</span>
        </span>
        <div className="dmain">
          <button type="button" className="disp dtitle run-t" data-runtoggle="" aria-expanded={open} draggable={false}>
            {title}
            <span className="sr-only">{`, ${label}, ${count}, ${whenWords(run.watchedOn, nodate)}`}</span>
          </button>
          <span className="dmeta">
            <span className="meta">{[m?.year ? String(m.year) : '', label].filter(Boolean).join(' · ')}</span>
            {s.best != null ? (
              <span className="run-stars">
                {mixed ? (
                  <span className="meta run-best">
                    best<span className="sr-only"> rating:</span>
                  </span>
                ) : null}
                <Stars rating={s.best / 2} />
              </span>
            ) : null}
            <Marks liked={s.anyLiked} rewatch={s.anyRewatch} />
          </span>
          <span className="run-n" aria-hidden="true">
            {count}
            <span className="run-chev">▾</span>
          </span>
        </div>
        <button className="ibtn bare dmore" type="button" data-rowmenu="" aria-label={`Actions for ${title}, ${count}`}>
          <Icon name="dots" />
        </button>
      </div>
    </li>
  )
}

function FeatRow({ e, m }: RowProps) {
  const d = parseLocalDate(e.watchedOn)
  const title = m?.title ?? 'untitled'
  const art = m?.backdropPath ? backdropUrl(m.backdropPath, 'w1280') : posterUrl(m?.posterPath, 'w780')
  const rev = reviewText(e)
  return (
    <li className="swipe-row feat" data-uid={e.id} data-key={e.mediaKey}>
      <Under liked={e.liked} />
      <div className="sr-top feat-top">
        <div className="feat-art">
          <span className={`shape feat-img${m?.backdropPath ? '' : ' is-poster'}`} aria-hidden="true">
            {art ? <Img className="fade" src={art} alt="" loading="lazy" /> : null}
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
  /** Runs that are open (their episode rows show). */
  open: ReadonlySet<string>
  /** The desktop side poster (≥1000px only, so phones don't fetch it). */
  wide: boolean
  thisYear: number
  /** Changes whenever anything this block prints changes. */
  sig: string
}

function MonthBlock({ g, index, feats, media, open, wide, thisYear }: DiaryMonthProps) {
  const lov = mostLoved(g.entries)
  const lm = lov ? media?.get(lov.mediaKey) : undefined
  const side = wide && lm?.posterPath ? posterUrl(lm.posterPath, 'w342') : null
  const name = blockName(g)
  const tally = tallyRows(g.rows)
  return (
    <section
      className={`blk ${index % 2 ? 'light' : 'dark'} month dmonth${g.undated ? ' d-undated' : ''}`}
      id={`m-${g.key}`}
      data-month={g.key}
      aria-labelledby={`mh-${g.key}`}
    >
      {index ? <div className="perf" aria-hidden="true" /> : null}
      <div className="m-side">
        <div className="m-head">
          <Giant
            text={`${name}.`}
            as="h2"
            fit={0.99}
            max={190}
            id={`mh-${g.key}`}
            lazy
            label={g.undated ? 'no date' : `${name} ${g.year}`}
          />
          <span className="sticker stk m-count" role="img" aria-label={rowsPhrase(tally)}>
            <b className="disp">{tally.rows}</b>
          </span>
        </div>
        {g.undated ? <p className="cap m-yr">watched some time ago. kept out of the months and the year.</p> : g.year !== thisYear ? <p className="kick m-yr">{g.year}</p> : null}
        {side ? (
          <div className="m-art">
            <HeroArt src={side} shape="rect" bleed="bottom" tilt={-3} w="160px" wD="160px" shapeClass />
          </div>
        ) : null}
      </div>
      <ol className="drows" role="list">
        {g.rows.map((r) => {
          if (r.kind === 'run') {
            const m = media?.get(r.mediaKey)
            const isOpen = open.has(r.id)
            return [
              <RunRow key={r.id} run={r} m={m} open={isOpen} nodate={g.undated} />,
              ...(isOpen ? r.entries.map((e, k) => <EpRow key={e.id} e={e} m={m} runId={r.id} k={k} nodate={g.undated} />) : []),
            ]
          }
          const e = r.entry
          return feats.has(e.id) ? <FeatRow key={e.id} e={e} m={media?.get(e.mediaKey)} /> : <Row key={e.id} e={e} m={media?.get(e.mediaKey)} nodate={g.undated} />
        })}
      </ol>
    </section>
  )
}

export const DiaryMonth = memo(MonthBlock, (a, b) => a.sig === b.sig && a.index === b.index && a.wide === b.wide && a.thisYear === b.thisYear)

/** What a month block prints: ids, edits, feature rows, open runs and the media each row shows. */
export function monthSig(g: MonthData, feats: Set<string>, media: Map<string, Media> | undefined, open: ReadonlySet<string>): string {
  const one = (e: Entry) => `${e.id}:${e.updatedAt}:${feats.has(e.id) ? 1 : 0}:${media?.get(e.mediaKey)?.fetchedAt ?? 0}`
  return g.rows.map((r) => (r.kind === 'run' ? `[${r.id}:${open.has(r.id) ? 1 : 0}|${rowEntries(r).map(one).join(',')}]` : one(r.entry))).join(',')
}
