/**
 * Grid display (spec §12.4): 2:3 covers with their lift (3 columns on phones,
 * 5 on tablets, 7 at ≥1120), then the year in caption, the watchlist ribbon,
 * the rating as a numeral ("4½/5") and the rewatch count. Real posters also
 * show the title. No "+" badges: long-press / right-click opens the Log sheet,
 * tap opens detail. Covers use rowSpecs so neighbours never repeat.
 * Rendered in steps (useIncremental) so 1,000+ items mount and scroll smoothly.
 */
import { memo, useMemo } from 'react'
import { Link } from 'react-router'
import { useLogSheet } from '../../components/logSheet'
import { rowSpecs, type CoverSpec } from '../../lib/covers'
import { detailPathForKey } from '../../lib/routes'
import { useLongPress } from '../../lib/useLongPress'
import { useSettings } from '../../settings/settings'
import { Cover } from '../../ui/Cover'
import { Icon } from '../../ui/Icon'
import { Rating } from '../../ui/Rating'
import { useIncremental } from './hooks'
import type { ShelfEntry } from './model'
import { itemName } from './words'

const STEP = 105 // a whole number of rows at 3, 5 and 7 columns

const ShelfCard = memo(function ShelfCard({ item, spec, onWatchlist }: { item: ShelfEntry; spec: CoverSpec; onWatchlist: boolean }) {
  const [settings] = useSettings()
  const log = useLogSheet()
  const lp = useLongPress(() => log.open({ mediaKey: item.key }))
  const m = item.media
  const realPoster = !!m.posterPath && settings.posters === 'show'
  return (
    <Link to={detailPathForKey(item.key)} className="ccard shelf-card" aria-label={itemName(item, onWatchlist, settings.rating)} {...lp}>
      <Cover media={m} spec={spec} accession={item.firstAccession} label={false} poster={realPoster ? undefined : false} sizeHint={120} />
      {realPoster && (
        <p className="ccard-title type-title-sm clamp-2 text-ink" aria-hidden="true">
          {m.title}
        </p>
      )}
      <div className={`ccard-meta${realPoster ? ' !mt-1' : ''}`} aria-hidden="true">
        {m.year ? <span className="type-caption text-muted">{m.year}</span> : null}
        {onWatchlist && <Icon name="watchlist" size={16} className="text-ink-2" />}
        <Rating entry={item} size={12} />
        {item.rewatches > 0 && (
          <span className="shelf-rewatch type-caption text-ink-2">
            <Icon name="rewatch" size={16} />
            {item.rewatches}
          </span>
        )}
      </div>
    </Link>
  )
})

export function ShelfGrid({ items, watchlist, resetKey }: { items: ShelfEntry[]; watchlist: Set<string>; resetKey: string }) {
  const [settings] = useSettings()
  const specs = useMemo(() => rowSpecs(items.map((i) => i.media), settings.theme), [items, settings.theme])
  const { count, sentinel, done } = useIncremental(items.length, STEP, resetKey)
  return (
    <>
      <ul className="cgrid shelf-grid" aria-label="Shelf, as a grid">
        {items.slice(0, count).map((it, i) => (
          <li key={it.key} className="min-w-0">
            <ShelfCard item={it} spec={specs[i]} onWatchlist={watchlist.has(it.key)} />
          </li>
        ))}
      </ul>
      {!done && <div ref={sentinel} className="shelf-sentinel" aria-hidden="true" />}
    </>
  )
}
