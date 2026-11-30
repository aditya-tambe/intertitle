/**
 * A spine (spec §9.6): same cloth as the cover, height = the row's cover height.
 * Titled spines are 34 / 40 / 44 wide (DVD / VHS / Blu-ray) with a label band
 * (year), a vertical title fitted by fitSpineTitle (never an ellipsis), and the
 * portal monogram at the foot. Slivers (14–22) carry no text and are aria-hidden.
 * In Screening Room every titled spine is a tape spine.
 */
import { memo } from 'react'
import { useSettings } from '../settings/settings'
import { coverSpec, fitSpineTitle, nbHyphen, spineWidth, type CoverMedia, type CoverSpec } from '../lib/covers'
import { Monogram } from './Monogram'

export interface SpineProps {
  media: CoverMedia
  spec?: CoverSpec
  /** false = an unlabelled sliver. Default true. */
  titled?: boolean
  /** px; used to fit the title. Default 132 (the comfortable shelf row). */
  height?: number
  /** Accessible name; false = decorative. Default "Title, Year". */
  label?: string | false
  className?: string
}

export const Spine = memo(function Spine({ media, spec, titled = true, height = 132, label, className = '' }: SpineProps) {
  const [settings] = useSettings()
  const s = spec ?? coverSpec(media, settings.theme)
  const tape = settings.theme === 'screening'
  const w = spineWidth(s, titled)
  const cloth = s.arch === 'still' ? s.ground : s.cloth
  const style = { width: `${w}px`, ['--cl' as string]: `var(--color-cloth-${cloth})`, ['--fl' as string]: `var(--color-foil-${cloth})` }
  if (!titled) return <div className={`spine ${className}`} style={style} aria-hidden="true" />
  const fit = fitSpineTitle(nbHyphen(media.title), { height, width: w, tape, shortTitle: media.shortTitle })
  const name = label === false ? undefined : (label ?? `${media.title}${media.year ? `, ${media.year}` : ''}`)
  return (
    <div className={`spine${tape ? ' tape' : ''} ${className}`} style={style} {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}>
      {media.year && <div className="sb">{tape ? media.year : String(media.year).slice(2)}</div>}
      {fit && (
        <div className="stt" style={{ fontSize: `${fit.size}px`, letterSpacing: `${fit.tracking}em` }}>
          {fit.lines.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>
      )}
      {w >= 34 && (
        <div className="smono">
          <Monogram />
        </div>
      )}
    </div>
  )
})
