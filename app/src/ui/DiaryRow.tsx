/**
 * Diary row, the ledger line (spec §12.6). The WHOLE row is one link (to the
 * entry editor by default) with one composed name; the thumb is aria-hidden.
 * Grid 48 / 36 / text / right. Day numeral + weekday (numeral omitted when the
 * day repeats), the accent now-dot on today's row, title (+ S1·E3), original
 * title, "Dir. Kurosawa · 1957" caption (+ pending ring), and on the right the
 * rating per style, rewatch ↻ / review ¶ glyphs and the accession number.
 * Used by Diary (F4) and the detail pages' "Your history" (F3).
 * Swipe actions are added by the Diary feature around this row.
 */
import { Link } from 'react-router'
import type { Entry, Media } from '../db/db'
import { dayOf, formatShortDate, today, weekdayShort } from '../lib/dates'
import { paths } from '../lib/routes'
import { ratingLabel } from '../lib/rating'
import { pad4, surname, unitLabel } from '../lib/text'
import { useLongPress } from '../lib/useLongPress'
import { useSettings } from '../settings/settings'
import { useLogSheet } from '../components/logSheet'
import { Cover } from './Cover'
import { macronSafe } from './Names'
import { Heart } from './Heart'
import { Icon } from './Icon'
import { OriginalTitle } from './OriginalTitle'
import { Rating } from './Rating'

export interface DiaryRowProps {
  entry: Entry
  /** The cached media (a stub title is used while it loads). */
  media?: Media
  /** The previous row is the same day: omit the numeral. */
  repeatDay?: boolean
  /** Waiting to sync (pending ring at the end of the caption). */
  pending?: boolean
  /** Default: the entry editor. */
  to?: string
  /** Default: open the Log sheet for this media (quick re-log). */
  onLongPress?: () => void
  className?: string
}

export function DiaryRow({ entry, media, repeatDay, pending, to, onLongPress, className = '' }: DiaryRowProps) {
  const [settings] = useSettings()
  const log = useLogSheet()
  const lp = useLongPress(onLongPress ?? (() => log.open({ mediaKey: entry.mediaKey })))
  const m = media ?? { key: entry.mediaKey, title: '…', type: 'movie' as const }
  const isToday = entry.watchedOn === today()
  const unit = unitLabel(entry)
  // A like reads the same everywhere (§12.10): a filled 14px heart. Rating draws it itself in
  // like mode or when there is no rating; otherwise it sits with the rewatch / review glyphs.
  const likeGlyph = entry.liked && settings.rating !== 'like' && entry.rating != null
  const dir = media?.directors?.[0]
  const caption = [dir ? `${media?.type === 'tv' ? '' : 'Dir. '}${surname(dir)}` : '', media?.year ? String(media.year) : ''].filter(Boolean).join(' · ')
  const name = [
    `${m.title}${unit ? `, ${unit}` : ''}`,
    media?.year,
    settings.rating !== 'like' && entry.rating != null ? `rated ${ratingLabel(entry.rating, settings.rating)}` : '',
    entry.liked ? 'liked' : '',
    `watched ${isToday ? 'today, ' : ''}${formatShortDate(entry.watchedOn)}`,
    entry.rewatch ? 'rewatch' : '',
    entry.review ? 'has review' : '',
    pending ? 'waiting to sync' : '',
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <Link to={to ?? paths.entry(entry.id)} className={`drow ${className}`} aria-label={name} {...lp}>
      <span className={`dd${repeatDay ? ' is-rep' : ''}`} aria-hidden="true">
        {isToday && !repeatDay && <i className="now-dot" />}
        <span className="type-day text-ink">{dayOf(entry.watchedOn)}</span>
        <span className="type-label mt-0.5 text-ink-2">{weekdayShort(entry.watchedOn)}</span>
      </span>
      <span aria-hidden="true">
        <Cover media={m} width={36} label={false} />
      </span>
      <span className="tx" aria-hidden="true">
        <span className="type-title clamp-2 text-ink">
          {m.title}
          {unit && <span className="type-label ml-2 text-ink-2">{unit}</span>}
        </span>
        {media && <OriginalTitle media={media} />}
        {(caption || pending) && (
          <span className="drow-caption type-caption text-muted">
            {macronSafe(caption)}
            {pending && <i className="pend" />}
          </span>
        )}
      </span>
      <span className="rc" aria-hidden="true">
        <Rating entry={entry} size={14} />
        {(entry.rewatch || entry.review || likeGlyph) && (
          <span className="gl">
            {likeGlyph && <Heart size={14} />}
            {entry.rewatch && <Icon name="rewatch" size={16} />}
            {entry.review && <Icon name="review" size={16} />}
          </span>
        )}
        <span className="type-caption text-muted">No. {pad4(entry.accession)}</span>
      </span>
    </Link>
  )
}
