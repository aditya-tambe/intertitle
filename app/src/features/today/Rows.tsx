/**
 * Today's lower blocks (mockup today.js render): "this week." as a film strip, "because you loved X" as a row of
 * poster cards, and "your year so far" linking to /stats.
 */
import { useRef, type RefObject } from 'react'
import { Link } from 'react-router'
import { parseMediaKey, type Entry } from '../../db/db'
import { backdropUrl, posterUrl, useRecommendations } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { detailPathForKey } from '../../lib/routes'
import { Icon } from '../../look/Icon'
import { animOK } from '../../look/motion'
import { Marks, PosterCard } from '../../look/PosterCard'
import { Stars } from '../../look/Stars'
import { starWords } from '../../look/starText'
import { Img } from '../../look/type'
import { parseLocalDate } from '../../lib/dates'
import { DAYS, fmtDay } from './logic'
import type { TodayData } from './useToday'

/** Carousel buttons for mouse users (ui.js carButtons; shown only with a fine pointer by base.css). */
function CarButtons({ label, track }: { label: string; track: RefObject<HTMLDivElement | null> }) {
  const go = (dir: number) => {
    const tr = track.current
    if (tr) tr.scrollBy({ left: dir * tr.clientWidth * 0.8, behavior: animOK() ? 'smooth' : 'auto' })
  }
  return (
    <div className="car-btns">
      <button className="ibtn" type="button" aria-label={`Scroll ${label} back`} onClick={() => go(-1)}>
        <Icon name="back" />
      </button>
      <button className="ibtn" type="button" aria-label={`Scroll ${label} forward`} onClick={() => go(1)}>
        <span style={{ display: 'grid', transform: 'scaleX(-1)' }}>
          <Icon name="back" />
        </span>
      </button>
    </div>
  )
}

/* ---------------- this week. ---------------- */
export function WeekStrip({ d }: { d: TodayData }) {
  const track = useRef<HTMLDivElement>(null)
  const n = d.week.length
  const list = n ? d.week.slice(0, 14) : d.recent
  return (
    <section className="blk light week-blk car-host" aria-labelledby="wk-h">
      <div className="sec-head">
        <h2 className="disp" id="wk-h">
          this week.
        </h2>
        {list.length > 1 ? <CarButtons label="this week" track={track} /> : null}
      </div>
      <p className="cap">{n ? `${n} logged in the last seven days.` : 'quiet week. the films can wait. (they cannot.)'}</p>
      <div className="car">
        <div className="car-track strip" role="list" aria-label="Recent logs" ref={track}>
          {!n ? (
            <div role="listitem" className="fr-firstw">
              <button type="button" className="frame fr-first" data-open-log="">
                <span className="fr-img fr-dash" aria-hidden="true">
                  <Icon name="plus" />
                </span>
                <span className="fr-t">{d.entries.length ? 'the next one lands here.' : 'your first log lands here.'}</span>
              </button>
            </div>
          ) : null}
          {list.map((e) => (
            <Frame key={e.id} e={e} d={d} />
          ))}
        </div>
      </div>
    </section>
  )
}

function Frame({ e, d }: { e: Entry; d: TodayData }) {
  const t = d.info(e.mediaKey)
  const title = t?.title ?? '…'
  const day = parseLocalDate(e.watchedOn)
  const stars = (e.rating ?? 0) / 2
  const src = backdropUrl(t?.backdropPath, 'w780') ?? posterUrl(t?.posterPath, 'w500')
  return (
    <Link role="listitem" className="frame" to={detailPathForKey(e.mediaKey)} data-key={e.mediaKey} aria-label={`${title}, ${fmtDay(e.watchedOn, d.fd)}, ${starWords(stars)}`}>
      <span className="fr-img shape">{src ? <Img className="duo fade" src={src} alt="" loading="lazy" /> : null}</span>
      <span className="fr-cap">
        <b>
          {DAYS[day.getDay()]} {day.getDate()}
        </b>
        <Stars rating={stars} />
        <Marks liked={e.liked} rewatch={e.rewatch} />
      </span>
      <span className="fr-t">{title}</span>
    </Link>
  )
}

/* ---------------- because you loved ---------------- */
export function Loved({ d }: { d: TodayData }) {
  const track = useRef<HTMLDivElement>(null)
  const online = useOnline()
  const seed = d.lovedKey
  const p = seed ? parseMediaKey(seed) : null
  const recs = useRecommendations(online ? p?.type : undefined, p?.tmdbId)
  const t = seed ? d.info(seed) : undefined
  const list = (recs.data ?? []).filter((r) => !d.seen.has(r.key) && r.posterPath).slice(0, 10)
  if (!seed || !t || !list.length) return null
  return (
    <section className="blk dark loved-blk car-host" aria-labelledby="lv-h">
      <div className="sec-head">
        <h2 className="disp" id="lv-h">
          <span className="kick">because you loved</span> <span className="disp">{t.title.toLowerCase()}.</span>
        </h2>
        <CarButtons label="recommendations" track={track} />
      </div>
      <div className="car">
        <div className="car-track" role="list" aria-label={`More like ${t.title}`} ref={track}>
          {list.map((r) => (
            <div role="listitem" key={r.key}>
              <PosterCard mediaKey={r.key} title={r.title} year={r.year} posterPath={r.posterPath} sub={r.year ? String(r.year) : ''} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------------- your year ---------------- */
export function YearBlock({ d }: { d: TodayData }) {
  const { count, hours } = d.year
  return (
    <section className="blk light yr-blk">
      <Link className="yr-link" to="/stats">
        {count ? (
          <span className="disp yr-n">
            <b>{count}</b> {count === 1 ? 'log' : 'logs'}. <b>{hours}</b> {hours === 1 ? 'hour' : 'hours'}.
          </span>
        ) : (
          <span className="disp yr-n">
            your year starts with <b>one</b> log.
          </span>
        )}
        <span className="btn primary sm">
          your year so far <span className="arr" aria-hidden="true">→</span>
        </span>
      </Link>
    </section>
  )
}
