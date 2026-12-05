/**
 * The shelf's "watched." panel (mockup shelf.js watchedBody / refresh / swapMode): posters ↔ spines switch, one
 * sort/filter sticker, a live count, the poster grid in content-visibility chunks (rendered in steps for big
 * archives) or spines on planks. Sort changes FLIP the cards; the mode switch drops the visible cards and
 * raises the new ones. Its menu (long-press, right-click, ⋯, '.') is the shelf's own: log again, love, film page,
 * take off shelf.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { alive, db } from '../../db/db'
import { restoreEntry, deleteEntry, updateEntry } from '../../db/entries'
import { detailPathForKey, paths } from '../../lib/routes'
import { plural } from '../../lib/text'
import { PosterCard } from '../../look/PosterCard'
import { Giant } from '../../look/type'
import { openMenu, type MenuItem } from '../../look/menuStore'
import { animOK, announce, boing, haptic } from '../../look/motion'
import { toast } from '../../look/toastStore'
import { useOverlay } from '../../look/overlay'
import { decadeCounts, filterShelf, sortShelf, type ShelfEntry, type ShelfSort, type ShelfType } from './model'
import { useIncremental, useWidth, type ShelfShow, type ShelfView } from './hooks'
import { useStable } from '../diary/useStable'
import { placeShPill } from './pill'
import { Spines } from './Spines'
import { useOwnMenu } from './useOwnMenu'

const CHUNK = 60
const SORTS: [ShelfSort, string][] = [
  ['watched', 'recent'],
  ['rating', 'rating'],
  ['title', 'a–z'],
  ['year', 'year'],
]
const TYPES: [ShelfType, string][] = [
  ['all', 'all'],
  ['movie', 'films'],
  ['tv', 'shows'],
]
const SHOWS: [ShelfShow, string][] = [
  ['liked', '♥ loved'],
  ['rewatched', '↺ rewatched'],
  ['top', '★★★★+'],
]
const lab = <V,>(arr: [V, string][], v: V) => (arr.find((x) => x[0] === v) ?? arr[0])[1]

export function onScreen(el: Element) {
  const b = el.getBoundingClientRect()
  return b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth
}

export function shelfList(items: ShelfEntry[], v: ShelfView): ShelfEntry[] {
  const typed = filterShelf(items, { type: v.type, decade: v.decade })
  const shown = typed.filter((s) => {
    if (v.show === 'liked') return s.liked
    if (v.show === 'rewatched') return s.rewatches > 0 || s.count > 1
    if (v.show === 'top') return (s.rating ?? 0) >= 8
    return true
  })
  return sortShelf(shown, v.sort)
}

export function filterWords(v: ShelfView): string {
  const parts: string[] = []
  if (v.type !== 'all') parts.push(lab(TYPES, v.type))
  if (v.show !== 'all') parts.push(lab(SHOWS, v.show))
  if (v.decade !== 'all') parts.push(`${v.decade}s`)
  return parts.join(' · ') || 'all'
}

interface Props {
  items: ShelfEntry[]
  view: ShelfView
  setView: (p: Partial<ShelfView>) => void
}

export function Watched({ items, view, setView }: Props) {
  const navigate = useNavigate()
  const overlay = useOverlay()
  const list = useMemo(() => shelfList(items, view), [items, view])
  const decades = useMemo(() => decadeCounts(items), [items])
  const toolsRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const spinesRef = useRef<HTMLDivElement>(null)
  const [wRef, width] = useWidth<HTMLDivElement>()
  const [shownMode, setShownMode] = useState(view.mode)
  const swapping = useRef(false)
  const flipFrom = useRef<Map<string, DOMRect> | null>(null)
  const viewKey = `${view.sort}|${view.type}|${view.show}|${view.decade}`
  const { count, sentinel, done } = useIncremental(list.length, 120, viewKey)
  const [menuRoot, setMenuRoot] = useState<HTMLDivElement | null>(null)
  const byKey = useMemo(() => new Map(items.map((s) => [s.key, s])), [items])
  const own = useStable((el: HTMLElement, at: Element | { x: number; y: number }) => {
    const s = byKey.get(el.dataset.key ?? '')
    if (s) quickWatched(s, at)
  })
  useOwnMenu(menuRoot, '.pc[data-key], .spine[data-key]', own)

  /* pills */
  useLayoutEffect(() => {
    placeShPill(toolsRef.current?.querySelector('.sh-seg') ?? null, true)
  }, [view.mode])

  /* posters ↔ spines: visible ones drop, then the others rise */
  useLayoutEffect(() => {
    if (view.mode === shownMode) return
    if (!animOK()) {
      setShownMode(view.mode)
      return
    }
    const leaving = shownMode === 'spines' ? [...(spinesRef.current?.querySelectorAll('.spine') ?? [])] : [...(gridRef.current?.querySelectorAll('.sh-it') ?? [])]
    const vis = leaving.filter(onScreen).slice(0, 60)
    vis.forEach((el, i) =>
      el.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(40px) rotate(${i % 2 ? 4 : -4}deg)`, opacity: 0 }], {
        duration: 200,
        delay: Math.min(i * 12, 120),
        easing: 'cubic-bezier(.4,0,1,1)',
        fill: 'forwards',
      }),
    )
    const t = setTimeout(() => {
      vis.forEach((el) => el.getAnimations().forEach((a) => a.cancel()))
      swapping.current = true
      setShownMode(view.mode)
    }, 180)
    return () => clearTimeout(t)
  }, [view.mode, shownMode])
  useLayoutEffect(() => {
    if (!swapping.current) return
    swapping.current = false
    if (!animOK()) return
    const arriving = (shownMode === 'spines' ? [...(spinesRef.current?.querySelectorAll('.spine') ?? [])] : [...(gridRef.current?.querySelectorAll('.sh-it') ?? [])]).filter(onScreen).slice(0, 60)
    arriving.forEach((el, i) =>
      el.animate([{ transform: 'translateY(40px) rotate(-6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], {
        duration: 220,
        delay: Math.min(i * 12, 50),
        easing: 'cubic-bezier(.2,1.3,.32,1)',
        fill: 'backwards',
      }),
    )
  }, [shownMode])

  /* sort / filter: FLIP the cards that stay */
  const recordFlip = () => {
    if (!animOK() || shownMode !== 'posters' || list.length > CHUNK) return
    const m = new Map<string, DOMRect>()
    gridRef.current?.querySelectorAll<HTMLElement>('.sh-it').forEach((el) => m.set(el.dataset.key ?? '', el.getBoundingClientRect()))
    flipFrom.current = m
  }
  useLayoutEffect(() => {
    const from = flipFrom.current
    flipFrom.current = null
    if (!from || !gridRef.current) return
    gridRef.current.querySelectorAll<HTMLElement>('.sh-it').forEach((el, i) => {
      const a = from.get(el.dataset.key ?? '')
      const b = el.getBoundingClientRect()
      if (!a) {
        el.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: Math.min(i * 10, 120), easing: 'cubic-bezier(.2,1.3,.32,1)', fill: 'backwards' })
        return
      }
      const dx = a.left - b.left
      const dy = a.top - b.top
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1,.3,1)' })
    })
  }, [viewKey])

  const sortLabel = `${lab(SORTS, view.sort)} · ${filterWords(view)}`
  const pickView = (p: Partial<ShelfView>, anchor?: Element | null) => () => {
    recordFlip()
    setView(p)
    haptic(5)
    setTimeout(() => boing(anchor ?? null), 20)
    announce(`${lab(SORTS, p.sort ?? view.sort)}, ${filterWords({ ...view, ...p })}`)
  }
  const openSort = (anchor: HTMLElement) => {
    const ck = (on: boolean) => (on ? ' ✓' : '')
    const items: MenuItem[] = [
      { section: 'sort' },
      ...SORTS.map(([v, l]) => ({ label: `${l}${ck(view.sort === v)}`, run: pickView({ sort: v }, anchor) })),
      { section: 'show' },
      ...TYPES.map(([v, l]) => ({ label: `${l}${ck(view.type === v && view.show === 'all')}`, run: pickView({ type: v, show: 'all' }, anchor) })),
      ...SHOWS.map(([v, l]) => ({ label: `${l}${ck(view.show === v)}`, run: pickView({ show: view.show === v ? 'all' : v }, anchor) })),
    ]
    if (decades.length > 1) {
      items.push({ section: 'decade' }, { label: `any decade${ck(view.decade === 'all')}`, run: pickView({ decade: 'all' }, anchor) })
      for (const d of decades) items.push({ label: `${d.decade}s (${d.count})${ck(view.decade === d.decade)}`, run: pickView({ decade: d.decade }, anchor) })
    }
    openMenu(items, { at: anchor, title: '' })
  }

  if (!items.length) {
    return (
      <div className="sh-empty">
        <Giant text="bare shelf." as="p" fit={0.9} max={150} />
        <p className="cap">nothing logged yet. your whole letterboxd can live here in about a minute.</p>
        <p className="sh-empty-act">
          <Link className="btn popb" to={paths.data}>
            bring your letterboxd ↑
          </Link>
          <button className="btn ghost" type="button" data-open-log="">
            log last night <span className="arr" aria-hidden="true">→</span>
          </button>
        </p>
      </div>
    )
  }

  const shownList = list.slice(0, count)
  const chunks: ShelfEntry[][] = []
  for (let i = 0; i < shownList.length; i += CHUNK) chunks.push(shownList.slice(i, i + CHUNK))

  return (
    <>
      <div className="sh-tools" ref={toolsRef}>
        <div className="seg sh-seg" role="group" aria-label="View">
          <span className="seg-pill" aria-hidden="true" />
          {(['posters', 'spines'] as const).map((m) => (
            <button type="button" key={m} aria-pressed={view.mode === m} onClick={() => view.mode !== m && (haptic(5), setView({ mode: m }))}>
              {m}
            </button>
          ))}
        </div>
        <button className="sticker stk sh-sort" type="button" aria-haspopup="menu" aria-label={`Sort and filter: ${sortLabel}`} onClick={(e) => openSort(e.currentTarget)}>
          {sortLabel} ▾
        </button>
      </div>
      <p className="meta shelf-count" id="shelf-count" aria-live="polite">
        {plural(list.length, 'title')}
      </p>
      <div
        ref={(el) => {
          wRef(el)
          setMenuRoot(el)
        }}
      >
        <div className="shelf-grid" id="shelf-grid" role="list" ref={gridRef} hidden={shownMode !== 'posters'}>
          {shownMode === 'posters'
            ? chunks.map((c, ci) => (
                <div className="pg-chunk" role="none" key={ci}>
                  {c.map((s) => (
                    <div role="listitem" className="sh-it" data-key={s.key} key={s.key}>
                      <PosterCard
                        mediaKey={s.key}
                        title={s.media.title}
                        year={s.year}
                        posterPath={s.media.posterPath}
                        stars={s.rating != null ? s.rating / 2 : 0}
                        liked={s.liked}
                        rewatch={s.rewatches > 0 || s.count > 1}
                        menu
                        onMenu={(a) => quickWatched(s, a)}
                      />
                    </div>
                  ))}
                </div>
              ))
            : null}
        </div>
        <div className="spines" id="spines" ref={spinesRef} hidden={shownMode !== 'spines'}>
          {shownMode === 'spines' ? <Spines items={shownList} width={width} /> : null}
        </div>
        {!done ? <div ref={sentinel} style={{ height: 1 }} aria-hidden="true" /> : null}
      </div>
      <div className="sh-nomatch" id="sh-nomatch" hidden={!!list.length}>
        <p className="cap">nothing matches. your standards are admirable.</p>
        <button className="btn ghost sm" type="button" onClick={pickView({ type: 'all', show: 'all', decade: 'all' })}>
          clear filters
        </button>
      </div>
    </>
  )

  function quickWatched(s: ShelfEntry, at: Element | { x: number; y: number }) {
    const liked = s.latest.liked
    openMenu(
      [
        { label: 'log again', icon: 'plus', run: () => overlay.openLog({ mediaKey: s.key }) },
        {
          label: liked ? 'unlove' : 'love it',
          icon: 'heart',
          run: () => {
            haptic([8, 30, 8])
            void updateEntry(s.latest.id, { liked: !liked })
            announce(`${liked ? 'unloved' : 'loved'} ${s.media.title.toLowerCase()}`)
          },
        },
        { label: s.type === 'tv' ? 'show page' : 'film page', icon: 'arrow', run: () => navigate(detailPathForKey(s.key)) },
        { label: `take off shelf (${s.count})`, icon: 'trash', run: () => void takeOff(s) },
      ],
      { at, title: s.media.title },
    )
  }
}

/** Soft-delete every live entry of a title, with one undo. */
async function takeOff(s: ShelfEntry) {
  const ids = (await db.entries.where('mediaKey').equals(s.key).filter(alive).toArray()).map((e) => e.id)
  for (const id of ids) await deleteEntry(id)
  toast(`${s.media.title.toLowerCase()} is off the shelf.`, { undo: () => void Promise.all(ids.map((id) => restoreEntry(id))) })
}
