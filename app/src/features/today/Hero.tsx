/**
 * Today's hero (mockup today.js render + pickHTML + stubHTML): the date line, the giant "today.", the week in one
 * line, last night's ticket stub, and tonight's pick printed in an arch under the giant (badge, shuffle, meta, calm
 * line, "watched it? log it").
 */
import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router'
import { Topbar } from '../../components/Topbar'
import type { Entry } from '../../db/db'
import { backdropUrl, posterUrl } from '../../lib/tmdb'
import { detailPathForKey } from '../../lib/routes'
import { nightWord, setTonight } from '../../look/filmDay'
import { Icon } from '../../look/Icon'
import { animOK, announce, haptic, SPRING } from '../../look/motion'
import { useOverlay } from '../../look/overlay'
import { Marks } from '../../look/PosterCard'
import { Stars } from '../../look/Stars'
import { Badge, Giant, Img } from '../../look/type'
import { dateLine, heroQuip, metaFor, monthLine, nextCandidate, tonightQuip } from './logic'
import type { TodayData } from './useToday'

const rise = (i: number) => ({ ['--i' as string]: i })

/* the arch springs back in after a shuffle (survives the re-render that brings the new pick) */
let justShuffled = false

export function Hero({ d }: { d: TodayData }) {
  const heroRef = useRef<HTMLElement>(null)
  const giantRef = useRef<HTMLElement>(null)
  const now = new Date()

  /* --gfs: the giant's rendered font size, so the arch tucks under it at any width (calm caps it in CSS) */
  useLayoutEffect(() => {
    const hero = heroRef.current
    const g = giantRef.current
    if (!hero || !g) return
    const sync = () => {
      if (g.style.fontSize) hero.style.setProperty('--gfs', getComputedStyle(g).fontSize)
    }
    sync()
    document.addEventListener('giantsfitted', sync)
    const ro = 'ResizeObserver' in window ? new ResizeObserver(sync) : null
    ro?.observe(g)
    return () => {
      document.removeEventListener('giantsfitted', sync)
      ro?.disconnect()
    }
  }, [])

  return (
    <section className="blk light today-hero" ref={heroRef}>
      <Topbar />
      <div className="th-grid">
        <div className="th-type">
          <p className="kick rise th-date" style={rise(0)}>
            {dateLine(now)}
          </p>
          <Giant text="today." fit={0.98} max={300} maxD={380} className="knock" ref={giantRef} />
          <div className="th-rest">
            <p className="disp th-big rise" style={rise(1)} id="th-quip">
              {d.ready ? heroQuip(d.counts, d.firstRun) : ' '}
            </p>
            <p className="cap rise" style={rise(2)}>
              {!d.ready ? ' ' : d.firstRun ? "swipe through the deck below, or log something you've already seen." : monthLine(d.entries, now)}
            </p>
            {d.stub ? <LastNight entry={d.stub.entry} label={d.stub.label} d={d} /> : null}
          </div>
        </div>
        <Pick d={d} />
      </div>
    </section>
  )
}

/* ---------------- last night's ticket stub ---------------- */
function LastNight({ entry, label, d }: { entry: Entry; label: 'today' | 'last night' | 'just logged'; d: TodayData }) {
  const o = useOverlay()
  const t = d.info(entry.mediaKey)
  const word = label === 'today' ? nightWord() : label
  const p = posterUrl(t?.posterPath, 'w185')
  return (
    <div className="th-stub">
      <span className="shape ts-img">{p ? <Img className="duo fade" src={p} alt="" /> : null}</span>
      <Link className="ts-main" to={detailPathForKey(entry.mediaKey)}>
        <span className="kick">{word}.</span>
        <span className="disp ts-t">{t?.title ?? '…'}.</span>
        <span className="ts-s">
          <Stars rating={(entry.rating ?? 0) / 2} />
          <Marks liked={entry.liked} rewatch={entry.rewatch} />
        </span>
      </Link>
      <button className="ibtn ts-edit" type="button" aria-label="Edit this log" onClick={() => o.openLog({ entryId: entry.id })}>
        <Icon name="pencil" />
      </button>
    </div>
  )
}

/* ---------------- tonight's pick ---------------- */
function Pick({ d }: { d: TodayData }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const tn = d.tonight
  const key = tn?.key ?? null

  // after a shuffle the new print springs in
  useLayoutEffect(() => {
    const w = wrapRef.current
    if (!justShuffled || !w) return
    justShuffled = false
    w.getAnimations().forEach((a) => a.cancel())
    if (animOK()) w.animate([{ transform: 'rotate(3deg) scale(.94)', opacity: 0.3 }, { transform: 'rotate(3deg)', opacity: 1 }], { duration: 520, easing: SPRING })
  }, [key])

  if (!d.ready || d.pickLoading) {
    return (
      <div className="th-pick" aria-hidden="true">
        <div className="th-archwrap">
          <div className="th-arch shape arch" />
        </div>
      </div>
    )
  }

  if (!tn) {
    return (
      <div className="th-pick th-none">
        <div className="th-archwrap">
          <div className="th-arch arch th-empty">
            <p className="disp h3">nothing on the list.</p>
            <p className="cap">add a few and i&rsquo;ll pick one each night.</p>
            <button className="btn sm th-find" type="button" data-open-search="">
              find something <span className="arr" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  const t = d.info(tn.key)
  const title = t?.title ?? '…'
  const art = backdropUrl(t?.backdropPath, 'w780') ?? posterUrl(t?.posterPath, 'w780')
  const next = nextCandidate(d.candidates, tn.key)

  const shuffle = () => {
    if (!next) return
    haptic(8)
    const w = wrapRef.current
    const swap = () => {
      justShuffled = animOK()
      void setTonight(next, { add: false }).then(() => announce(`tonight's pick: ${d.info(next)?.title ?? ''}`))
    }
    if (w && animOK()) {
      w.animate([{ transform: 'rotate(3deg)', opacity: 1 }, { transform: 'rotate(-1deg) scale(.94)', opacity: 0.3 }], { duration: 180, easing: 'ease-in', fill: 'forwards' })
      setTimeout(swap, 180)
      // whatever happens to the write, the arch never stays faded
      setTimeout(() => w.getAnimations().forEach((a) => a.cancel()), 1400)
    } else swap()
  }

  return (
    <div className="th-pick" data-key={tn.key}>
      <div className="th-archwrap" ref={wrapRef}>
        <Link className="th-arch shape arch" to={detailPathForKey(tn.key)}>
          {art ? <Img key={art} className="duo fade" src={art} alt={`Screen-printed poster for ${title}`} /> : <span className="sr-only">{title}</span>}
        </Link>
        <Badge text="tonight's pick ✶ tonight's pick ✶ " className="alt th-badge" />
      </div>
      {next ? (
        <button className="ibtn th-shuffle" type="button" id="tn-shuffle" aria-label="Pick something else" onClick={shuffle}>
          <Icon name="shuffle" />
        </button>
      ) : null}
      <div className="th-cap" id="th-cap">
        <p className="kick">tonight&rsquo;s pick</p>
        <h2 className="disp h3 th-title" id="tn-t">
          {title}.
        </h2>
        {t ? <p className="meta">{metaFor(t)}</p> : null}
        <p className="cap th-quip">{tonightQuip(tn.addedAt, tn.source)}</p>
        {tn.done ? (
          <p className="cap th-done">done and dusted. ✶</p>
        ) : (
          <button className="btn primary sm" type="button" data-open-log={tn.key}>
            watched it? log it <Icon name="check" />
          </button>
        )}
      </div>
    </div>
  )
}
