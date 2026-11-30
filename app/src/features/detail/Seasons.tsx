/**
 * Show page: the season list with progress (watched / total), expanding to the
 * episodes. Each episode has a check that quick-logs (an entry with season +
 * episode, no rating) or un-logs it; long-press (or right-click, or the star
 * button) opens the Log sheet on that episode to rate it. "Mark season
 * watched" logs every aired episode still missing.
 */
import { useEffect, useId, useMemo, useState } from 'react'
import type { Entry, Episode, Media, Season } from '../../db/db'
import { getSeasonEpisodes } from '../../db/media'
import { restoreEntry, deleteEntry } from '../../db/entries'
import { useLogSheet } from '../../components/logSheet'
import { formatFullDate, isFuture, today } from '../../lib/dates'
import { plural, pad4 } from '../../lib/text'
import { useLongPress } from '../../lib/useLongPress'
import { useOnline } from '../../lib/useOnline'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { IconButton } from '../../ui/IconButton'
import { Rating } from '../../ui/Rating'
import { useToast } from '../../ui/Toast'
import { LeaderRing, SectionHeader } from '../../ui/bits'
import { logEpisode, markSeasonWatched, undoLogged, unlogEpisode } from './actions'
import { episodeEntries, episodeState, hasAired, indexWatches, realSeasons, seasonProgress, showProgress, type EpisodeState, type WatchIndex } from './logic'

const unit = (s: number, e: number) => `S${s}·E${e}`

function Progress({ watched, total }: { watched: number; total: number }) {
  const pct = total > 0 ? Math.round((watched / total) * 100) : 0
  return (
    <span className="dt-progress" aria-hidden="true">
      <span className="type-caption tnum text-ink-2">
        {watched} / {total}
      </span>
      <span className="dt-track">
        <i style={{ width: `${pct}%` }} />
      </span>
    </span>
  )
}

function EpisodeRow({ media, season, ep, state, own }: { media: Media; season: number; ep: Episode; state: EpisodeState; own: Entry[] }) {
  const log = useLogSheet()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [pop, setPop] = useState(false)
  const label = unit(season, ep.number)
  const aired = hasAired(ep)
  const rate = () => log.open({ mediaKey: media.key, season, episode: ep.number })
  const lp = useLongPress(aired ? rate : undefined)

  const toggle = async () => {
    if (busy || !aired) return
    setBusy(true)
    try {
      if (state === 'logged') {
        const id = await unlogEpisode(own, season, ep.number)
        if (id) toast.show({ text: `Unlogged ${label}`, action: { label: 'Undo', onClick: () => void restoreEntry(id) } })
      } else {
        const e = await logEpisode(media.key, season, ep.number)
        setPop(true)
        toast.show({ text: `Logged ${label} · No. ${pad4(e.accession)}`, action: { label: 'Undo', onClick: () => void deleteEntry(e.id) } })
      }
    } finally {
      setBusy(false)
    }
  }

  const stateText = state === 'logged' ? 'watched' : state === 'covered' ? 'watched with the season' : 'not watched'
  const meta = [aired ? (ep.airDate ? formatFullDate(ep.airDate) : '') : ep.airDate ? `Airs ${formatFullDate(ep.airDate)}` : 'Not aired yet', ep.runtime ? `${ep.runtime} min` : '']
    .filter(Boolean)
    .join(' · ')
  const last = own[0]

  return (
    <li className="ep-row">
      <button
        type="button"
        className={`ep-check${pop ? ' is-pop' : ''}`}
        data-state={state}
        aria-pressed={state === 'logged'}
        aria-label={`${label}, ${ep.name || 'Episode'}: ${stateText}. ${state === 'logged' ? 'Press to un-log' : 'Press to log'}; long-press to rate.`}
        disabled={!aired}
        aria-busy={busy || undefined}
        onClick={toggle}
        onAnimationEnd={() => setPop(false)}
        {...lp}
      >
        <span className="box" aria-hidden="true">
          <Icon name="check" size={16} />
        </span>
      </button>
      <span className="no type-caption tnum text-muted" aria-hidden="true">
        {ep.number}
      </span>
      <span className="tx">
        <span className="type-body clamp-2 text-ink">{ep.name || `Episode ${ep.number}`}</span>
        {meta && <span className="type-caption text-muted">{meta}</span>}
      </span>
      <span className="rc">
        {last && <Rating entry={last} size={14} />}
        {own.length > 1 && <span className="type-caption text-muted">×{own.length}</span>}
        {aired && <IconButton label={`Rate ${label}`} icon="star" size={16} onClick={rate} />}
      </span>
    </li>
  )
}

function SeasonItem({ media, season, idx, entries, open, onToggle }: { media: Media; season: Season; idx: WatchIndex; entries: Entry[]; open: boolean; onToggle: () => void }) {
  const id = useId()
  const toast = useToast()
  const online = useOnline()
  // The attempt (online flag) whose episode fetch failed; loading is derived.
  const [failedOn, setFailedOn] = useState<boolean | null>(null)
  const [marking, setMarking] = useState(false)
  const p = seasonProgress(idx, season)
  const episodes = season.episodes && season.episodes.length > 0 ? season.episodes : null
  const needsLoad = open && (!episodes || episodes.length < season.episodeCount)
  const state: 'idle' | 'loading' | 'error' = !needsLoad ? 'idle' : failedOn === online ? 'error' : 'loading'

  useEffect(() => {
    if (!needsLoad) return
    let off = false
    getSeasonEpisodes(media.key, season.number)
      .then(() => !off && setFailedOn(null))
      .catch(() => !off && setFailedOn(online))
    return () => {
      off = true
    }
  }, [needsLoad, media.key, season.number, online])

  const mark = async () => {
    setMarking(true)
    try {
      let list = episodes
      if (!list || list.length < season.episodeCount) list = await getSeasonEpisodes(media.key, season.number).catch(() => episodes)
      const created = await markSeasonWatched(media.key, season.number, entries, list)
      if (created.length)
        toast.show({
          text: created.length === 1 && created[0].episode == null ? `Logged ${season.name}` : `Logged ${plural(created.length, 'episode')} of ${season.name}`,
          action: { label: 'Undo', onClick: () => void undoLogged(created.map((e) => e.id)) },
        })
    } finally {
      setMarking(false)
    }
  }

  const upcoming = season.airDate && isFuture(season.airDate, today())
  const caption = [plural(season.episodeCount, 'episode'), season.airDate ? season.airDate.slice(0, 4) : ''].filter(Boolean).join(' · ')

  return (
    <li className="dt-season">
      <h3>
        <button
          type="button"
          className="dt-season-head"
          aria-expanded={open}
          aria-controls={`${id}-eps`}
          onClick={onToggle}
          aria-label={`${season.name}, ${p.watched} of ${p.total} episodes watched`}
        >
          <span className="grid min-w-0 gap-0.5" aria-hidden="true">
            <span className="nm type-title">{season.name}</span>
            <span className="type-caption text-muted">{upcoming ? `Coming ${formatFullDate(season.airDate!)}` : caption}</span>
          </span>
          <Progress watched={p.watched} total={p.total} />
          <Icon name={open ? 'chevup' : 'chevdown'} size={20} className="text-ink-2" />
        </button>
      </h3>
      {open && (
        <div id={`${id}-eps`} className="dt-season-body">
          <div className="dt-season-tools">
            {p.complete ? (
              <span className="type-label text-ink-2">All watched</span>
            ) : (
              <Button variant="secondary" small icon={<Icon name="check" size={16} />} onClick={mark} disabled={marking || !!upcoming}>
                Mark season watched
              </Button>
            )}
            <span className="type-caption text-muted">Long-press an episode to rate it</span>
          </div>
          {episodes ? (
            <ul aria-label={`${season.name} episodes`}>
              {episodes.map((ep) => (
                <EpisodeRow key={ep.number} media={media} season={season.number} ep={ep} state={episodeState(idx, season.number, ep.number)} own={episodeEntries(idx, season.number, ep.number)} />
              ))}
            </ul>
          ) : state === 'error' || !online ? (
            <p className="type-body py-3 text-ink-2">
              {online ? "Couldn't load the episodes." : 'Episodes need a connection the first time you open a season.'} You can still mark the whole season watched.
            </p>
          ) : (
            <div className="py-4">
              <LeaderRing label={`Loading ${season.name}`} />
            </div>
          )}
          {episodes && state === 'loading' && (
            <div className="py-2">
              <LeaderRing label={`Loading the rest of ${season.name}`} />
            </div>
          )}
        </div>
      )}
    </li>
  )
}

export function Seasons({ media, entries }: { media: Media; entries: Entry[] }) {
  const seasons = realSeasons(media)
  const idx = useMemo(() => indexWatches(entries), [entries])
  // Until the user opens or closes one, the season in progress (the first
  // partly watched one) is open. The parent keys this component by show.
  const [touched, setTouched] = useState<Set<number> | null>(null)
  const inProgress = seasons.find((x) => {
    const p = seasonProgress(idx, x)
    return p.watched > 0 && !p.complete
  })
  const open = touched ?? new Set(inProgress ? [inProgress.number] : [])

  if (!seasons.length) return null
  const total = showProgress(idx, seasons)
  const toggle = (n: number) =>
    setTouched(() => {
      const next = new Set(open)
      if (next.has(n)) next.delete(n)
      else next.add(n)
      return next
    })

  return (
    <section className="dt-sec" aria-labelledby="dt-seasons">
      <SectionHeader id="dt-seasons" label="Seasons" aside={`${total.watched} / ${total.total} episodes`} />
      <ul className="dt-seasons !border-t-0">
        {seasons.map((s) => (
          <SeasonItem key={s.number} media={media} season={s} idx={idx} entries={entries} open={open.has(s.number)} onToggle={() => toggle(s.number)} />
        ))}
      </ul>
    </section>
  )
}
