/**
 * The Watchlist screen (PLAN §5 F6): grid or list, Films / Shows filter, sort
 * by date added, runtime or release, "Spin the reel" (a random pick, which
 * becomes the screen's one hero cover), remove with Undo, and a note per item.
 * Long-press / right-click any cover or row opens the Log sheet; tap opens detail.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { removeFromWatchlist, restoreWatchlistItem } from '../../db/watchlist'
import { Header } from '../../components/Header'
import { useLogSheet } from '../../components/logSheet'
import { detailPathForKey, paths } from '../../lib/routes'
import { useSettings } from '../../settings/settings'
import { Button } from '../../ui/Button'
import { Cover } from '../../ui/Cover'
import { EmptyState } from '../../ui/EmptyState'
import { FilmCard } from '../../ui/FilmCard'
import { Icon } from '../../ui/Icon'
import { IconButton } from '../../ui/IconButton'
import { MediaRow } from '../../ui/MediaRow'
import { OriginalTitle } from '../../ui/OriginalTitle'
import { Segmented } from '../../ui/Segmented'
import { Skeleton } from '../../ui/bits'
import { useToast } from '../../ui/Toast'
import { metaLine, shortTitle } from './format'
import { useLoggedKeys, useWatchlistData, useWatchlistPrefs, type WatchlistEntry } from './hooks'
import { arrangeWatchlist, spinPick, watchlistNoun, type WatchlistSort, type WatchlistType, type WatchlistView as View } from './logic'
import { WatchlistItemSheet } from './WatchlistItemSheet'
import './discover.css'
import { macronSafe } from '../../ui/Names'

const TYPE_OPTIONS: { value: WatchlistType; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Films' },
  { value: 'tv', label: 'Shows' },
]
const SORT_OPTIONS: { value: WatchlistSort; label: string }[] = [
  { value: 'added', label: 'Added' },
  { value: 'runtime', label: 'Runtime' },
  { value: 'release', label: 'Release' },
]
const VIEW_OPTIONS: { value: View; label: ReactNode; ariaLabel: string }[] = [
  { value: 'grid', label: <Icon name="grid" size={16} />, ariaLabel: 'Grid' },
  { value: 'list', label: <Icon name="list" size={16} />, ariaLabel: 'List' },
]

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/* ---------- Spin the reel ---------------------------------------------------------- */

function Reel({ rows, noun }: { rows: WatchlistEntry[]; noun: string }) {
  const log = useLogSheet()
  const [pick, setPick] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [announce, setAnnounce] = useState('')
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const ready = useMemo(() => rows.filter((r) => r.media), [rows])

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current)
    },
    [],
  )

  // When the pick leaves the list (logged, removed or filtered out) this is undefined: back to the CTA.
  const current = ready.find((r) => r.key === (spinning ? shown : pick))

  const spin = () => {
    if (spinning || !ready.length) return
    const final = spinPick(ready, Math.random, pick ?? undefined)
    if (!final) return
    const done = () => {
      setSpinning(false)
      setPick(final.key)
      setShown(final.key)
      setAnnounce(`Tonight’s reel: ${final.media!.title}${final.media!.year ? `, ${final.media!.year}` : ''}`)
    }
    if (reducedMotion() || ready.length < 3) return done()
    setSpinning(true)
    let steps = 0
    timer.current = setInterval(() => {
      steps++
      setShown(ready[Math.floor(Math.random() * ready.length)].key)
      if (steps >= 11) {
        if (timer.current) clearInterval(timer.current)
        timer.current = null
        done()
      }
    }, 75)
  }

  const m = current?.media
  return (
    <section className="wl-reel" aria-labelledby="wl-reel-h">
      <h2 id="wl-reel-h" className="vh">
        Spin the reel
      </h2>
      {!m ? (
        <>
          <Button variant="cta" onClick={spin} aria-describedby="wl-reel-cap">
            Spin the reel
          </Button>
          <p id="wl-reel-cap" className="type-caption text-muted">
            A random pick from {noun}
          </p>
        </>
      ) : (
        <div className={`wl-pick${spinning ? ' is-spinning' : ''}`} aria-busy={spinning || undefined}>
          <Link to={detailPathForKey(m.key)} className="wl-pick-cover" aria-label={`Open ${m.title}`} tabIndex={spinning ? -1 : undefined}>
            <Cover media={m} width={120} label={false} poster={spinning ? false : undefined} />
          </Link>
          <p className="type-label text-ink-2">Tonight’s reel</p>
          <p className="wl-pick-title type-headline text-ink" aria-hidden={spinning || undefined}>
            {m.title}
          </p>
          {!spinning && <OriginalTitle media={m} />}
          <p className="type-caption text-muted">{macronSafe(metaLine(m))}</p>
          {current?.item.note && !spinning && <p className="type-body-serif text-ink-2">“{current.item.note}”</p>}
          <div className="wl-pick-actions">
            <Button variant="cta" arrow={40} disabled={spinning} onClick={() => log.open({ mediaKey: m.key })} aria-label={`Log ${m.title}`}>
              Log it
            </Button>
            <Button variant="quiet" disabled={spinning} onClick={spin} icon={<Icon name="shuffle" size={16} />}>
              Spin again
            </Button>
          </div>
        </div>
      )}
      <p role="status" className="vh">
        {announce}
      </p>
    </section>
  )
}

/* ---------- grid and list ----------------------------------------------------------- */

function GridCell({ row, watched, onMore }: { row: WatchlistEntry; watched: boolean; onMore: (r: WatchlistEntry) => void }) {
  const m = row.media
  if (!m)
    return (
      <div className="wl-cell">
        <Skeleton shape="cover" />
      </div>
    )
  return (
    <div className="wl-cell">
      <FilmCard media={m} watched={watched} width={120} />
      <div className="wl-cell-foot">
        {row.item.note ? <p className="wl-note type-caption clamp-2">{row.item.note}</p> : <span />}
        <IconButton label={`More for ${m.title}`} icon="more" size={20} onClick={() => onMore(row)} />
      </div>
    </div>
  )
}

function ListRow({ row, watched, onMore, onRemove }: { row: WatchlistEntry; watched: boolean; onMore: (r: WatchlistEntry) => void; onRemove: (r: WatchlistEntry) => void }) {
  const m = row.media
  if (!m) return <Skeleton shape="row" />
  return (
    <MediaRow
      media={m}
      watched={watched}
      caption={
        <>
          {macronSafe(metaLine(m))}
          {row.item.note && <span className="wl-row-note">{row.item.note}</span>}
        </>
      }
      aside={
        <>
          <IconButton label={`More for ${m.title}`} icon="more" size={20} onClick={() => onMore(row)} />
          <IconButton label={`Remove ${m.title} from watchlist`} icon="close" size={20} onClick={() => onRemove(row)} />
        </>
      }
    />
  )
}

/* ---------- the screen --------------------------------------------------------------- */

export function WatchlistView() {
  const [settings] = useSettings()
  const prefs = useWatchlistPrefs(settings.display)
  const { rows } = useWatchlistData()
  const logged = useLoggedKeys()
  const toast = useToast()
  const [sheet, setSheet] = useState<{ row: WatchlistEntry | null; open: boolean }>({ row: null, open: false })

  const arranged = useMemo(() => (rows ? arrangeWatchlist(rows.slice(), prefs.type, prefs.sort) : undefined), [rows, prefs.type, prefs.sort])

  const remove = (row: WatchlistEntry) => {
    const title = row.media?.title ?? 'Item'
    removeFromWatchlist(row.key).then(
      () =>
        toast.show({
          text: `${shortTitle(title)} · removed`,
          action: { label: 'Undo', onClick: () => void restoreWatchlistItem(row.key) },
        }),
      () => toast.show({ text: 'Couldn’t remove that.' }),
    )
  }
  const openSheet = (row: WatchlistEntry) => setSheet({ row, open: true })
  // keep the sheet's row fresh (its note) while it is open
  const sheetRow = sheet.row ? (rows?.find((r) => r.key === sheet.row!.key) ?? sheet.row) : null

  const total = rows?.length
  const label = `Watchlist${total ? ` / ${total}` : ''}`

  let body: ReactNode
  if (!rows || !arranged || !logged || !prefs.ready) body = <Skeleton shape="row" count={4} />
  else if (!rows.length)
    body = (
      <EmptyState
        plate={2}
        title="Save a film for a quiet night."
        marker="night"
        body="Tap Watchlist on any film or show and it waits here, with a note if you like."
        action={{ label: 'Find a film', to: paths.search }}
        secondary={{ label: 'Import from Letterboxd', to: paths.data }}
      />
    )
  else
    body = (
      <>
        {arranged.length > 1 && <Reel rows={arranged} noun={watchlistNoun(arranged, prefs.type)} />}
        <div className="wl-tools">
          <Segmented label="Show" value={prefs.type} options={TYPE_OPTIONS} onChange={prefs.setType} />
          <Segmented label="View" value={prefs.view} options={VIEW_OPTIONS} onChange={prefs.setView} className="wl-view" />
          <div className="wl-sort">
            <Segmented label="Sort by" value={prefs.sort} options={SORT_OPTIONS} onChange={prefs.setSort} />
          </div>
        </div>
        {!arranged.length ? (
          <p className="type-body-serif py-8 text-ink-2">No {prefs.type === 'tv' ? 'shows' : 'films'} on your watchlist.</p>
        ) : prefs.view === 'grid' ? (
          <div className="cgrid wl-grid">
            {arranged.map((r) => (
              <GridCell key={r.key} row={r} watched={logged.has(r.key)} onMore={openSheet} />
            ))}
          </div>
        ) : (
          <div className="wl-list">
            {arranged.map((r) => (
              <ListRow key={r.key} row={r} watched={logged.has(r.key)} onMore={openSheet} onRemove={remove} />
            ))}
          </div>
        )}
      </>
    )

  return (
    <>
      <Header label={label} />
      <div className="wl-wrap">{body}</div>
      <WatchlistItemSheet
        entry={sheetRow}
        open={sheet.open}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
        onExited={() => setSheet({ row: null, open: false })}
        onRemove={remove}
      />
    </>
  )
}
