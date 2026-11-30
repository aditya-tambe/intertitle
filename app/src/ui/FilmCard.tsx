/**
 * Film card for grids (spec §12.4): the 2:3 cover with its lift, then 8px
 * down the year in caption and the rating as a numeral ("4½/5") if logged.
 * Real posters also show the title (title-sm, 2-line clamp) above the year;
 * placeholders carry their own title, so the caption hides it.
 * Watched → ticket punch (only pass `watched` where watched and unwatched mix).
 * Watchlisted → a 16px ribbon after the year. No "+" badges: long-press /
 * right-click opens the Log sheet. Tap opens detail.
 */
import { Link } from 'react-router'
import { useSettings } from '../settings/settings'
import type { CoverMedia, CoverSpec } from '../lib/covers'
import { detailPathForKey } from '../lib/routes'
import { useLongPress } from '../lib/useLongPress'
import { useLogSheet } from '../components/logSheet'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { Rating } from './Rating'

export interface FilmCardProps {
  media: CoverMedia & { key: string }
  /** Latest entry, for the rating numeral. */
  entry?: { rating: number | null; liked: boolean } | null
  watched?: boolean
  onWatchlist?: boolean
  accession?: number
  spec?: CoverSpec
  /** Default: the detail page. */
  to?: string
  /** Default: open the Log sheet for this media. */
  onLongPress?: () => void
  /** Rendered cover width hint for poster size (grids ≈ 110). */
  width?: number
  className?: string
}

export function FilmCard({ media, entry, watched, onWatchlist, accession, spec, to, onLongPress, width = 120, className = '' }: FilmCardProps) {
  const [settings] = useSettings()
  const log = useLogSheet()
  const lp = useLongPress(onLongPress ?? (() => log.open({ mediaKey: media.key })))
  const realPoster = !!media.posterPath && settings.posters === 'show'
  const name = `${media.title}${media.year ? `, ${media.year}` : ''}${watched ? ', watched' : ''}${onWatchlist ? ', on watchlist' : ''}`
  return (
    <Link to={to ?? detailPathForKey(media.key)} className={`ccard ${className}`} aria-label={name} {...lp}>
      <Cover media={media} spec={spec} watched={watched} accession={accession} label={false} poster={realPoster ? undefined : false} sizeHint={width} />
      {realPoster && <p className="ccard-title type-title-sm clamp-2 text-ink" aria-hidden="true">{media.title}</p>}
      <div className={`ccard-meta${realPoster ? ' !mt-1' : ''}`} aria-hidden="true">
        {media.year && <span className="type-caption text-muted">{media.year}</span>}
        {onWatchlist && <Icon name="watchlist" size={16} className="text-ink-2" />}
        {entry && <Rating entry={entry} size={12} />}
      </div>
    </Link>
  )
}
