/**
 * A ledger list row (search results, watchlist list, shelf list, Tonight):
 * thumb, title (2-line clamp), original title (muted, per setting), caption,
 * and an `aside` slot on the right for actions (kept outside the link so
 * buttons never nest inside it). Long-press / right-click opens the Log sheet.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { CoverMedia } from '../lib/covers'
import { detailPathForKey } from '../lib/routes'
import { useLongPress } from '../lib/useLongPress'
import { useLogSheet } from '../components/logSheet'
import { Cover } from './Cover'
import { macronSafe } from './Names'
import { OriginalTitle } from './OriginalTitle'

export interface MediaRowProps {
  media: CoverMedia & { key: string; originalLanguage?: string }
  caption?: ReactNode
  /** Right-hand slot (rating, "Log it" CTA, icon buttons). */
  aside?: ReactNode
  /** Link target (default: the detail page). Ignored when onClick is set. */
  to?: string
  /** Make the main area a button instead of a link (pick lists in the Log sheet). */
  onClick?: () => void
  /** 'sm' = 36px thumb (pick lists), 'md' = 48px (default). */
  size?: 'sm' | 'md'
  watched?: boolean
  /** Long-press action (default: open the Log sheet). Pass null to disable. */
  onLongPress?: (() => void) | null
  /** Extra text after the title, e.g. "S1·E3". */
  titleSuffix?: string
  className?: string
}

export function MediaRow({ media, caption, aside, to, onClick, size = 'md', watched, onLongPress, titleSuffix, className = '' }: MediaRowProps) {
  const log = useLogSheet()
  const lp = useLongPress(onLongPress === null ? undefined : (onLongPress ?? (() => log.open({ mediaKey: media.key }))))
  const thumb = size === 'sm' ? 36 : 48
  const inner = (
    <>
      <Cover media={media} width={thumb} watched={watched} label={false} />
      <span className="grid min-w-0 gap-0.5">
        <span className="lrow-title type-title clamp-2 text-ink">
          {media.title}
          {titleSuffix ? <span className="type-label ml-2 text-ink-2">{titleSuffix}</span> : null}
        </span>
        <OriginalTitle media={media} />
        {caption && <span className="type-caption text-muted">{typeof caption === 'string' ? macronSafe(caption) : caption}</span>}
      </span>
    </>
  )
  const mainClass = `grid min-w-0 items-center gap-3.5 text-left no-underline ${size === 'sm' ? 'grid-cols-[36px_minmax(0,1fr)]' : 'grid-cols-[48px_minmax(0,1fr)]'}`
  return (
    <div className={`lrow !grid-cols-[minmax(0,1fr)_auto] ${size === 'sm' ? 'is-sm' : ''} ${className}`}>
      {onClick ? (
        <button type="button" className={mainClass} onClick={onClick} {...lp}>
          {inner}
        </button>
      ) : (
        <Link to={to ?? detailPathForKey(media.key)} className={mainClass} {...lp}>
          {inner}
        </Link>
      )}
      {aside && <div className="flex items-center justify-end gap-1">{aside}</div>}
    </div>
  )
}
