/**
 * Show page: seasons, each expanding to its episodes (loaded with useSeason). Every episode shows whether you've
 * watched it (its own entry, or covered by a season / whole-show entry) and a "log" that opens the log sheet on
 * that episode. "mark season watched" asks when, then logs the season in one go (undo-able; actions.ts).
 * The mockup has no seasons block; this one is built from its parts (.sec-head, .disp.h4, .meta, .btn.sm).
 */
import { useId, useMemo, useState } from 'react'
import type { Entry, Episode, Media, Season } from '../../db/db'
import { formatFullDate, isFuture, today } from '../../lib/dates'
import { plural } from '../../lib/text'
import { useSeason } from '../../lib/tmdb'
import { Icon } from '../../look/Icon'
import { openMenu } from '../../look/menuStore'
import { useOverlay } from '../../look/overlay'
import { Stars } from '../../look/Stars'
import { toast } from '../../look/toastStore'
import { dayChips, UNDATED_WORD } from '../log/draft'
import { markSeasonWatched, undoLogged, type SeasonWhen } from './actions'
import { episodeEntries, episodeState, hasAired, indexWatches, realSeasons, seasonProgress, showProgress, type WatchIndex } from './logic'

function EpisodeRow({ media, season, ep, idx }: { media: Media; season: number; ep: Episode; idx: WatchIndex }) {
  const o = useOverlay()
  const state = episodeState(idx, season, ep.number)
  const own = episodeEntries(idx, season, ep.number)
  const aired = hasAired(ep)
  const name = ep.name || `episode ${ep.number}`
  const meta = [aired ? (ep.airDate ? formatFullDate(ep.airDate).toLowerCase() : '') : ep.airDate ? `airs ${formatFullDate(ep.airDate).toLowerCase()}` : 'not aired yet', ep.runtime ? `${ep.runtime}m` : '']
    .filter(Boolean)
    .join(' · ')
  const stateText = state === 'logged' ? (own.length > 1 ? `watched ×${own.length}` : 'watched') : state === 'covered' ? 'watched with the season' : ''
  const rating = own[0]?.rating ? own[0].rating / 2 : 0
  return (
    <li className="fs-ep" data-state={state}>
      <span className="fs-no" aria-hidden="true">
        {ep.number}
      </span>
      <span className="fs-tx">
        <span className="fs-name">
          <span className="sr-only">{`episode ${ep.number}: `}</span>
          {name}
        </span>
        {meta || stateText ? (
          <span className="meta fs-meta">
            {stateText ? <b className="fs-st">{stateText}</b> : null}
            {stateText && meta ? ' · ' : ''}
            {meta}
          </span>
        ) : null}
      </span>
      <span className="fs-act">
        {rating ? <Stars rating={rating} /> : null}
        {state !== 'none' ? (
          <span className="fs-mark" aria-hidden="true">
            <Icon name="check" />
          </span>
        ) : null}
        <button
          className="btn ghost sm fs-log"
          type="button"
          disabled={!aired}
          aria-label={`${state === 'logged' ? 'log again' : 'log'}: season ${season}, episode ${ep.number}, ${name}`}
          onClick={() => o.openLog({ mediaKey: media.key, season, episode: ep.number })}
        >
          {state === 'logged' ? 'again' : 'log'}
        </button>
      </span>
    </li>
  )
}

function SeasonItem({ media, season, idx, entries, open, onToggle }: { media: Media; season: Season; idx: WatchIndex; entries: Entry[]; open: boolean; onToggle: () => void }) {
  const id = useId()
  const o = useOverlay()
  const q = useSeason(open ? media.tmdbId : undefined, open ? season.number : undefined)
  const [marking, setMarking] = useState(false)
  const p = seasonProgress(idx, season)
  const episodes: Episode[] | null = q.data?.episodes ?? (season.episodes?.length ? season.episodes : null)
  const upcoming = !!season.airDate && isFuture(season.airDate, today())
  const announced = !season.airDate && season.episodeCount === 0
  const sub = upcoming
    ? `coming ${formatFullDate(season.airDate!).toLowerCase()}`
    : announced
      ? 'announced. no date yet.'
      : [plural(season.episodeCount, 'episode'), season.airDate ? season.airDate.slice(0, 4) : ''].filter(Boolean).join(' · ')
  const pct = p.total ? Math.round((p.watched / p.total) * 100) : 0
  const label = season.name.toLowerCase()

  const mark = async (when: SeasonWhen) => {
    setMarking(true)
    try {
      const created = await markSeasonWatched(media.key, season.number, entries, episodes, when)
      if (created.length) {
        const one = created.length === 1 && created[0].episode == null
        toast(one ? `logged ${label}.` : `logged ${plural(created.length, 'episode')} of ${label}.`, {
          undo: () => void undoLogged(created.map((e) => e.id)),
          logged: true,
        })
      } else toast(`${label}: nothing left to mark.`)
    } finally {
      setMarking(false)
    }
  }
  // ask when first: most catch-ups are seasons watched long ago, which shouldn't land in this week
  const askWhen = (at: HTMLElement) => {
    const [[d0, w0], [d1, w1]] = dayChips()
    openMenu(
      [
        { label: w0, run: () => void mark({ on: d0 }) },
        { label: w1, run: () => void mark({ on: d1 }) },
        { label: UNDATED_WORD, run: () => void mark({ undated: true }) },
        { label: 'pick a day…', run: () => o.openLog({ mediaKey: media.key, season: season.number }) },
      ],
      { at, title: `when did you watch ${label}?` },
    )
  }

  return (
    <li className="fs-season">
      <h3 className="fs-h">
        <button type="button" className="fs-head" aria-expanded={open} aria-controls={`${id}-eps`} onClick={onToggle}>
          <span className="disp h4 fs-name-s">{label}</span>
          <span className="meta fs-sub">{sub}</span>
          <span className="meta fs-count">
            {p.watched}/{p.total}
            <span className="sr-only"> episodes watched</span>
          </span>
          <span className="fs-chev" aria-hidden="true">
            <Icon name="back" />
          </span>
          <span className="fs-bar" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </span>
        </button>
      </h3>
      {open ? (
        <div className="fs-body" id={`${id}-eps`}>
          <div className="fs-tools">
            {p.complete ? (
              <span className="kick">all watched.</span>
            ) : (
              <button className="btn ghost sm" type="button" aria-haspopup="menu" onClick={(e) => askWhen(e.currentTarget)} disabled={marking || upcoming || announced}>
                <Icon name="check" /> mark season watched
              </button>
            )}
          </div>
          {episodes ? (
            <ol className="fs-eps" aria-label={`${label} episodes`}>
              {episodes.map((ep) => (
                <EpisodeRow key={ep.number} media={media} season={season.number} ep={ep} idx={idx} />
              ))}
            </ol>
          ) : q.isError ? (
            <p className="cap">couldn't load the episodes. you can still mark the whole season.</p>
          ) : (
            <p className="cap" role="status">
              loading {label}…
            </p>
          )}
        </div>
      ) : null}
    </li>
  )
}

export function Seasons({ media, entries }: { media: Media; entries: Entry[] }) {
  const seasons = realSeasons(media)
  const idx = useMemo(() => indexWatches(entries), [entries])
  // until you open or close one, the season in progress (first partly watched) is open
  const [touched, setTouched] = useState<Set<number> | null>(null)
  const inProgress = seasons.find((s) => {
    const p = seasonProgress(idx, s)
    return p.watched > 0 && !p.complete
  })
  const open = touched ?? new Set(inProgress ? [inProgress.number] : [])
  if (!seasons.length) return null
  const total = showProgress(idx, seasons)
  const toggle = (n: number) => {
    const next = new Set(open)
    if (next.has(n)) next.delete(n)
    else next.add(n)
    setTouched(next)
  }
  return (
    <section className="blk light film-seasons" aria-labelledby="fs-h">
      <div className="sec-head">
        <h2 className="disp" id="fs-h">
          seasons.
        </h2>
        <p className="meta fs-total">
          {total.watched}/{total.total} episodes
        </p>
      </div>
      <ol className="fs-list">
        {seasons.map((s) => (
          <SeasonItem key={s.number} media={media} season={s} idx={idx} entries={entries} open={open.has(s.number)} onToggle={() => toggle(s.number)} />
        ))}
      </ol>
    </section>
  )
}
