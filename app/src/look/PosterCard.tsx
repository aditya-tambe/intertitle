/**
 * PosterCard and PosterImg: ui.js posterCard() markup, as React.
 * A poster, in its own colours, that links to its film page.
 * Every .pc[data-key] gets the global poster quick menu (long-press, right-click, '.', the ⋯ corner fold) unless it
 * sits inside [data-own-menu].
 */
import { type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { posterUrl, type PosterSize } from '../lib/tmdb'
import { detailPathForKey } from '../lib/routes'
import { useSettings } from '../settings/settings'
import { Icon } from './Icon'
import { Img } from './type'
import { Stars } from './Stars'
import { wob } from './motion'
import { posterLabel } from './posterLabel'

/* ---------------- PosterImg ---------------- */
export interface PosterImgProps {
  /** A full URL (posterUrl / backdropUrl / imageUrl from lib/tmdb, proxied). */
  src?: string | null
  className?: string
  alt?: string
  /** Inner content after the image (a flag, a stamp). */
  children?: ReactNode
  /** loading="lazy" by default; "eager" for above-the-fold art. */
  loading?: 'lazy' | 'eager'
}

/** A poster on its plate: `<span class="pimg"><img class="fade"></span>`. */
export function PosterImg({ src, className = '', alt = '', children, loading = 'lazy' }: PosterImgProps) {
  if (!src) return null
  return (
    <span className={`pimg${className ? ` ${className}` : ''}`}>
      <Img className="fade" src={src} alt={alt} loading={loading} />
      {children}
    </span>
  )
}

/** Loved / rewatch marks (ui.js marksSVG). role="img": a label on a plain span is ignored by some screen readers. */
export function Marks({ liked, rewatch }: { liked?: boolean; rewatch?: boolean }) {
  if (!liked && !rewatch) return null
  return (
    <span className="marks">
      {liked ? (
        <span className="lk" role="img" aria-label="loved">
          <Icon name="heart" />
        </span>
      ) : null}
      {rewatch ? (
        <span className="rw" role="img" aria-label="rewatch">
          <Icon name="re" />
        </span>
      ) : null}
    </span>
  )
}

/* ---------------- PosterCard ---------------- */
export interface PosterCardProps {
  /** "movie:603" / "tv:1399": data-key for the quick menu, the morph and the link. */
  mediaKey: string
  title: string
  year?: string | number | null
  /** TMDB poster path ("/abc.jpg"); or pass `src`. */
  posterPath?: string | null
  src?: string | null
  /** TMDB size for posterPath. Default w342. */
  size?: PosterSize
  /** 0–5: the earned stars under the title. */
  stars?: number
  liked?: boolean
  rewatch?: boolean
  /** A small meta line under the stars ("2 days ago"). */
  sub?: string
  /** A pop flag on the corner ("new", "s2"). */
  flag?: string
  /** 'a' (default) links to the film page; 'button' calls onClick (pickers, the log sheet). */
  tag?: 'a' | 'button'
  /** Link target override (default: the title's film/show page). */
  to?: string
  onClick?: (e: ReactMouseEvent<HTMLElement>) => void
  /**
   * The screen has its own menu for this card (it handles long-press itself and sits inside [data-own-menu]).
   * The ⋯ fold then calls onMenu instead of opening the global quick menu.
   */
  menu?: boolean
  onMenu?: (anchor: HTMLElement) => void
  /** Extra classes on the .pcw wrapper. */
  className?: string
  /** Loading hint for the image. */
  loading?: 'lazy' | 'eager'
}

export function PosterCard({ mediaKey, title, year, posterPath, src, size = 'w342', stars = 0, liked, rewatch, sub = '', flag = '', tag = 'a', to, onClick, menu = false, onMenu, className = '', loading = 'lazy' }: PosterCardProps) {
  const [settings] = useSettings()
  const id = Number(mediaKey.split(':')[1]) || 1
  const isTv = mediaKey.startsWith('tv:')
  const url = settings.posters === 'hide' ? null : (src ?? posterUrl(posterPath, size))
  const label = posterLabel({ title, year, isTv, stars, liked, rewatch, flag, sub })
  const art = url ? (
    <PosterImg src={url} loading={loading}>
      {flag ? <span className="flag">{flag}</span> : null}
    </PosterImg>
  ) : (
    <span className="pimg">
      <span className="noart">{title}</span>
      {flag ? <span className="flag">{flag}</span> : null}
    </span>
  )
  const inner = (
    <>
      {art}
      <span className="pt" aria-hidden="true">
        {title}
      </span>
      {stars || liked || rewatch || sub ? (
        <span className="ps" aria-hidden="true">
          <Stars rating={stars} />
          <Marks liked={liked} rewatch={rewatch} />
          {sub ? (
            <span className="meta">
              {sub}
            </span>
          ) : null}
        </span>
      ) : null}
    </>
  )
  return (
    <div className={`pcw${className ? ` ${className}` : ''}`} data-key={mediaKey} style={{ ['--hr' as string]: `${wob(id, 2.4).toFixed(2)}deg` }}>
      {tag === 'a' ? (
        <Link className="pc" to={to ?? detailPathForKey(mediaKey)} data-key={mediaKey} aria-label={label} onClick={onClick}>
          {inner}
        </Link>
      ) : (
        <button className="pc" type="button" data-key={mediaKey} aria-label={label} onClick={onClick}>
          {inner}
        </button>
      )}
      <button
        className="pmore"
        type="button"
        tabIndex={-1}
        aria-label={`More for ${title}`}
        {...(menu ? { 'data-menu': mediaKey } : { 'data-fold': mediaKey })}
        onClick={
          menu && onMenu
            ? (e) => {
                e.preventDefault()
                onMenu(e.currentTarget)
              }
            : undefined
        }
      >
        <Icon name="dots" />
      </button>
    </div>
  )
}
