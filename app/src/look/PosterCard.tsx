/**
 * PosterCard and PeelImg: ui.js posterCard() / peelImg() markup, as React.
 * A poster that links to its film page. The duotone print sits on top; on hover / focus / a held press it peels up
 * to reveal the full-colour still, which is only fetched (from cache) the first time the card is touched.
 * Calm shows the real poster (no duotone, no peel); the markup is the same.
 * Every .pc[data-key] gets the global poster quick menu (long-press, right-click, '.', the ⋯ corner fold) unless it
 * sits inside [data-own-menu].
 */
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { posterUrl, type PosterSize } from '../lib/tmdb'
import { detailPathForKey } from '../lib/routes'
import { useSettings } from '../settings/settings'
import { Icon } from './Icon'
import { Img } from './type'
import { Stars } from './Stars'
import { wob } from './motion'

/* ---------------- PeelImg ---------------- */
export interface PeelImgProps {
  /** A full URL (posterUrl / backdropUrl / imageUrl from lib/tmdb, proxied), or… */
  src?: string | null
  /** …a TMDB image path, sized with `size`. */
  path?: string | null
  size?: PosterSize
  className?: string
  alt?: string
  /** Inner content after the image (a flag, a stamp). */
  children?: ReactNode
  /** loading="lazy" by default; "eager" for above-the-fold art. */
  loading?: 'lazy' | 'eager'
}

/** The peel structure for any art: `<span class="pimg peel"><img class="duo fade top"></span>`. Wrap in .pcw or .peel-host for the hover peel. */
export function PeelImg({ src, path, size = 'w342', className = '', alt = '', children, loading = 'lazy' }: PeelImgProps) {
  const url = src ?? posterUrl(path, size)
  const ref = useRef<HTMLSpanElement>(null)
  const [prep, setPrep] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || prep) return
    const on = () => setPrep(true)
    el.addEventListener('peelprep', on)
    return () => el.removeEventListener('peelprep', on)
  }, [prep])
  if (!url) return null
  return (
    <span ref={ref} className={`pimg peel${ready ? ' peel-ready' : ''}${className ? ` ${className}` : ''}`}>
      {prep ? (
        <img
          className="base"
          alt=""
          aria-hidden="true"
          decoding="async"
          crossOrigin="anonymous"
          src={url}
          onLoad={() => setTimeout(() => setReady(true), 60)} // decode() can stall in throttled tabs
        />
      ) : null}
      <Img className="duo fade top" src={url} alt={alt} loading={loading} />
      {children}
    </span>
  )
}

/** Loved / rewatch marks (ui.js marksSVG). */
export function Marks({ liked, rewatch }: { liked?: boolean; rewatch?: boolean }) {
  if (!liked && !rewatch) return null
  return (
    <span className="marks">
      {liked ? (
        <span className="lk" aria-label="liked">
          <Icon name="heart" />
        </span>
      ) : null}
      {rewatch ? (
        <span className="rw" aria-label="rewatch">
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
  const label = `${title}${year ? `, ${year}` : ''}${isTv ? ', series' : ''}${stars ? `, rated ${stars} of 5` : ''}`
  const art = url ? (
    <PeelImg src={url} loading={loading}>
      {flag ? <span className="flag">{flag}</span> : null}
    </PeelImg>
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
            <span className="meta" style={{ fontSize: '9.5px' }}>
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
