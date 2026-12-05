/**
 * Log sheet, TV: what did you watch of it? The mockup's season row (whole thing · latest · s1–s5 · s… menu, or
 * "+ season" when the seasons aren't known yet) plus an episode row for the chosen season (whole season · e1…eN,
 * watched ones ticked), episodes from useSeason. Both rows are radiogroups: arrows move and choose.
 */
import { useEffect, useRef } from 'react'
import type { Entry, Media } from '../../db/db'
import { useSeason } from '../../lib/tmdb'
import { openMenu } from '../../look/menuStore'
import { haptic, press } from '../../look/motion'
import { episodeCountOf, watchedEpisodes, WHOLE, type Unit } from './logic'
import { radioKeys, rove } from './radio'

export interface TvPickerProps {
  mediaKey: string
  media: Media | undefined
  unit: Unit
  onUnit: (u: Unit) => void
  entries: Entry[] | undefined
}

export function TvPicker({ mediaKey, media, unit, onUnit, entries }: TvPickerProps) {
  const tmdbId = Number(mediaKey.split(':')[1])
  const seasons = (media?.seasons ?? []).filter((s) => s.number > 0).sort((a, b) => a.number - b.number)
  const nums = seasons.map((s) => s.number)
  const sel = unit.kind === 'show' ? null : unit.season
  const epSel = unit.kind === 'episode' ? unit.episode : null
  const q = useSeason(sel != null && tmdbId ? tmdbId : undefined, sel ?? undefined)
  const sMeta = seasons.find((s) => s.number === sel)
  const eps = q.data?.episodes?.length ? q.data.episodes : (sMeta?.episodes ?? [])
  const count = Math.max(eps.length, sMeta ? episodeCountOf(sMeta) : 0)
  const seen = sel != null ? (watchedEpisodes([{ number: sel, episodeCount: count, episodes: eps }], entries ?? []).get(sel) ?? new Set<number>()) : new Set<number>()
  const epRow = useRef<HTMLDivElement>(null)

  // keep the chosen episode in view in its scrolling row
  useEffect(() => {
    const c = epRow.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    const row = epRow.current
    if (!c || !row) return
    const l = c.offsetLeft - row.offsetLeft
    if (l < row.scrollLeft || l + c.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = Math.max(0, l - row.clientWidth / 2 + c.offsetWidth / 2)
  }, [sel, epSel, count])

  const choose = (u: Unit, el?: Element | null) => {
    onUnit(u)
    press(el ?? null)
    haptic(5)
  }

  /* ---- seasons ---- */
  const latest = nums.length ? nums[nums.length - 1] : null
  const first = nums.filter((n) => n !== latest).slice(0, 5)
  const rest = nums.filter((n) => n !== latest && !first.includes(n))
  type SChip = { v: number | null; label: string; menu?: boolean }
  const schips: SChip[] = [{ v: null, label: 'whole thing' }]
  if (latest != null) schips.push({ v: latest, label: nums.length > 1 ? `latest (s${latest})` : `s${latest}` })
  first.forEach((n) => schips.push({ v: n, label: `s${n}` }))
  const restPicked = sel != null && rest.includes(sel)
  if (rest.length) schips.push({ v: restPicked ? sel : -1, label: restPicked ? `s${sel}` : 's…', menu: true })
  const sAny = schips.some((c) => !c.menu && c.v === sel) || restPicked

  const seasonUnit = (n: number): Unit => ({ kind: 'season', season: n })

  return (
    <>
      <div className="lg-seasons" role="radiogroup" aria-label="Which season?" onKeyDown={radioKeys}>
        <span className="kick">season</span>
        {schips.map((c, i) => {
          if (c.menu)
            return (
              <button
                key="more"
                className="chip"
                type="button"
                role="radio"
                aria-haspopup="menu"
                aria-checked={restPicked}
                tabIndex={rove(restPicked, i, sAny)}
                onClick={(e) => {
                  const at = e.currentTarget
                  openMenu(
                    rest.map((n) => ({ label: `season ${n}`, run: () => choose(seasonUnit(n), at) })),
                    { at, title: 'which season?' },
                  )
                }}
              >
                {c.label} <span aria-hidden="true">▾</span>
              </button>
            )
          const on = c.v === sel
          return (
            <button key={c.v ?? 'all'} className="chip" type="button" role="radio" aria-checked={on} tabIndex={rove(on, i, sAny)} onClick={(e) => choose(c.v == null ? WHOLE : seasonUnit(c.v), e.currentTarget)}>
              {c.label}
            </button>
          )
        })}
        {!nums.length ? (
          <input
            className="lg-sn"
            type="number"
            min={1}
            max={99}
            inputMode="numeric"
            aria-label="Season number"
            placeholder="+ s"
            value={sel ?? ''}
            onChange={(e) => {
              const n = parseInt(e.target.value, 10)
              onUnit(n >= 1 && n <= 99 ? seasonUnit(n) : WHOLE)
            }}
          />
        ) : null}
      </div>
      {sel != null ? (
        <div className="lg-seasons" role="radiogroup" aria-label={`Which episode of season ${sel}?`} ref={epRow} onKeyDown={radioKeys} style={{ flexWrap: 'nowrap', overflowX: 'auto' }}>
          <span className="kick">episode</span>
          <button className="chip" type="button" role="radio" aria-checked={epSel == null} tabIndex={rove(epSel == null, 0, true)} onClick={(e) => choose(seasonUnit(sel), e.currentTarget)}>
            whole season
          </button>
          {count > 0 ? (
            Array.from({ length: count }, (_, i) => i + 1).map((n) => {
              const on = epSel === n
              const ep = eps.find((x) => x.number === n)
              const w = seen.has(n)
              return (
                <button
                  key={n}
                  className="chip"
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  aria-label={`Episode ${n}${ep?.name ? `: ${ep.name}` : ''}${w ? ', watched' : ''}`}
                  onClick={(e) => choose({ kind: 'episode', season: sel, episode: n }, e.currentTarget)}
                >
                  e{n}
                  {w ? <span aria-hidden="true"> ✓</span> : null}
                </button>
              )
            })
          ) : (
            <input
              className="lg-sn"
              type="number"
              min={1}
              max={999}
              inputMode="numeric"
              aria-label="Episode number"
              placeholder="+ e"
              value={epSel ?? ''}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10)
                onUnit(n >= 1 && n <= 999 ? { kind: 'episode', season: sel, episode: n } : seasonUnit(sel))
              }}
            />
          )}
        </div>
      ) : null}
      {epSel != null && sel != null ? <EpisodeLine name={eps.find((x) => x.number === epSel)?.name} airDate={eps.find((x) => x.number === epSel)?.airDate} season={sel} episode={epSel} /> : null}
    </>
  )
}

function EpisodeLine({ name, airDate, season, episode }: { name?: string; airDate?: string | null; season: number; episode: number }) {
  const bits = [`s${season} e${episode}`, name ? `“${name}”` : null, airDate ? airDate.slice(0, 4) : null].filter(Boolean)
  return (
    <p className="meta" style={{ margin: '-4px 0 12px' }}>
      {bits.join(' · ')}
    </p>
  )
}
