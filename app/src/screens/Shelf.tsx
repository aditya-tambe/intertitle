/**
 * Shelf (PLAN F2; spec §9, §12.3, §12.4, Plates V–VI): every film and show
 * you've logged, one item per title, as
 *   grid  — posters (FilmCard-style cards with rating + rewatch count)
 *   shelf — the library shelf inside the arch, or the archive wall of tape
 *           spines (Screening Room's default; switchable in the sort menu)
 *   list  — dense ledger rows with a "More" menu
 * The display is the `display` setting (also set from Settings → Appearance).
 * Filters: All / Films / Shows (only when both exist) and a decade strip with
 * counts. Sort (header menu): last watched, rating, title, release year.
 * Long-press / right-click anything to open the Log sheet; tap for detail.
 */
import { useMemo, useState, type ReactNode } from 'react'
import '../features/shelf/shelf.css'
import { Header } from '../components/Header'
import { useLogSheet } from '../components/logSheet'
import { ArchiveWall } from '../features/shelf/ArchiveWall'
import { DecadeStrip } from '../features/shelf/DecadeStrip'
import { useShelfData, useShelfPrefs } from '../features/shelf/hooks'
import { LibraryShelf } from '../features/shelf/LibraryShelf'
import { Menu, type MenuGroup } from '../features/shelf/Menu'
import {
  countNoun,
  decadeCounts,
  decadeName,
  filterShelf,
  resolveStyle,
  SORT_LABELS,
  SHELF_SORTS,
  sortPhrase,
  sortShelf,
  type Decade,
  type ShelfType,
} from '../features/shelf/model'
import { ShelfGrid } from '../features/shelf/ShelfGrid'
import { ShelfList } from '../features/shelf/ShelfList'
import { paths } from '../lib/routes'
import type { Display } from '../lib/editions'
import { useSettings } from '../settings/settings'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { Segmented } from '../ui/Segmented'
import { Skeleton } from '../ui/Skeleton'

const TYPE_OPTIONS: { value: ShelfType; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Films' },
  { value: 'tv', label: 'Shows' },
]

const DISPLAY_OPTIONS: { value: Display; label: ReactNode; ariaLabel: string }[] = [
  { value: 'grid', label: <Icon name="grid" size={20} />, ariaLabel: 'Grid' },
  { value: 'shelf', label: <Icon name="shelf" size={20} />, ariaLabel: 'Shelf' },
  { value: 'list', label: <Icon name="list" size={20} />, ariaLabel: 'List' },
]

export function Shelf() {
  const [settings, setSettings] = useSettings()
  const log = useLogSheet()
  const { items, watchlist } = useShelfData()
  const prefs = useShelfPrefs()
  const [decade, setDecade] = useState<Decade>('all')

  const hasFilms = !!items?.some((i) => i.type === 'movie')
  const hasShows = !!items?.some((i) => i.type === 'tv')
  const both = hasFilms && hasShows
  // the type filter only exists while both kinds are on the shelf
  const type: ShelfType = both ? prefs.type : 'all'
  const typed = useMemo(() => (items ? filterShelf(items, { type }) : []), [items, type])
  const decades = useMemo(() => decadeCounts(typed), [typed])
  const dec: Decade = decade !== 'all' && decades.some((d) => d.decade === decade) ? decade : 'all'
  const visible = useMemo(() => sortShelf(filterShelf(typed, { decade: dec }), prefs.sort), [typed, dec, prefs.sort])

  const display = settings.display
  const style = resolveStyle(prefs.style, settings.theme)
  const noun = countNoun(visible.length, type, visible)
  const spokenNoun = countNoun(2, type, typed).replace(/^2 /, '')
  const caption = `${noun} · ${sortPhrase(prefs.sort)}`
  const resetKey = `${type}|${dec}|${prefs.sort}|${display}|${style}`
  const loading = !items || !prefs.ready
  const empty = !!items && items.length === 0

  const groups: MenuGroup[] = [
    { label: 'Sort by', items: SHELF_SORTS.map((s) => ({ id: s, label: SORT_LABELS[s], checked: prefs.sort === s, onSelect: () => prefs.setSort(s) })) },
  ]
  if (display === 'shelf')
    groups.push({
      label: 'Shelf style',
      items: (['library', 'archive'] as const).map((s) => ({
        id: s,
        label: s === 'library' ? 'Library shelf' : 'Archive wall',
        checked: style === s,
        // choosing the edition's own default stores "auto", so a later edition change follows its default
        onSelect: () => prefs.setStyle(resolveStyle('auto', settings.theme) === s ? 'auto' : s),
      })),
    })

  const label = loading || empty ? 'Shelf' : `Shelf / ${visible.length}`

  return (
    <>
      <Header label={label} actions={!loading && !empty ? <Menu label="Sort and arrange" icon="sort" groups={groups} /> : undefined} />

      {loading && (
        <div className="px-gutter pt-4 lg:px-8" aria-busy="true">
          <span className="vh">Loading your shelf</span>
          <div className="cgrid">
            <Skeleton shape="cover" count={9} />
          </div>
        </div>
      )}

      {!loading && empty && (
        <div className="px-gutter pt-10 lg:px-8">
          <EmptyState
            plate={1}
            title="Every shelf starts with one film."
            marker="film"
            body="Log what you watch and it lands here: a cover, a spine, a line in the ledger."
            action={{ label: 'Log a film', onClick: () => log.open() }}
            secondary={{ label: 'Import from Letterboxd', to: paths.data }}
          />
        </div>
      )}

      {!loading && !empty && (
        <>
          <div className="grid gap-4 px-gutter pt-2 lg:px-8">
            <div className="shelf-controls">
              {both ? (
                <Segmented label="Show" value={type} options={TYPE_OPTIONS} onChange={prefs.setType} />
              ) : (
                <p className="type-label text-ink-2">{hasShows ? 'Shows' : 'Films'}</p>
              )}
              <Segmented label="Display" className="seg-icons" value={display} options={DISPLAY_OPTIONS} onChange={(d) => setSettings({ display: d })} />
            </div>
            {decades.length > 1 && (
              <DecadeStrip value={dec} decades={decades} total={typed.length} noun={spokenNoun} onChange={setDecade} centered={display === 'shelf' && style === 'archive'} />
            )}
          </div>

          {visible.length === 0 ? (
            <div className="grid justify-items-start gap-2 px-gutter pt-8 lg:px-8">
              <p className="type-body-serif text-ink-2">Nothing from the {dec === 'all' ? 'archive' : decadeName(dec)} here yet.</p>
              <Button variant="quiet" onClick={() => setDecade('all')}>
                Show every decade
              </Button>
            </div>
          ) : display === 'shelf' && style === 'archive' ? (
            <div className="pt-2">
              <p className="vh">{caption}</p>
              <ArchiveWall items={visible} />
            </div>
          ) : display === 'shelf' ? (
            <div className="px-gutter pt-6 lg:px-8">
              <LibraryShelf items={visible} caption={caption} resetKey={resetKey} />
            </div>
          ) : (
            <div className="px-gutter pt-5 lg:px-8">
              <p className="type-caption mb-4 text-ink-2">{caption}</p>
              {display === 'grid' ? (
                <ShelfGrid items={visible} watchlist={watchlist} resetKey={resetKey} />
              ) : (
                <ShelfList items={visible} watchlist={watchlist} resetKey={resetKey} />
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
