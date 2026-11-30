/**
 * Rating display for lists, cards and detail, respecting the rating style
 * (data-rating / settings.rating, spec §11.3 + §12.10):
 *   stars → ink stars at ≥14px, or the numeral "4½/5" below 14 (cards, tiles)
 *   ten   → "9" in a 1px boxed tabular numeral
 *   like  → a heart + visually hidden "Liked" (rated-but-unliked shows nothing)
 * A like with no rating never shows empty stars: it shows the heart alone.
 */
import { useSettings } from '../settings/settings'
import { ratingLabel, ratingText, type RatingMode } from '../lib/rating'
import { Heart } from './Heart'
import { Stars } from './Stars'

export interface RatingProps {
  entry: { rating: number | null; liked: boolean } | null | undefined
  /** Star size; below 14 the numeral form is used. Default 14. */
  size?: number
  /** Override the user's rating style. */
  mode?: RatingMode
  className?: string
}

export function Rating({ entry, size = 14, mode, className = '' }: RatingProps) {
  const [settings] = useSettings()
  const m = mode ?? settings.rating
  if (!entry) return null
  const { rating, liked } = entry
  if (m === 'like' || rating == null) {
    if (!liked) return null
    return (
      <span className={`inline-flex items-center ${className}`}>
        <Heart size={Math.max(14, size)} />
        <span className="vh">Liked</span>
      </span>
    )
  }
  if (m === 'ten')
    return (
      <span className={`ten-box ${className}`} role="img" aria-label={ratingLabel(rating, 'ten')}>
        {rating}
      </span>
    )
  if (size < 14)
    return (
      <span className={`rating-num ${className}`} role="img" aria-label={ratingLabel(rating, 'stars')}>
        {ratingText(rating)}
        <span className="of">/5</span>
      </span>
    )
  return <Stars value={rating} size={size >= 28 ? 28 : size >= 20 ? 20 : 14} className={className} />
}
