/**
 * TV unit picker for the Log sheet (F1): log the whole show, one season, or one
 * episode. A collapsed ledger line ("Logging · S1·E2 · Half Loop ⌄", 44 hit)
 * expands to two boxed strips: seasons (with watched/total), then that season's
 * episodes (watched ones carry a check, so state is never colour alone).
 * Episodes load lazily per season via getSeasonEpisodes (cached in Dexie).
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Entry, Media } from '../../db/db'
import { formatFullDate, isValidLocalDate } from '../../lib/dates'
import { unitLabel } from '../../lib/text'
import { Icon } from '../../ui/Icon'
import { episodeCountOf, nextInSeason, unitFields, unitText, watchedEpisodes, type Unit } from './logic'
import { useSeasonEpisodes } from './hooks'
import './log.css'

export interface UnitPickerProps {
  media: Media
  /** Live entries for this show (any unit). */
  entries: Entry[]
  unit: Unit
  onChange: (u: Unit) => void
  /** Still working out the default (seasons loading). */
  pending?: boolean
}

export function UnitPicker({ media, entries, unit, onChange, pending }: UnitPickerProps) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  // Specials (season 0) and announced-but-empty seasons are left out.
  const seasons = useMemo(() => (media.seasons ?? []).filter((s) => s.number > 0 && episodeCountOf(s) > 0), [media.seasons])
  const watched = useMemo(() => watchedEpisodes(seasons, entries), [seasons, entries])
  const finished = entries.some((e) => e.season == null)
  const selSeason = unit.kind === 'show' ? null : unit.season
  const season = selSeason != null ? seasons.find((s) => s.number === selSeason) : undefined
  useSeasonEpisodes(media, selSeason)

  const seasonStrip = useRef<HTMLDivElement>(null)
  const epStrip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    for (const strip of [seasonStrip.current, epStrip.current]) {
      const cell = strip?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (strip && cell) strip.scrollLeft = Math.max(0, cell.offsetLeft - (strip.clientWidth - cell.offsetWidth) / 2)
    }
  }, [open, selSeason])

  const count = season ? episodeCountOf(season) : 0
  const episodes = season ? Array.from({ length: count }, (_, i) => season.episodes?.find((e) => e.number === i + 1) ?? { number: i + 1, name: '', airDate: null, runtime: null }) : []
  const seen = selSeason != null ? watched.get(selSeason) : undefined
  const chosenEp = unit.kind === 'episode' ? season?.episodes?.find((e) => e.number === unit.episode) : undefined

  return (
    <div className="lg-unit">
      <button type="button" className="lg-unitline" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
        <span className="type-label text-ink-2">Logging</span>
        <span className="lg-unit-text type-caption text-ink">{pending ? 'Finding your next episode…' : unitText(media, unit)}</span>
        <Icon name={open ? 'chevup' : 'chevdown'} size={16} />
      </button>
      {open && (
        <div id={panelId} className="lg-picker">
          {seasons.length === 0 ? (
            <p className="type-caption text-muted">Seasons load when you’re online. You can still log the whole show.</p>
          ) : (
            <>
              <div>
                <span className="type-label text-ink-2">Season</span>
                <div ref={seasonStrip} role="group" aria-label="Season" className="lg-strip mt-1.5">
                  <button
                    type="button"
                    className="lg-cell is-wide"
                    aria-pressed={unit.kind === 'show'}
                    aria-label={`The whole show${finished ? ', logged before' : ''}`}
                    onClick={() => onChange({ kind: 'show' })}
                  >
                    <span className="lg-word" aria-hidden="true">
                      Whole
                    </span>
                    <span className="lg-sub" aria-hidden="true">
                      {finished ? <Icon name="check" size={16} /> : 'show'}
                    </span>
                  </button>
                  {seasons.map((s) => {
                    const total = episodeCountOf(s)
                    const w = watched.get(s.number)?.size ?? 0
                    return (
                      <button
                        key={s.number}
                        type="button"
                        className="lg-cell"
                        aria-pressed={selSeason === s.number}
                        aria-label={`Season ${s.number}, ${w} of ${total} episodes watched`}
                        onClick={() => onChange({ kind: 'episode', season: s.number, episode: nextInSeason(s, entries) })}
                      >
                        <span className="lg-num" aria-hidden="true">
                          {s.number}
                        </span>
                        <span className="lg-sub" aria-hidden="true">
                          {w && w >= total ? <Icon name="check" size={16} /> : `${w}/${total}`}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
              {season && (
                <div>
                  <span className="type-label text-ink-2">Episode</span>
                  <div ref={epStrip} role="group" aria-label={`Season ${season.number} episodes`} className="lg-strip mt-1.5">
                    <button type="button" className="lg-cell is-wide" aria-pressed={unit.kind === 'season'} onClick={() => onChange({ kind: 'season', season: season.number })}>
                      <span className="lg-word">All</span>
                      <span className="lg-sub">season</span>
                    </button>
                    {episodes.map((e) => {
                      const isSeen = !!seen?.has(e.number)
                      return (
                        <button
                          key={e.number}
                          type="button"
                          className="lg-cell"
                          aria-pressed={unit.kind === 'episode' && unit.episode === e.number}
                          aria-label={`Episode ${e.number}${e.name ? `, ${e.name}` : ''}${isSeen ? ', watched' : ''}`}
                          onClick={() => onChange({ kind: 'episode', season: season.number, episode: e.number })}
                        >
                          <span className="lg-num" aria-hidden="true">
                            {e.number}
                          </span>
                          <span className="lg-sub" aria-hidden="true">
                            {isSeen ? <Icon name="check" size={16} /> : null}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  {count === 0 && <p className="type-caption mt-1 text-muted">Episodes load when you’re online.</p>}
                </div>
              )}
              {chosenEp && (
                <p className="type-caption text-muted">
                  {unitLabel(unitFields(unit))}
                  {chosenEp.name ? ` · ${chosenEp.name}` : ''}
                  {chosenEp.airDate && isValidLocalDate(chosenEp.airDate) ? ` · aired ${formatFullDate(chosenEp.airDate)}` : ''}
                  {chosenEp.runtime ? ` · ${chosenEp.runtime} min` : ''}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
