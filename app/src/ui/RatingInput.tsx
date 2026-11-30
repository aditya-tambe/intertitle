/**
 * The rating strip (log sheet §12.5, entry editor): picks the right control for
 * the rating style and shows the live readout numeral on the right (the strip's hero).
 *   stars → 5 half-star cells (28) + "4½"
 *   ten   → hairline 0–10 scale + "9"
 *   like  → one 56px heart toggle with "Like" / "Liked"
 */
import { useState } from 'react'
import { useSettings } from '../settings/settings'
import { ratingText, type RatingMode } from '../lib/rating'
import { Stars } from './Stars'
import { TenScale } from './TenScale'
import { HEART_PATH } from './Heart'

export interface RatingInputProps {
  value: number | null
  liked: boolean
  /** Committed rating (first star tap saves in the log sheet). */
  onRate: (v: number) => void
  /** Like mode: toggled. */
  onLike: (liked: boolean) => void
  /** Defaults to the user's rating style. */
  mode?: RatingMode
  /** Hide the readout numeral. */
  noReadout?: boolean
  className?: string
}

export function RatingInput({ value, liked, onRate, onLike, mode, noReadout, className = '' }: RatingInputProps) {
  const [settings] = useSettings()
  const m = mode ?? settings.rating
  const [preview, setPreview] = useState<number | null>(null)
  const shown = preview ?? value

  if (m === 'like')
    return (
      <div className={`rater ${className}`}>
        <button type="button" className="heart-toggle" aria-pressed={liked} onClick={() => onLike(!liked)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d={HEART_PATH} />
          </svg>
          <span className="type-label">{liked ? 'Liked' : 'Like'}</span>
        </button>
      </div>
    )

  return (
    <div className={`rater ${className}`}>
      {m === 'ten' ? <TenScale value={value} onChange={onRate} onPreview={setPreview} /> : <Stars value={value} size={28} onChange={onRate} onPreview={setPreview} />}
      {!noReadout && (
        <span className="rater-readout" aria-hidden="true">
          {shown == null ? '–' : m === 'ten' ? shown : ratingText(shown)}
        </span>
      )}
    </div>
  )
}
