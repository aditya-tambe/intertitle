/**
 * The shelf's "want." panel (mockup shelf.js wantBody): the watchlist, longest-waiting first, with a sort sticker
 * and (over 20 titles) films / shows / decade chips. Tonight's pick wears a "tonight" flag and sits first.
 * Menu: watching it tonight (or not tonight), log it, a note (why it's on the list; shown under the poster), drop it
 * (soft remove with undo).
 * Empty: three titles to save, trending but out at home, else well loved (never one still in cinemas).
 */
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import type { Media, WatchlistItem } from '../../db/db'
import { addToWatchlist, removeFromWatchlist, restoreWatchlistItem } from '../../db/watchlist'
import { detailPathForKey } from '../../lib/routes'
import { plural } from '../../lib/text'
import { useSettledTrending } from '../../lib/settledPicks'
import { PosterCard } from '../../look/PosterCard'
import { Giant } from '../../look/type'
import { openMenu, type MenuItem } from '../../look/menuStore'
import { animOK, boing, haptic } from '../../look/motion'
import { shareTitle, titleLine } from '../../look/share'
import { toast } from '../../look/toastStore'
import { useOverlay } from '../../look/overlay'
import { clearTonight, setTonight } from '../../look/filmDay'
import { decadeOf } from './model'
import { useIncremental, type ShelfView, type WantSort } from './hooks'
import { useOwnMenu } from './useOwnMenu'
import { editWatchNote } from './note'
import './note.css'
import { useStable } from '../diary/useStable'

const WSORTS: [WantSort, string][] = [
  ['longest', 'waiting longest'],
  ['newest', 'newest added'],
  ['shortest', 'shortest first'],
  ['az', 'a–z'],
]
const lab = (v: WantSort) => (WSORTS.find((x) => x[0] === v) ?? WSORTS[0])[1]
const DAY = 86_400_000

function waitText(addedAt: number): string {
  const n = Math.floor((Date.now() - addedAt) / DAY)
  return n <= 0 ? 'added today' : `waiting ${plural(n, 'day')}`
}

interface Props {
  list: WatchlistItem[]
  media: Map<string, Media> | undefined
  seen: Set<string>
  tonight: string | null
  view: ShelfView
  setView: (p: Partial<ShelfView>) => void
}

export function Want({ list, media, seen, tonight, view, setView }: Props) {
  const navigate = useNavigate()
  const overlay = useOverlay()
  const big = list.length > 20
  const items = useMemo(() => {
    let out = list
    if (big) {
      if (view.wtype !== 'all') out = out.filter((w) => w.mediaKey.startsWith(`${view.wtype}:`))
      if (view.wdecade !== 'all') out = out.filter((w) => decadeOf(media?.get(w.mediaKey)?.year) === view.wdecade)
    }
    const t = (w: WatchlistItem) => media?.get(w.mediaKey)?.title ?? ''
    const rt = (w: WatchlistItem) => media?.get(w.mediaKey)?.runtime || 999
    const by: Record<WantSort, (a: WatchlistItem, b: WatchlistItem) => number> = {
      longest: (a, b) => a.addedAt - b.addedAt,
      newest: (a, b) => b.addedAt - a.addedAt,
      shortest: (a, b) => rt(a) - rt(b),
      az: (a, b) => t(a).localeCompare(t(b)),
    }
    const sorted = out.slice().sort(by[view.wsort])
    const i = tonight ? sorted.findIndex((w) => w.mediaKey === tonight) : -1
    if (i > 0) sorted.unshift(...sorted.splice(i, 1))
    return sorted
  }, [list, media, view.wtype, view.wdecade, view.wsort, big, tonight])
  const decades = useMemo(() => [...new Set(list.map((w) => decadeOf(media?.get(w.mediaKey)?.year)).filter((d): d is number => d != null))].sort(), [list, media])
  const allHaveRt = list.every((w) => media?.get(w.mediaKey)?.runtime)
  // cards mount as you scroll to them: a long imported watchlist is slow on a phone otherwise
  const { count, sentinel, done } = useIncremental(items.length, 120, `${view.wsort}|${view.wtype}|${view.wdecade}`)
  const [gridEl, setGridEl] = useState<HTMLDivElement | null>(null)
  const own = useStable((el: HTMLElement, at: Element | { x: number; y: number }) => {
    const k = el.dataset.key
    if (k) quickWant(k, at)
  })
  useOwnMenu(gridEl, '.pc[data-key]', own)

  if (!list.length) return <WantEmpty seen={seen} />

  const openSort = (anchor: HTMLElement) => {
    const opts = WSORTS.filter(([v]) => v !== 'shortest' || allHaveRt)
    openMenu(
      opts.map(([v, l]) => ({
        label: l,
        checked: view.wsort === v,
        run: () => {
          setView({ wsort: v })
          setTimeout(() => boing(anchor), 20)
        },
      })),
      { at: anchor, title: 'sort' },
    )
  }
  const openDecade = (anchor: HTMLElement) => {
    const items: MenuItem[] = [{ label: 'any decade', checked: view.wdecade === 'all', run: () => setView({ wdecade: 'all' }) }]
    for (const d of decades) items.push({ label: `${d}s`, checked: view.wdecade === d, run: () => setView({ wdecade: d }) })
    openMenu(items, { at: anchor, title: 'decade' })
  }

  const quickWant = (key: string, at: Element | { x: number; y: number }) => {
    const m = media?.get(key)
    const title = m?.title ?? 'that'
    const isTonight = tonight === key
    const hasNote = !!list.find((w) => w.mediaKey === key)?.note
    openMenu(
      [
        isTonight
          ? { label: 'not tonight', icon: 'x', run: () => void clearTonight().then(() => toast('no film pinned for tonight.')) }
          : {
              label: 'watching it tonight',
              icon: 'play',
              run: () => void setTonight(key, { add: false }).then((undo) => toast(`${title.toLowerCase()} tonight.`, { undo: () => void undo() })),
            },
        { label: 'log', icon: 'plus', run: () => overlay.openLog({ mediaKey: key }) },
        { label: hasNote ? 'edit note' : 'note', icon: 'pencil', run: () => editWatchNote(key) },
        { label: key.startsWith('tv:') ? 'show page' : 'film page', icon: 'arrow', run: () => navigate(detailPathForKey(key)) },
        { label: 'share', icon: 'share', run: () => void shareTitle(key, m ? titleLine(m) : 'Love, Cinema') },
        { label: 'drop it', icon: 'trash', run: () => drop(key, title) },
      ],
      { at, title },
    )
  }
  const drop = (key: string, title: string) => {
    const go = () => {
      void removeFromWatchlist(key)
      toast(`dropped ${title.toLowerCase()}.`, { undo: () => void restoreWatchlistItem(key) })
    }
    const el = document.querySelector<HTMLElement>(`#want-grid [data-key="${CSS.escape(key)}"]`)
    if (el && animOK() && el.animate) {
      el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(40px) rotate(4deg)', opacity: 0 }], { duration: 200, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' })
      setTimeout(go, 200)
    } else go()
  }

  return (
    <>
      <div className="sh-tools">
        <button className="sticker stk sh-sort" type="button" aria-haspopup="menu" aria-label={`Sort: ${lab(view.wsort)}`} onClick={(e) => openSort(e.currentTarget)}>
          {lab(view.wsort)} ▾
        </button>
        {big ? (
          <div className="chips sh-wchips" role="group" aria-label="Filter watchlist">
            <button className="chip" type="button" aria-pressed={view.wtype === 'movie'} onClick={() => setView({ wtype: view.wtype === 'movie' ? 'all' : 'movie' })}>
              films
            </button>
            <button className="chip" type="button" aria-pressed={view.wtype === 'tv'} onClick={() => setView({ wtype: view.wtype === 'tv' ? 'all' : 'tv' })}>
              shows
            </button>
            <button className="chip" type="button" aria-pressed={view.wdecade !== 'all'} aria-haspopup="menu" onClick={(e) => openDecade(e.currentTarget)}>
              {view.wdecade !== 'all' ? `${view.wdecade}s` : 'decade'} ▾
            </button>
          </div>
        ) : null}
      </div>
      <p className="meta shelf-count" aria-live="polite">
        {plural(items.length, 'title')} waiting
      </p>
      <div className="shelf-grid want-grid" id="want-grid" role="list" ref={setGridEl}>
        {chunk(items.slice(0, count), 60).map((c, ci) => (
          <div className="pg-chunk" role="none" key={ci}>
            {c.map((w) => {
              const m = media?.get(w.mediaKey)
              return (
                <div role="listitem" className="want-it" data-key={w.mediaKey} key={w.mediaKey}>
                  <PosterCard
                    mediaKey={w.mediaKey}
                    title={m?.title ?? '…'}
                    year={m?.year}
                    posterPath={m?.posterPath}
                    flag={tonight === w.mediaKey ? 'tonight' : ''}
                    menu
                    onMenu={(a) => quickWant(w.mediaKey, a)}
                  />
                  <p className="kick wait">{waitText(w.addedAt)}</p>
                  {w.note ? (
                    <button className="want-note" type="button" aria-label={`note: ${w.note}. edit the note for ${m?.title ?? 'this title'}`} onClick={() => editWatchNote(w.mediaKey)}>
                      {w.note}
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {!done ? <div ref={sentinel} style={{ height: 1 }} aria-hidden="true" /> : null}
      {items.length ? null : (
        <div className="sh-nomatch">
          <p className="cap">nothing in that corner of the queue.</p>
          <button className="btn ghost sm" type="button" onClick={() => setView({ wtype: 'all', wdecade: 'all' })}>
            clear filters
          </button>
        </div>
      )}
    </>
  )

  function chunk<T>(arr: T[], n: number): T[][] {
    const out: T[][] = []
    for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n))
    return out
  }
}

function WantEmpty({ seen }: { seen: Set<string> }) {
  const { data } = useSettledTrending()
  const picks = (data ?? []).filter((s) => !seen.has(s.key)).slice(0, 3)
  return (
    <div className="sh-empty want-empty">
      <Giant text="nothing queued." as="p" fit={0.92} max={150} />
      <p className="cap">here are a few worth a look. tap one to save it for later.</p>
      {picks.length ? (
        <div className="pgrid want-picks" role="list">
          {picks.map((s) => (
            <div role="listitem" className="want-it" data-key={s.key} key={s.key}>
              <PosterCard mediaKey={s.key} title={s.title} year={s.year} posterPath={s.posterPath} />
              <button
                className="sticker stk want-add"
                type="button"
                aria-pressed="false"
                onClick={(e) => {
                  haptic([8, 30, 8])
                  boing(e.currentTarget)
                  void addToWatchlist(s.key).then(() => toast(`${s.title.toLowerCase()} is on the list.`, { undo: () => void removeFromWatchlist(s.key) }))
                }}
              >
                + want
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
