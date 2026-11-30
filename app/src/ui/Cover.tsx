/**
 * A film or show cover (spec §9): the real TMDB poster when there is one (and
 * posters aren't hidden in Settings), always laid over the seeded placeholder,
 * which shows while loading and crossfades out (200ms). Placeholders are one of
 * four archetypes — Binding, Label, Still, Leader — sized with container queries.
 *
 * Common widths: 36 (diary thumb), 48 (rows), 64 (sheet header), 96, 120 (grids), 240 (detail).
 * Omit `width` to fill the parent (grids, shelf rows).
 */
import { memo, useState } from 'react'
import { useSettings } from '../settings/settings'
import { coverSpec, coverInitial, deriveShortTitle, fitFaceTitle, wrapLines, labelLineChars, nbHyphen, ORNAMENTS, SILHOUETTES, type CoverMedia, type CoverSpec } from '../lib/covers'
import { posterSizeFor, posterUrl, useImageCors } from '../lib/tmdb'
import { hasMacron, pad4 } from '../lib/text'
import { Monogram } from './Monogram'

export interface CoverProps {
  media: CoverMedia
  /** Rendered CSS width in px. Omit to fill the parent. */
  width?: number
  /** Expected rendered width when it fills its parent (picks the poster size; does not set width). */
  sizeHint?: number
  /** Pre-computed spec (rows use rowSpecs for the neighbour rule). */
  spec?: CoverSpec
  /** Logged films print their accession number on the Binding head. */
  accession?: number
  /** Ticket punch: only where watched and unwatched films mix (watchlist, search, mixed grids). */
  watched?: boolean
  /** Animate the punch (first log). */
  punchAnim?: boolean
  /** Force the placeholder (false) or allow the poster (true). Default: Settings → posters. */
  poster?: boolean
  /** Accessible name ("Title, Year"), or false when the parent carries the label (decorative). */
  label?: string | false
  className?: string
}

function Placeholder({ media, spec, accession, w }: { media: CoverMedia; spec: CoverSpec; accession?: number; w: number }) {
  const narrow = w < 120
  const year = media.year ? String(media.year) : ''
  const full = narrow && media.title.length > 18 ? (media.shortTitle ?? deriveShortTitle(media.title) ?? media.title) : media.title
  const title = nbHyphen(full)
  const letter = coverInitial(media.title)
  if (spec.arch === 'binding') {
    // Never ellipsised (spec §9): the title if it wraps into the block, else the short title, else none.
    // Line capacity is constant in cqw: ≤ 14 characters set UPPER at 11cqw (≈ 8 per line), longer in
    // sentence case at 10cqw (≈ 14 per line, a little generous).
    // A short title that won't fit in caps (one long word: "Severance") is set in sentence case instead.
    const maxL = spec.band ? 2 : 3
    const fitB = (t: string): 'caps' | 'text' | null => (t.length <= 14 && wrapLines(t, 8) <= maxL ? 'caps' : wrapLines(t, 14) <= maxL ? 'text' : null)
    const shortT = media.shortTitle ?? deriveShortTitle(media.title)
    const bt = fitB(full) ? full : shortT && fitB(shortT) ? shortT : null
    const caps = bt ? fitB(bt) === 'caps' : false
    return (
      <>
        <div className="cv-tex" />
        <div className={`cv-frame${spec.dbl ? ' dbl' : ''}`} />
        {spec.band ? <div className="cv-band" /> : <div className="cv-no">{accession ? `No. ${pad4(accession)}` : `Cat. ${spec.cat}`}</div>}
        <svg className="cv-orn" viewBox="0 0 20 20" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ORNAMENTS[spec.orn] }} />
        <div className="cv-tb">
          {bt && <div className={`cv-title${caps ? ' short' : ''}`}>{nbHyphen(bt)}</div>}
          <i className="cv-hr" />
          {media.directors?.[0] && (hasMacron(media.directors[0]) ? <div className="cv-dir nm-names">{media.directors[0].normalize('NFC').toLowerCase()}</div> : <div className="cv-dir">{media.directors[0]}</div>)}
          {year && <div className="cv-yr">{year}</div>}
        </div>
        <div className="cv-letter">{letter}</div>
      </>
    )
  }
  if (spec.arch === 'label') {
    // Two lines at most, never ellipsised: the full title, else the short title, else none.
    const lt = fitFaceTitle(media.title, media.shortTitle, labelLineChars(w), 2)
    return (
      <>
        <div className="cv-tex" />
        <div className="cv-strip" />
        <div className="cv-label">
          {lt && <div className="lt">{nbHyphen(lt)}</div>}
          <div className="lr" />
          <div className="lm">
            <span>
              {year}
              {media.runtime ? ` · ${media.runtime}′` : ''}
            </span>
            <span className="fmt">{spec.fmt}</span>
          </div>
        </div>
        <div className="cv-sideline" />
        <div className="cv-foot">
          <Monogram />
        </div>
        {spec.wear && <div className="cv-scuff" />}
      </>
    )
  }
  if (spec.arch === 'still')
    return (
      <>
        <div className="cv-still" style={{ ['--hz' as string]: `${spec.hz}%`, ['--sx' as string]: `${spec.sx}%`, ['--cl2' as string]: `var(--color-cloth-${spec.ground})` }}>
          {spec.sun && <i className="cv-sun" />}
          <i className="cv-ground" />
          <svg className="cv-sil" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SILHOUETTES[spec.sil] }} />
        </div>
        <div className="cv-grain22" />
        <div className="cv-vig" />
        <div className="cv-stillband">
          <div className="st">{title}</div>
          {year && <div className="sy">{year}</div>}
        </div>
      </>
    )
  return (
    <>
      <div className="cv-tex" />
      <div className="cv-ring" />
      <div className="cv-digit">{spec.digit}</div>
      <div className="cv-ltitle">
        {title}
        {year && <span>{year}</span>}
      </div>
    </>
  )
}

export const Cover = memo(function Cover({ media, width, sizeHint, spec, accession, watched, punchAnim, poster, label, className = '' }: CoverProps) {
  const [settings] = useSettings()
  const s = spec ?? coverSpec(media, settings.theme)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [contain, setContain] = useState(false)
  const img = useImageCors()
  const allowPoster = poster ?? settings.posters === 'show'
  const src = allowPoster && !failed ? posterUrl(media.posterPath, posterSizeFor(width ?? sizeHint ?? 160)) : null
  const name = label === false ? undefined : (label ?? `${media.title}${media.year ? `, ${media.year}` : ''}${watched ? ', watched' : ''}`)
  const long = s.arch === 'still' && media.title.length > 12

  return (
    <div
      className={`cover ${s.arch}${s.arch === 'binding' && s.band ? ' band' : ''}${long ? ' is-long' : ''}${src && loaded ? ' has-poster' : ''} ${className}`}
      style={{ ['--cl' as string]: `var(--color-cloth-${s.cloth})`, ['--fl' as string]: `var(--color-foil-${s.cloth})`, width: width ? `${width}px` : undefined }}
      {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}
    >
      <Placeholder media={media} spec={s} accession={accession} w={width ?? sizeHint ?? 120} />
      {src && (
        <img
          key={img.attempt}
          className={`cv-poster${loaded ? ' is-loaded' : ''}${contain ? ' is-contain' : ''}`}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          crossOrigin={img.crossOrigin}
          onLoad={(e) => {
            const img = e.currentTarget
            if (img.naturalWidth && img.naturalHeight && Math.abs(img.naturalWidth / img.naturalHeight - 2 / 3) / (2 / 3) > 0.05) setContain(true)
            setLoaded(true)
          }}
          onError={() => img.retry(src, () => setFailed(true))}
        />
      )}
      {watched && <i className={`cv-punch${punchAnim ? ' is-anim' : ''}`} aria-hidden="true" />}
    </div>
  )
})
