/**
 * The year card (mockup stats.js cardFace / reprint): a 9:16 printed card in its own pair with a fan of the year's
 * best posters (in their own colours), the log count, a line and the footer numbers, plus the rotating
 * "my year in film" badge. "reprint ↻" wipes the next pair in from the button; "share it" draws the same card as a
 * 1080×1920 PNG (programme.ts) and shares it as a file, or downloads it.
 */
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Media } from '../../db/db'
import { posterUrl } from '../../lib/tmdb'
import { getSettings, useSettings } from '../../settings/settings'
import { PALETTES, paletteStyle } from '../../look/palettes'
import { Badge, Img } from '../../look/type'
import { Icon } from '../../look/Icon'
import { animOK, boing, haptic } from '../../look/motion'
import { toast } from '../../look/toastStore'
import { programmeFileName, renderShareCard, shareCard } from './programme'

export interface CardData {
  /** "2026" or "all time". */
  label: string
  logs: number
  hours: number
  liked: number
  line: string
  fan: Media[]
  films: { title: string; rating: number | null; liked: boolean; year?: number }[]
}

function Face({ d }: { d: CardData }) {
  return (
    <>
      <span className="yc-mark">Love, Cinema</span>
      <span className="disp yc-y">{d.label}.</span>
      <div className="yc-art" aria-hidden="true">
        <span className="yc-fan">
          {d.fan.slice(0, 4).map((m, i) => (
            <span className="shape yc-p" style={{ ['--k' as string]: i }} key={m.key}>
              <Img
                src={posterUrl(m.posterPath, 'w342') ?? undefined}
                alt=""
                // a poster that won't load drops out of the fan instead of leaving an empty card
                onError={(e) => e.currentTarget.parentElement?.setAttribute('hidden', '')}
              />
            </span>
          ))}
        </span>
      </div>
      <p className="disp yc-n">
        {d.logs.toLocaleString('en-GB')} <i className="yc-logs">{d.logs === 1 ? 'log.' : 'logs.'}</i>
      </p>
      <p className="disp yc-line">{d.line}</p>
      <p className="yc-l meta">
        {d.hours.toLocaleString('en-GB')} hours · {d.liked} loved · 0 regrets
      </p>
    </>
  )
}

export function YearCardBlock({ d, shareName, children }: { d: CardData; shareName: string | number; children?: ReactNode }) {
  const [settings] = useSettings()
  // the app's pair until you reprint the card; picking a new pair for the app takes the card along again
  const [own, setOwn] = useState<{ app: number; pal: number } | null>(null)
  const pal = own && own.app === settings.palette ? own.pal : settings.palette
  const setPal = useCallback((n: number) => setOwn({ app: getSettings().palette, pal: n }), [])
  const [next, setNext] = useState<number | null>(null)
  const cardRef = useRef<HTMLElement>(null)
  const cloneRef = useRef<HTMLDivElement>(null)
  const reRef = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)

  const reprint = () => {
    if (next != null) return
    const n = (pal + 1) % PALETTES.length
    haptic(8)
    boing(reRef.current)
    if (!animOK()) setPal(n)
    else setNext(n)
  }
  useLayoutEffect(() => {
    if (next == null) return
    const card = cardRef.current
    const clone = cloneRef.current
    const btn = reRef.current
    const land = () => {
      setPal(next)
      setNext(null)
    }
    if (!card || !clone || !btn || !clone.animate) {
      land()
      return
    }
    const cb = card.getBoundingClientRect()
    const bb = btn.getBoundingClientRect()
    const bx = Math.round(bb.left + bb.width / 2 - cb.left)
    const by = Math.round(bb.top + bb.height / 2 - cb.top)
    const a = clone.animate([{ clipPath: `circle(0px at ${bx}px ${by}px)` }, { clipPath: `circle(150% at ${bx}px ${by}px)` }], { duration: 520, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' })
    let done = false
    const fin = () => {
      if (done) return
      done = true
      land()
    }
    a.finished.then(fin, fin)
    const t = setTimeout(fin, 900)
    return () => clearTimeout(t)
  }, [next, setPal])

  const share = async () => {
    if (busy) return
    setBusy(true)
    try {
      const blob = await renderShareCard({
        label: d.label,
        palette: pal,
        logs: d.logs,
        hours: d.hours,
        liked: d.liked,
        line: d.line,
        fan: d.fan.map((m) => m.posterPath),
        films: d.films,
        rating: settings.rating,
      })
      const r = await shareCard(blob, programmeFileName(shareName), `${d.label} in film: ${d.logs} logs, ${d.hours} hours. (Love, Cinema)`)
      if (r === 'saved') toast('card saved to your downloads.')
    } catch {
      toast('the card would not print. try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  const p = PALETTES[pal]
  const after = PALETTES[(pal + 1) % PALETTES.length]
  return (
    <>
      <div className="yc-wrap">
        <figure className="yearcard dark" id="yearcard" data-pal={pal} style={paletteStyle(pal)} aria-label={`Year card: ${d.logs} logs in ${d.label}`} ref={cardRef}>
          <div className="yc-inner grainy">
            <Face d={d} />
          </div>
          {next != null ? (
            <div className="yc-inner grainy yc-clone dark" style={paletteStyle(next)} ref={cloneRef} aria-hidden="true">
              <Face d={d} />
            </div>
          ) : null}
          <Badge text="my year in film ✶ my year in film ✶ " className="alt yc-badge" />
        </figure>
      </div>
      <div className="yc-act">
        <button className="btn primary" type="button" onClick={() => void share()} aria-busy={busy}>
          {busy ? 'printing…' : 'share it'} <Icon name="arrow" />
        </button>
        <button className="sticker stk yc-re" type="button" ref={reRef} onClick={reprint} aria-label={`reprint the card. now ${p.name}, next ${after.name}`}>
          reprint ↻
        </button>
        {children}
      </div>
    </>
  )
}
