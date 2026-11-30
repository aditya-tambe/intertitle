/**
 * A Plate (spec §4.4): a single-ink engraving with its book-plate caption
 * "PL. III · THE HOUSE" (omitted below 120px). At most one plate per screen;
 * none on Today, none on screens with more than 6 covers.
 * Sizes: 96, 160 (empty states), 240 (onboarding, Year card), 400 (hero).
 */
import { useId } from 'react'
import { PLATES, plateMarkup, plateStrokeScale, type PlateIndex } from './plates'

export interface PlateProps {
  index: PlateIndex
  /** Max width in px (default 160). */
  width?: number
  /** Show the caption (default true; never shown below 120px). */
  caption?: boolean
  /** Accessible description (default "Plate III, The House: an engraving"). */
  label?: string
  className?: string
}

export function Plate({ index, width = 160, caption = true, label, className = '' }: PlateProps) {
  const uid = useId()
  const P = PLATES[index]
  return (
    <figure className={`grid justify-items-center ${className}`} style={{ width: '100%', maxWidth: width }}>
      <svg
        className="plate-svg"
        viewBox="0 0 240 200"
        role="img"
        aria-label={label ?? `Plate ${P.n}, ${P.name}: an engraving`}
        style={{ ['--pk' as string]: plateStrokeScale(width) }}
        dangerouslySetInnerHTML={{ __html: plateMarkup(index, `pl${uid}`, width) }}
      />
      {caption && width >= 120 && (
        <figcaption className="plate-cap type-label" aria-hidden="true">
          Pl. {P.n} · {P.name}
        </figcaption>
      )}
    </figure>
  )
}

export { PLATES, type PlateIndex } from './plates'
