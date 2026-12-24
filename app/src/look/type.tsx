/**
 * Print primitives: Giant (glyph-split giant headings), Badge (rotating sticker), Sticker, HeroArt (film
 * cut-outs), Img. Ported from mockups/e-app/js/core.js giant / badge / heroArt and lib.js heroArt (fan).
 * They emit the mockup's exact markup and class names, so look.css styles them.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ImgHTMLAttributes, type ReactNode, type Ref } from 'react'
import { fitImageUrl } from '../lib/tmdb'
import { queueFit } from './fit'
import { queueBatchFit } from './fitQueue'
import { glyphs } from './glyphs'

/* ---------------- Giant ---------------- */
type GiantTag = 'h1' | 'h2' | 'h3' | 'p' | 'span' | 'div'
export interface GiantProps {
  /** The words. "|" breaks lines ("make it|yours."). Lowercased by CSS. */
  text: string
  /** Element to render. Default h1 (a page's title); use h2/p/span below it. */
  as?: GiantTag
  /** Share of the box width to fill. Default .96. */
  fit?: number
  /** Cap in px on phone (and desktop unless maxD). Default 320. */
  max?: number
  /** Cap in px at ≥1000px. */
  maxD?: number
  /** Long lists: fit in one batched pass (lib.js lazyFit/fitBatch) instead of one by one. */
  lazy?: boolean
  className?: string
  id?: string
  /** Rendered inside the final "." glyph, which gets class "dot" (lib.js dotGiant: a badge that IS the full stop). */
  dot?: ReactNode
  /** Extra markup at the end inside the giant (lib.js giantWith: hero art, a badge). */
  children?: ReactNode
  /** Screen-reader text, if it should differ from the words. */
  label?: string
  style?: CSSProperties
  ref?: Ref<HTMLElement>
}

/** "today." → per-letter spans inside clipped lines, so letters can rise in on a spring. Fits its width on mount. */
export function Giant({ text, as = 'h1', fit = 0.96, max = 320, maxD = 0, lazy = false, className = '', id, dot, children, label, style, ref }: GiantProps) {
  const own = useRef<HTMLElement | null>(null)
  const lines = String(text).split('|')
  const lastLine = lines[lines.length - 1]
  // giants print lowercase (CSS), so a title's capital G still hangs a descender: test the lowercased line
  const desc = /[gjpqy,]/.test(lastLine.toLowerCase()) ? ' desc' : ''
  const pieces = lines.map(glyphs)
  // each line's first piece index, so --ci runs on across lines without a counter mutated during render
  const starts = pieces.map((_, li) => pieces.slice(0, li).reduce((n, p) => n + p.length, 0))
  const count = pieces.reduce((n, p) => n + p.length, 0)
  const lastDot = dot !== undefined && lastLine.endsWith('.')
  const Tag = as as 'h1'

  useLayoutEffect(() => {
    const el = own.current
    if (!el) return
    if (lazy) queueBatchFit(el)
    else queueFit(el)
  }, [text, fit, max, maxD, lazy])

  const setRef = (el: HTMLElement | null) => {
    own.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) (ref as { current: HTMLElement | null }).current = el
  }

  const fitAttrs = lazy ? { 'data-lfit': fit } : { 'data-fit': fit }
  return (
    <Tag
      ref={setRef as Ref<HTMLHeadingElement>}
      className={`giant${desc}${className ? ` ${className}` : ''}`}
      {...fitAttrs}
      data-max={max}
      data-max-d={maxD || undefined}
      id={id}
      tabIndex={-1}
      style={{ ...style, ['--n' as string]: String(count || 1) }}
    >
      <span className="sr-only">{label ?? lines.join(' ')}</span>
      <span className="gi" aria-hidden="true">
        {pieces.map((chars, li) => {
          return (
            <span className="gl" key={li}>
              {chars.map((ch, i) => {
                const n = starts[li] + i
                const isDot = lastDot && li === lines.length - 1 && i === chars.length - 1
                return (
                  <span className={isDot ? 'dot ch' : 'ch'} style={{ ['--ci' as string]: n }} key={i}>
                    {ch === ' ' ? ' ' : ch}
                    {isDot ? dot : null}
                  </span>
                )
              })}
            </span>
          )
        })}
      </span>
      {children}
    </Tag>
  )
}

/* ---------------- Badge ---------------- */
export interface BadgeProps {
  /** Text around the ring. End it with a separator (" ✶ ") so the loop reads on. */
  text: string
  /** Extra classes: "alt" prints it in pop; screens add their own placement class. */
  className?: string
  /** textLength along the ring (SVG units). Default 272. */
  len?: number
  /** Pin to a giant's final period: a selector like "#ft" (re-pinned whenever giants are fitted). */
  pin?: string
  pinDx?: number
  pinDy?: number
  style?: CSSProperties
  ref?: Ref<HTMLDivElement>
}

/** Rotating sticker badge (decorative: aria-hidden). Calm holds it still and prints it in the block's ink. */
export function Badge({ text, className = '', len = 272, pin, pinDx, pinDy, style, ref }: BadgeProps) {
  const rid = useId()
  const id = `bd${rid.replace(/[^a-zA-Z0-9_-]/g, '')}`
  // Chrome lays the ring text out flat, off the badge, the first time (its path isn't ready yet), and only a later
  // font load would correct it. Once that first frame is done, link the path again.
  const ring = useRef<SVGTextPathElement>(null)
  useEffect(() => {
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        ring.current?.removeAttribute('href')
        ring.current?.setAttribute('href', `#${id}`)
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [id])
  return (
    <div ref={ref} className={`badge${className ? ` ${className}` : ''}`} aria-hidden="true" data-pin={pin} data-pin-dx={pinDx} data-pin-dy={pinDy} style={style}>
      <svg viewBox="0 0 120 120">
        <defs>
          <path id={id} d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0" />
        </defs>
        <circle cx="60" cy="60" r="58" className="badge-bg" />
        <text className="badge-txt">
          <textPath ref={ring} href={`#${id}`} textLength={len}>
            {text}
          </textPath>
        </text>
        <path className="badge-star" d="M60 44 l4.2 11.4 12 .6-9.4 7.6 3.2 11.6L60 68.6 50 75.2l3.2-11.6-9.4-7.6 12-.6z" />
      </svg>
    </div>
  )
}

/* ---------------- Sticker ---------------- */
export interface StickerProps {
  children: ReactNode
  /** span (default) or a real button / link-like control. */
  as?: 'span' | 'button'
  className?: string
  /** Resting tilt in degrees (sets --sr; the CSS default is -3). */
  tilt?: number
  onClick?: () => void
  'aria-label'?: string
  'aria-hidden'?: boolean | 'true' | 'false'
  'aria-pressed'?: boolean
  type?: 'button'
  style?: CSSProperties
}

/** A pop label sticker (".sticker.stk"), slightly rotated. */
export function Sticker({ children, as = 'span', className = '', tilt, style, ...rest }: StickerProps) {
  const cls = `sticker stk${className ? ` ${className}` : ''}`
  const st = tilt === undefined ? style : { ...style, ['--sr' as string]: `${tilt}deg` }
  if (as === 'button')
    return (
      <button type="button" className={cls} style={st} {...rest}>
        {children}
      </button>
    )
  return (
    <span className={cls} style={st} {...rest}>
      {children}
    </span>
  )
}

/* ---------------- Img ---------------- */
export type ImgProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'crossOrigin'> & {
  ref?: Ref<HTMLImageElement>
  /** Load exactly `src` (a morph that must start on the pixels already on screen) instead of the size that fits. */
  exact?: boolean
}
/**
 * An <img> that fades in once loaded (class "fade" → "ok") and always loads as CORS (crossOrigin="anonymous"),
 * which the proxy allows and canvas reads need. Keeps "ok" across re-renders, unlike a bare <img className="fade">.
 * It measures its box before the first paint and asks TMDB for the size that is sharp there (fitImageUrl), so the
 * size in `src` is only the fallback: if the fitted one won't load (offline, say), `src` itself is tried.
 * An image the browser already holds (you were on this page a moment ago) is shown at once, with no fade
 * (AUDIT-PLAN E13): only art that is really still loading shows its plate first.
 */
export function Img({ className = '', onLoad, onError, src, exact = false, ref, ...rest }: ImgProps) {
  const [fit, setFit] = useState<{ src: string; url: string } | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [instant, setInstant] = useState(false)
  const own = useRef<HTMLImageElement | null>(null)
  const setRef = useCallback(
    (el: HTMLImageElement | null) => {
      own.current = el
      if (typeof ref === 'function') ref(el)
      else if (ref) (ref as { current: HTMLImageElement | null }).current = el
    },
    [ref],
  )
  // no src until it's measured (same frame, before paint), so only one size is ever fetched
  const url = exact ? src : fit && fit.src === src ? fit.url : undefined
  useLayoutEffect(() => {
    const el = own.current
    if (exact || !src || !el) return
    setFit({ src, url: fitImageUrl(src, el.offsetWidth, el.offsetHeight, window.devicePixelRatio) })
  }, [src, exact])
  useLayoutEffect(() => {
    const el = own.current
    const cached = !!el && !!url && el.complete && el.naturalWidth > 0
    setInstant(cached)
    if (cached) setOk(url)
  }, [url])
  const loaded = !!url && ok === url
  return (
    <img
      ref={setRef}
      src={url}
      crossOrigin="anonymous"
      decoding="async"
      className={`${className}${loaded ? ' ok' : ''}${loaded && instant ? ' no-fade' : ''}`}
      onLoad={(e) => {
        setOk(url ?? null)
        onLoad?.(e)
      }}
      onError={(e) => {
        if (src && url !== src) setFit({ src, url: src })
        else onError?.(e)
      }}
      {...rest}
    />
  )
}

/* ---------------- HeroArt ---------------- */
export type HeroShape = 'arch' | 'circle' | 'rect' | 'fan'
export interface HeroArtProps {
  /** Image URL(s): use lib/tmdb posterUrl / backdropUrl (proxied). arch/circle/rect print the first usable one; fan prints up to three. */
  src: string | null | undefined | (string | null | undefined)[]
  shape?: HeroShape
  /** Which edge it bleeds off: right | left | top | bottom. */
  bleed?: 'right' | 'left' | 'top' | 'bottom' | 'none' | ''
  /** Degrees. */
  tilt?: number
  /** Badge text stuck on the corner (arch/circle/rect only). */
  sticker?: string
  alt?: string
  /** Width on phone / desktop (CSS lengths, set as --w / --wD for the host's CSS). */
  w?: string
  wD?: string
  className?: string
  /**
   * Add "shape-{shape}" as lib.js heroArt did for the library screens (film, diary, shelf, stats) so library.css's
   * aspect ratios apply. Settings and Today used core.heroArt without it. The fan always has it.
   */
  shapeClass?: boolean
}

/**
 * Up to three posters fanned out. Only posters that actually load are drawn (a failed one drops out instead of
 * leaving an empty card), and a fan of one or two is centred on the same spot (library.css uses --n).
 */
function Fan({ list, bleed, tilt, w, wD, className }: { list: string[]; bleed: HeroArtProps['bleed']; tilt: number; w?: string; wD?: string; className: string }) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set())
  const imgs = list.filter((s) => !failed.has(s))
  if (!imgs.length) return null
  return (
    <div
      className={`hero-art shape-fan bleed-${bleed || 'none'}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
      style={{ ['--w' as string]: w ?? '58%', ['--wD' as string]: wD ?? '46%', ['--tilt' as string]: `${tilt}deg`, ['--n' as string]: imgs.length }}
    >
      {imgs.map((s, i) => (
        <span className="ha-i" style={{ ['--k' as string]: i }} key={s}>
          <Img src={s} alt="" loading="eager" onError={() => setFailed((f) => new Set(f).add(s))} />
        </span>
      ))}
    </div>
  )
}

/** Hero art that overlaps the giant type and bleeds off an edge of its block. Decorative (aria-hidden). */
export function HeroArt({ src, shape = 'rect', bleed = '', tilt = 0, sticker, alt = '', w, wD, className = '', shapeClass = false }: HeroArtProps) {
  const list = (Array.isArray(src) ? src : [src]).filter((s): s is string => !!s)
  if (!list.length) return null
  if (shape === 'fan') return <Fan list={list.slice(0, 3)} bleed={bleed} tilt={tilt} w={w} wD={wD} className={className} />
  const vars: Record<string, string> = { '--tilt': `${Number(tilt) || 0}deg` }
  if (w) vars['--w'] = w
  if (wD) vars['--wD'] = wD
  const cls = ['hero-art', `ha-${shape}`, bleed && bleed !== 'none' ? `bleed-${bleed}` : '', shapeClass ? `shape-${shape}` : '', className].filter(Boolean).join(' ')
  return (
    <figure className={cls} style={vars} aria-hidden="true">
      <span className="ha-shadow" />
      <Img className="fade" src={list[0]} alt={alt} />
      {sticker ? <Badge text={sticker} className="ha-sticker" /> : null}
    </figure>
  )
}
