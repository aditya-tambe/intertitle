/**
 * Onboarding step 2 (spec §13, §11.1): four live mini-phones in a horizontal
 * snap scroller, each rendering the Today screen in its edition, with the name
 * in `label` and a one-line mood in caption. One tap picks the edition
 * (chooseEdition), so the whole page re-themes live.
 *
 * A11y: one radiogroup with a roving tab stop; arrow keys / Home / End move
 * and pick. Each phone is a picture (aria-hidden + inert); the option's name
 * and mood are its text.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useEntryCount } from '../../db/entries'
import { rowSpecs, type CoverMedia } from '../../lib/covers'
import { formatLongDate, formatShortDate, today } from '../../lib/dates'
import { EDITIONS, editionLabel, paperName, THEMES, type Mode, type Theme } from '../../lib/editions'
import { chooseEdition, loadPairingFonts, useResolvedMode, useSettings } from '../../settings/settings'
import { Arch } from '../../ui/bits'
import { Cover } from '../../ui/Cover'
import { Icon } from '../../ui/Icon'
import { LineArrow } from '../../ui/LineArrow'
import { edgeStep, previewMode } from './logic'

const darkQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

/** The OS light/dark preference (what "Follow system" resolves to). */
function useSystemMode(): Mode {
  const dark = useSyncExternalStore(
    (cb) => {
      darkQuery?.addEventListener('change', cb)
      return () => darkQuery?.removeEventListener('change', cb)
    },
    () => !!darkQuery?.matches,
    () => false,
  )
  return dark ? 'dark' : 'light'
}

/** Sample films for the previews (placeholder covers only, so nothing loads). */
const TONIGHT: CoverMedia = { key: 'movie:14696', tmdbId: 14696, type: 'movie', title: 'Ugetsu', originalTitle: '雨月物語', year: 1953, directors: ['Kenji Mizoguchi'] }
const RECENT: CoverMedia[] = [
  { key: 'movie:18148', tmdbId: 18148, type: 'movie', title: 'Tokyo Story', year: 1953, directors: ['Yasujirō Ozu'] },
  { key: 'movie:499', tmdbId: 499, type: 'movie', title: 'Cléo from 5 to 7', year: 1962, directors: ['Agnès Varda'] },
  { key: 'movie:655', tmdbId: 655, type: 'movie', title: 'Paris, Texas', year: 1984, directors: ['Wim Wenders'] },
  { key: 'movie:843', tmdbId: 843, type: 'movie', title: 'In the Mood for Love', year: 2000, directors: ['Wong Kar-wai'] },
  { key: 'movie:11645', tmdbId: 11645, type: 'movie', title: 'Ran', year: 1985, directors: ['Akira Kurosawa'] },
]

function MiniToday({ theme, count }: { theme: Theme; count: number }) {
  const specs = useMemo(() => rowSpecs([TONIGHT, ...RECENT], theme), [theme])
  const date = today()
  return (
    <div className="ob-screen">
      <div className="ob-m-bar">
        <span className="type-label">{formatShortDate(date)}</span>
        <span className="ob-m-icons">
          <Icon name="search" size={20} />
          <Icon name="settings" size={20} />
          <span className="sync-dot" />
        </span>
      </div>
      <div className="ob-m-status">
        <span className="sync-dot" />
        <span className="type-label text-ink-2">On this phone</span>
      </div>
      <div className="ob-m-arch">
        <Arch atmosphere>
          <div className="ob-m-hero">
            <span className="type-wordmark text-ink">Intertitle</span>
            <span className="type-numeral tnum text-ink">{count}</span>
            <span className="type-label text-ink-2">Films in the archive</span>
            <span className="type-caption text-muted">{formatLongDate(date)}</span>
            <span className="cta">
              <span>Log a film</span>
              <LineArrow length={56} />
            </span>
          </div>
          <div className="ob-m-tight">
            <span className="type-label text-ink-2">Tonight</span>
            <div className="ob-m-row">
              <Cover media={TONIGHT} width={40} spec={specs[0]} poster={false} label={false} />
              <div className="grid min-w-0">
                <span className="type-title-sm text-ink">{TONIGHT.title}</span>
                <span className="type-caption text-muted">On your watchlist for 214 days</span>
              </div>
            </div>
            <span className="mt-4 block type-label text-ink-2">Recently accessioned</span>
            <div className="ob-m-shelf">
              {RECENT.map((m, i) => (
                <Cover key={m.key} media={m} width={44} spec={specs[i + 1]} poster={false} label={false} />
              ))}
            </div>
          </div>
        </Arch>
      </div>
      <div className="ob-m-tabs">
        <div className="is-active">
          <Icon name="today" size={20} className="tab-icon" />
          <span className="tab is-active">
            <span className="tab-label type-label">Today</span>
          </span>
        </div>
        <div>
          <Icon name="shelf" size={20} className="tab-icon" />
          <span className="type-label">Shelf</span>
        </div>
        <div className="text-ink">
          <span className="log-cell">
            <Icon name="plus" size={20} />
          </span>
          <span className="type-label">Log</span>
        </div>
        <div>
          <Icon name="diary" size={20} className="tab-icon" />
          <span className="type-label">Diary</span>
        </div>
        <div>
          <Icon name="stats" size={20} className="tab-icon" />
          <span className="type-label">Stats</span>
        </div>
      </div>
    </div>
  )
}

export function EditionPhones({ labelledBy }: { labelledBy?: string }) {
  const [s] = useSettings()
  const mode = useResolvedMode()
  const system = useSystemMode()
  const count = useEntryCount() ?? 0
  const refs = useRef(new Map<Theme, HTMLDivElement>())
  const scroller = useRef<HTMLDivElement>(null)
  const [atEnd, setAtEnd] = useState(false)

  // Every preview sets its own type pairing: fetch those fonts up front.
  useEffect(() => {
    THEMES.forEach((t) => loadPairingFonts(EDITIONS[t].defaults.type))
  }, [])

  // Start with the edition in use in view.
  useEffect(() => {
    refs.current.get(s.theme)?.scrollIntoView({ block: 'nearest', inline: 'center' })
    // Only on mount: picking a card must not yank the scroller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onScroll = () => {
    const el = scroller.current
    if (el) setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 8)
  }

  const pick = (t: Theme, focus = false) => {
    if (t !== s.theme) chooseEdition(t)
    if (focus) {
      const el = refs.current.get(t)
      el?.focus()
      el?.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
  }

  return (
    <div ref={scroller} className={`ob-phones${atEnd ? ' is-end' : ''}`} role="radiogroup" aria-labelledby={labelledBy} onScroll={onScroll}>
      {THEMES.map((t) => {
        const E = EDITIONS[t]
        const on = s.theme === t
        const m = previewMode(t, s.theme, mode, system, E.defaults.mode)
        // The edition in use previews the reader's own refinements; the others their defaults.
        const type = on ? s.type : E.defaults.type
        const corners = on ? s.corners : E.defaults.corners
        return (
          <div
            key={t}
            ref={(el) => {
              if (el) refs.current.set(t, el)
              else refs.current.delete(t)
            }}
            role="radio"
            aria-checked={on}
            // Named by the edition and its words only: the mini phone is a picture (aria-hidden).
            aria-label={editionLabel(t, m)}
            tabIndex={on ? 0 : -1}
            className="ob-pick"
            onClick={() => pick(t)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                pick(t)
                return
              }
              const next = edgeStep(THEMES, t, e.key)
              if (next) {
                e.preventDefault()
                pick(next, true)
              }
            }}
          >
            <div className="ob-frame">
              <div
                className="ob-phone"
                aria-hidden="true"
                inert
                data-theme={t}
                data-mode={m}
                data-type={type}
                data-corners={corners}
                data-density="comfortable"
                {...(on ? {} : { 'data-accent': '1' })}
              >
                <MiniToday theme={t} count={count} />
              </div>
            </div>
            <span className="ob-pick-text" aria-hidden="true">
              <span className="type-label text-ink">
                {E.name}
              </span>
              <span className="type-caption text-muted">
                {E.mood}
              </span>
              <span className="ob-chosen type-label text-ink-2">
                {on ? (
                  <>
                    <Icon name="check" size={16} />
                    Chosen · {paperName(t, m)}
                  </>
                ) : (
                  paperName(t, m)
                )}
              </span>
            </span>
          </div>
        )
      })}
    </div>
  )
}
