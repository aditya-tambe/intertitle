/**
 * Shelf (mockup e-app/js/shelf.js): "watched." and "want." as in-place tabs under the giant, a fan of your three
 * best-rated posters (your year has its own tab now). Watched is posters or spines with one sort/filter sticker; want is the
 * watchlist (tonight's pick first). ?want opens the want tab; switching tabs keeps the URL in step (replace).
 * Long-press / right-click / ⋯ / '.' on a card opens the shelf's own menu (the bodies carry data-own-menu).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Topbar } from '../components/Topbar'
import { setMeta } from '../db/meta'
import { useMediaMap } from '../db/media'
import { useWatchlist } from '../db/watchlist'
import { plural } from '../features/stats/year'
import { posterUrl } from '../lib/tmdb'
import { Giant, HeroArt } from '../look/type'
import { animOK, haptic } from '../look/motion'
import { fitGiants } from '../look/fit'
import { useTonight } from '../look/filmDay'
import { useShelfData, useShelfView, type ShelfView } from '../features/shelf/hooks'
import { placeShPill } from '../features/shelf/pill'
import { Watched } from '../features/shelf/Watched'
import { Want } from '../features/shelf/Want'

type Tab = 'watched' | 'want'
const TABS: [Tab, string][] = [
  ['watched', 'watched.'],
  ['want', 'want.'],
]

export function Shelf() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const urlTab: Tab = params.has('want') || params.get('tab') === 'want' ? 'want' : 'watched'
  const [tab, setTab] = useState<Tab>(urlTab)
  const [panel, setPanel] = useState<Tab>(urlTab)
  const tabsRef = useRef<HTMLDivElement>(null)
  const panels = useRef<Record<Tab, HTMLElement | null>>({ watched: null, want: null })
  const dirRef = useRef(1)

  /* data */
  const { items } = useShelfData()
  const wl = useWatchlist()
  const wlKeys = useMemo(() => (wl ?? []).map((w) => w.mediaKey), [wl])
  const wlMedia = useMediaMap(wlKeys, { fetchMissing: true })
  const tonight = useTonight()
  const seen = useMemo(() => new Set((items ?? []).map((s) => s.key)), [items])

  /* the saved view, mirrored locally so a tap lands at once */
  const saved = useShelfView()
  const [local, setLocal] = useState<ShelfView | null>(null)
  const view = local ?? saved.view
  const setView = useCallback(
    (p: Partial<ShelfView>) => {
      const v = { ...view, ...p }
      setLocal(v)
      void setMeta('shelf.view', v)
    },
    [view],
  )

  /* tabs: pill slides now, panels swap after the old one slides out */
  const go = useCallback(
    (to: Tab, opts: { focus?: boolean; url?: boolean } = {}) => {
      if (to === tab) return
      dirRef.current = to === 'want' ? 1 : -1
      setTab(to)
      haptic(5)
      if (opts.url !== false) navigate({ search: to === 'want' ? '?want' : '' }, { replace: true, preventScrollReset: true, viewTransition: false })
      if (opts.focus) requestAnimationFrame(() => tabsRef.current?.querySelector<HTMLElement>(`[data-shtab="${to}"]`)?.focus())
      const out = panels.current[panel]
      if (!animOK() || !out?.animate) {
        setPanel(to)
        return
      }
      const d = dirRef.current
      out.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-12 * d}px)` }], { duration: 160, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' })
      setTimeout(() => {
        out.getAnimations().forEach((a) => a.cancel())
        setPanel(to)
      }, 160)
    },
    [tab, panel, navigate],
  )
  useEffect(() => {
    if (urlTab !== tab) go(urlTab, { url: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab])
  const firstPanel = useRef(true)
  useLayoutEffect(() => {
    if (firstPanel.current) {
      firstPanel.current = false
      return
    }
    const inn = panels.current[panel]
    if (!inn) return
    fitGiants(inn)
    if (animOK() && inn.animate) inn.animate([{ opacity: 0, transform: `translateX(${12 * dirRef.current}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' })
  }, [panel])
  const first = useRef(true)
  useLayoutEffect(() => {
    placeShPill(tabsRef.current, !first.current)
    first.current = false
  }, [tab])
  useEffect(() => {
    const on = () => placeShPill(tabsRef.current)
    addEventListener('resize', on)
    document.fonts?.ready.then(on).catch(() => {})
    return () => removeEventListener('resize', on)
  }, [])

  /* hero */
  const top3 = useMemo(() => {
    const list = (items ?? []).filter((s) => s.rating != null && s.media.posterPath)
    list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (a.lastWatched < b.lastWatched ? 1 : -1))
    return list.slice(0, 3).map((s) => posterUrl(s.media.posterPath, 'w342'))
  }, [items])
  const hasArt = top3.length > 0
  const watchedN = items?.length ?? 0
  const wantN = wl?.length ?? 0

  return (
    <div className="page">
      <section className={`blk light shelf-head${hasArt ? ' has-art' : ''}`}>
        <Topbar />
        <Giant text="shelf." fit={hasArt ? 0.74 : 0.97} max={300} className={`over knock${hasArt ? ' has-art' : ''}`}>
          {hasArt ? <HeroArt src={top3} shape="fan" bleed="right" w="52%" wD="34%" /> : null}
        </Giant>
        <div
          className="sh-tabs rise"
          style={{ ['--i' as string]: 1 }}
          role="tablist"
          aria-label="Shelf"
          ref={tabsRef}
          onKeyDown={(e) => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
            e.preventDefault()
            const to: Tab = e.key === 'Home' ? 'watched' : e.key === 'End' ? 'want' : tab === 'watched' ? 'want' : 'watched'
            if (to !== tab) go(to, { focus: true })
          }}
        >
          <span className="sh-pill" aria-hidden="true" />
          {TABS.map(([id, word]) => (
            <button
              type="button"
              role="tab"
              id={`tab-${id}`}
              data-shtab={id}
              key={id}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => go(id)}
            >
              {word}
            </button>
          ))}
        </div>
        {items && wl && (watchedN > 0 || wantN > 0) ? (
          // an empty shelf says so in its own empty state below; no "0 titles" line up here
          <p className="cap rise sh-cap" style={{ ['--i' as string]: 2 }}>
            {watchedN > 0 ? `${plural(watchedN, 'title')} watched, one copy each.` : 'nothing watched yet.'} {wantN > 0 ? `${plural(wantN, 'title')} waiting.` : 'nothing waiting.'}
          </p>
        ) : null}
      </section>
      <div data-own-menu="" style={{ display: 'contents' }}>
        <section
          className="blk dark shelf-body"
          role="tabpanel"
          id="panel-watched"
          aria-labelledby="tab-watched"
          hidden={panel !== 'watched'}
          ref={(el) => {
            panels.current.watched = el
          }}
        >
          {items && saved.ready ? <Watched items={items} view={view} setView={setView} /> : null}
        </section>
        <section
          className="blk dark shelf-body want"
          role="tabpanel"
          id="panel-want"
          aria-labelledby="tab-want"
          hidden={panel !== 'want'}
          ref={(el) => {
            panels.current.want = el
          }}
        >
          {wl && saved.ready ? <Want list={wl} media={wlMedia} seen={seen} tonight={tonight?.key ?? null} view={view} setView={setView} /> : null}
        </section>
      </div>
    </div>
  )
}
