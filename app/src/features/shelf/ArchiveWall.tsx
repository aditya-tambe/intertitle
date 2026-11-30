/**
 * Archive carousel (spec §12.3, Plate V; the Screening Room default, available
 * in every edition): a wall of equal-height (240) tape spines, scrollable with
 * snap, with the featured item pulled out face-forward (160 × 240, −3°) and its
 * case peeking behind it. Below it, centred: the title in headline 26/30, the
 * original-title line in accent-text (the archive's one accent use), then year
 * and accession number in caption. The beam breathes above (Screening dark).
 *
 * Keyboard + screen readers: the wall is ONE listbox with one tab stop (roving
 * tabindex). Every spine is an option; the featured tape is the selected one
 * and holds the tab stop. ← → Home End move the selection (focus follows);
 * Enter / Space on the featured tape opens its detail page; on another spine it
 * features it. A visually hidden status line announces "Now showing: …".
 * ‹ › sit above the wall on bg discs; focus stays on them when pressed.
 * Long-press / right-click on the featured tape opens the Log sheet.
 *
 * The wall never ends in a void: blank tape cases (decorative, aria-hidden)
 * fill each end, enough to centre the first or last tape, and every tape
 * stands on one ledge that runs the width of the band (Plate V).
 */
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { useLogSheet } from '../../components/logSheet'
import { rowSpecs, spineWidth, type CoverSpec } from '../../lib/covers'
import { detailPathForKey } from '../../lib/routes'
import { pad4 } from '../../lib/text'
import { useLongPress } from '../../lib/useLongPress'
import { useSettings } from '../../settings/settings'
import { Cover } from '../../ui/Cover'
import { LineArrow } from '../../ui/LineArrow'
import { OriginalTitle } from '../../ui/OriginalTitle'
import { Spine } from '../../ui/Spine'
import { defaultFeatured, type ShelfEntry } from './model'

const WALL_H = 240
/** A blank case plus the wall's 8px gap. */
const BLANK_STEP = 38
const FEATURED_W = 160

/** How many blank cases fill one end of a wall `width` px wide so an end tape can sit centred. */
function blanksFor(width: number): number {
  return Math.max(2, Math.ceil(Math.max(0, (width - FEATURED_W) / 2) / BLANK_STEP) + 1)
}

const Blanks = memo(function Blanks({ n, side }: { n: number; side: 'start' | 'end' }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={`${side}${i}`} className={`tape-blank${(i * 7 + (side === 'end' ? 3 : 0)) % 5 === 0 ? ' is-short' : ''}`} aria-hidden="true" />
      ))}
    </>
  )
})

const Tape = memo(function Tape({ item, spec, index, onPick }: { item: ShelfEntry; spec: CoverSpec; index: number; onPick: (key: string) => void }) {
  const w = spineWidth(spec, true)
  const name = `${item.media.title}${item.media.year ? `, ${item.media.year}` : ''}`
  return (
    <div
      role="option"
      aria-selected={false}
      aria-label={name}
      tabIndex={-1}
      data-index={index}
      className="tape"
      style={{ containIntrinsicSize: `${w}px ${WALL_H}px` }}
      onClick={() => onPick(item.key)}
    >
      <Spine media={item.media} spec={spec} titled height={WALL_H} label={false} />
    </div>
  )
})

function Featured({ item, spec, screening, index, hintId, onOpen }: { item: ShelfEntry; spec: CoverSpec; screening: boolean; index: number; hintId: string; onOpen: () => void }) {
  const log = useLogSheet()
  const lp = useLongPress(() => log.open({ mediaKey: item.key }))
  const name = `${item.media.title}${item.media.year ? `, ${item.media.year}` : ''}`
  const cloth = spec.arch === 'still' ? spec.ground : spec.cloth
  return (
    <div
      role="option"
      aria-selected
      aria-label={name}
      aria-describedby={hintId}
      tabIndex={0}
      data-index={index}
      data-featured=""
      className="tape-featured"
      style={{ ['--cl' as string]: `var(--color-cloth-${cloth})` }}
      onClick={onOpen}
      {...lp}
    >
      <div className="tape-case" aria-hidden="true" />
      <Cover media={item.media} spec={screening ? { ...spec, arch: 'label' } : spec} accession={item.firstAccession} width={160} label={false} />
    </div>
  )
}

export function ArchiveWall({ items }: { items: ShelfEntry[] }) {
  const [settings] = useSettings()
  const navigate = useNavigate()
  const screening = settings.theme === 'screening'
  const specs = useMemo(() => rowSpecs(items.map((i) => i.media), settings.theme), [items, settings.theme])
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const found = focusKey ? items.findIndex((i) => i.key === focusKey) : -1
  const fi = found >= 0 ? found : defaultFeatured(items)
  const featured = items[fi]
  const wall = useRef<HTMLDivElement>(null)
  const [blanks, setBlanks] = useState(() => blanksFor(typeof window === 'undefined' ? 390 : Math.min(window.innerWidth, 1120)))
  const wantFocus = useRef(false)
  const smooth = useRef(false)

  const feature = (i: number, opts: { focus?: boolean } = {}) => {
    const n = Math.max(0, Math.min(items.length - 1, i))
    wantFocus.current = !!opts.focus
    smooth.current = true
    setFocusKey(items[n].key)
  }
  // stable, so the memoised tapes don't all re-render when the featured one changes
  const pick = useCallback((key: string) => {
    wantFocus.current = true
    smooth.current = true
    setFocusKey(key)
  }, [])
  const hintId = useId()
  const open = () => featured && navigate(detailPathForKey(featured.key))

  // centre the featured tape after every change; move focus to it when asked
  useLayoutEffect(() => {
    const el = wall.current
    const f = el?.querySelector<HTMLElement>('[data-featured]')
    if (!el || !f) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const left = f.offsetLeft - (el.clientWidth - f.offsetWidth) / 2
    el.scrollTo({ left, behavior: smooth.current && !reduce ? 'smooth' : 'auto' })
    smooth.current = false
    if (wantFocus.current) {
      f.focus({ preventScroll: true })
      wantFocus.current = false
    }
  }, [fi, items, blanks])

  // re-centre when the wall resizes (rotation, rail, window), with enough blank cases at each end
  useEffect(() => {
    const el = wall.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setBlanks(blanksFor(el.clientWidth))
      const f = el.querySelector<HTMLElement>('[data-featured]')
      if (f) el.scrollLeft = f.offsetLeft - (el.clientWidth - f.offsetWidth) / 2
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const at = Number(target.dataset.index ?? fi)
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') feature(fi + 1, { focus: true })
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') feature(fi - 1, { focus: true })
    else if (e.key === 'Home') feature(0, { focus: true })
    else if (e.key === 'End') feature(items.length - 1, { focus: true })
    else if (e.key === 'Enter' || e.key === ' ') {
      if (at === fi) open()
      else if (items[at]) pick(items[at].key)
    } else return
    e.preventDefault()
  }

  if (!featured) return null
  const m = featured.media
  const meta = [m.year ? String(m.year) : null, `No. ${pad4(featured.firstAccession)}`].filter(Boolean).join(' · ')

  return (
    <div className="archive">
      <div className="archive-beam" aria-hidden="true" />
      <div className="archive-stage">
        <div ref={wall} role="listbox" aria-label="Archive" aria-orientation="horizontal" className="tapes no-scrollbar" onKeyDown={onKeyDown}>
          <Blanks n={blanks} side="start" />
          {items.map((it, i) =>
            i === fi ? (
              <Featured key={`f-${it.key}`} item={it} spec={specs[i]} screening={screening} index={i} hintId={hintId} onOpen={open} />
            ) : (
              <Tape key={it.key} item={it} spec={specs[i]} index={i} onPick={pick} />
            ),
          )}
          <Blanks n={blanks} side="end" />
        </div>
        <div className="archive-ledge" aria-hidden="true" />
        <div className="archive-nav">
          <button type="button" aria-label="Previous film" onClick={() => feature((fi - 1 + items.length) % items.length)}>
            <LineArrow length={28} back />
          </button>
          <button type="button" aria-label="Next film" onClick={() => feature((fi + 1) % items.length)}>
            <LineArrow length={28} />
          </button>
        </div>
      </div>
      <div className="archive-cap">
        <p className="type-headline archive-title text-ink">{m.title}</p>
        <OriginalTitle media={m} accent />
        <p className="type-caption text-ink-2">{meta}</p>
      </div>
      <p id={hintId} className="vh">
        Enter opens the {featured.type === 'tv' ? 'show' : 'film'}. Arrow keys move along the wall.
      </p>
      <p role="status" className="vh">
        Now showing: {m.title}
        {m.year ? `, ${m.year}` : ''}
      </p>
    </div>
  )
}
