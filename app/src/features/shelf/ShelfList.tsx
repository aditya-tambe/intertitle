/**
 * List display: dense ledger rows (thumb, title, original title, caption) with
 * the rating, the rewatch count and a "More" menu on the right (spec §12.4:
 * the more icon in list mode offers Log, Watchlist, details). Tap opens the
 * detail page; long-press / right-click opens the Log sheet.
 * Big archives: rows mount in steps, and each row skips layout and paint while
 * off-screen (content-visibility: auto with a 73px intrinsic height).
 */
import { memo } from 'react'
import { useNavigate } from 'react-router'
import { useLogSheet } from '../../components/logSheet'
import { removeFromWatchlist, restoreWatchlistItem, toggleWatchlist } from '../../db/watchlist'
import { detailPathForKey } from '../../lib/routes'
import { useSettings } from '../../settings/settings'
import { Icon } from '../../ui/Icon'
import { MediaRow } from '../../ui/MediaRow'
import { Rating } from '../../ui/Rating'
import { useToast } from '../../ui/Toast'
import { useIncremental } from './hooks'
import { Menu } from './Menu'
import type { ShelfEntry } from './model'
import { listCaption, statusPhrase, watchedShort } from './words'

const STEP = 80

const ShelfListRow = memo(function ShelfListRow({ item, onWatchlist }: { item: ShelfEntry; onWatchlist: boolean }) {
  const [settings] = useSettings()
  const log = useLogSheet()
  const toast = useToast()
  const navigate = useNavigate()
  const title = item.media.title
  const status = statusPhrase(item, onWatchlist, settings.rating)
  const watched = watchedShort(item)

  const watchlist = async () => {
    const on = await toggleWatchlist(item.key)
    toast.show({
      text: on ? 'Added to watchlist' : 'Removed from watchlist',
      action: { label: 'Undo', onClick: () => void (on ? removeFromWatchlist(item.key) : restoreWatchlistItem(item.key)) },
    })
  }

  return (
    <li className="shelf-lrow">
      <MediaRow
        media={item.media}
        caption={
          <>
            {listCaption(item)}
            <span className="vh">
              {status ? `, ${status}` : ''}, watched {watched}
            </span>
          </>
        }
        aside={
          <>
            <span className="grid justify-items-end gap-1" aria-hidden="true">
              <Rating entry={item} size={14} />
              <span className="shelf-rewatch type-caption tnum text-ink-2">
                {onWatchlist && <Icon name="watchlist" size={16} />}
                {item.rewatches > 0 && (
                  <>
                    <Icon name="rewatch" size={16} />
                    <span className="mr-1">{item.rewatches}</span>
                  </>
                )}
                {watched}
              </span>
            </span>
            <Menu
              label={`More for ${title}`}
              icon="more"
              groups={[
                {
                  items: [
                    { id: 'log', label: item.type === 'tv' ? 'Log an episode' : 'Log it again', onSelect: () => log.open({ mediaKey: item.key }) },
                    { id: 'wl', label: onWatchlist ? 'Remove from watchlist' : 'Add to watchlist', onSelect: () => void watchlist() },
                    { id: 'open', label: item.type === 'tv' ? 'Open the show' : 'Open the film', onSelect: () => navigate(detailPathForKey(item.key)) },
                  ],
                },
              ]}
            />
          </>
        }
      />
    </li>
  )
})

export function ShelfList({ items, watchlist, resetKey }: { items: ShelfEntry[]; watchlist: Set<string>; resetKey: string }) {
  const { count, sentinel, done } = useIncremental(items.length, STEP, resetKey)
  return (
    <>
      <ul className="shelf-list" aria-label="Shelf, as a list">
        {items.slice(0, count).map((it) => (
          <ShelfListRow key={it.key} item={it} onWatchlist={watchlist.has(it.key)} />
        ))}
      </ul>
      {!done && <div ref={sentinel} className="shelf-sentinel" aria-hidden="true" />}
    </>
  )
}
