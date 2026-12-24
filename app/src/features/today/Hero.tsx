/**
 * Today's hero (mockup today.js render + pickHTML + stubHTML): the date line, the giant "today.", the week in one
 * line, last night's ticket stub, and tonight's pick printed in an arch under the giant (badge, shuffle, meta, calm
 * line, "watched it? log it"), its length chips (any · under 2h · under 100m · an episode), and "on this day": one
 * quiet ticket for something watched on this date in an earlier year.
 */
import { useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router'
import { Topbar } from '../../components/Topbar'
import type { Entry } from '../../db/db'
import { backdropUrl, posterUrl } from '../../lib/tmdb'
import { detailPathForKey, paths } from '../../lib/routes'
import { mainTitle } from '../../lib/text'
import { nightWord, setTonight } from '../../look/filmDay'
import { Icon } from '../../look/Icon'
import { animOK, announce, haptic, SPRING } from '../../look/motion'
import { useOverlay } from '../../look/overlay'
import { Marks } from '../../look/PosterCard'
import { Stars } from '../../look/Stars'
import { starWords } from '../../look/starText'
import { toast } from '../../look/toastStore'
import { Badge, Giant, Img } from '../../look/type'
import { radioKeys, rove } from '../log/radio'
import { dateLine, epCode, heroQuip, metaFor, monthLine, nextCandidate, PICK_LENGTHS, pickCaption, reviewSnippet, tonightQuip, yearsAgo, type PickLength } from './logic'
import type { TodayData } from './useToday'

const rise = (i: number) => ({ ['--i' as string]: i })

/* the arch springs back in after a shuffle (survives the re-render that brings the new pick) */
let justShuffled = false
/* a length chip was just chosen: say which pick it landed on */
let lengthChosen = false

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
        {/* under last night's stub on a phone; under the pick on desktop (the pick stays on the first screen) */}
        {d.memory ? <OnThisDay m={d.memory} d={d} /> : null}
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
      <span className="shape ts-img">{p ? <Img className="fade" src={p} alt="" /> : null}</span>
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

/* ---------------- on this day ---------------- */
function OnThisDay({ m, d }: { m: NonNullable<TodayData['memory']>; d: TodayData }) {
  const e = m.entry
  const t = d.info(e.mediaKey)
  const title = t?.title ?? '…'
  const stars = (e.rating ?? 0) / 2
  // a review marked as spoilers stays where it is
  const quote = !e.spoilers && e.review.trim() ? reviewSnippet(e.review) : ''
  const when = yearsAgo(m.years, nightWord())
  const ep = e.season != null && e.episode != null ? epCode(e.season, e.episode) : ''
  const said = [when, title, ep, stars ? starWords(stars) : '', e.liked ? 'loved' : '', quote ? `you wrote: ${quote}` : ''].filter(Boolean).join(', ')
  return (
    <Link className="th-otd" to={`${paths.diary}?uid=${encodeURIComponent(e.id)}`} aria-label={said}>
      <span className="kick">{when}</span>
      <span className="otd-l">
        <span className="disp otd-t">{title}.</span>
        {ep ? <span className="meta">{ep}</span> : null}
        {stars ? <Stars rating={stars} /> : null}
        <Marks liked={e.liked} />
      </span>
      {quote ? <span className="otd-q">&ldquo;{quote}&rdquo;</span> : null}
    </Link>
  )
}

/* ---------------- the length chips ---------------- */
function LengthChips({ d }: { d: TodayData }) {
  const opts = PICK_LENGTHS.filter((p) => p.id !== 'ep' || d.upNext.length)
  const choose = (len: PickLength, el: HTMLElement) => {
    if (len === d.len) return
    haptic(5)
    lengthChosen = true
    justShuffled = animOK()
    el.focus({ preventScroll: true })
    d.chooseLength(len)
  }
  return (
    <div className="chips th-len" role="radiogroup" aria-label="How long have you got?" onKeyDown={radioKeys}>
      {opts.map((p, i) => (
        <button className="chip" type="button" role="radio" key={p.id} aria-checked={d.len === p.id} aria-label={p.spoken} tabIndex={rove(d.len === p.id, i, true)} onClick={(e) => choose(p.id, e.currentTarget)}>
          {p.label}
        </button>
      ))}
    </div>
  )
}

/* ---------------- tonight's pick ---------------- */
function Pick({ d }: { d: TodayData }) {
  const o = useOverlay()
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
  // a length chip landed on a new pick: say which (the chip itself only says it's checked)
  useLayoutEffect(() => {
    if (!lengthChosen || !key || d.pickLoading) return
    lengthChosen = false
    announce(`tonight's pick: ${d.info(key)?.title ?? ''}`)
  }, [key, d.pickLoading]) // eslint-disable-line react-hooks/exhaustive-deps -- on a new pick only

  // every state keeps the chips in the same place (th-pick > third child > key "len"), so a chip keeps focus while
  // the pick it asked for loads
  if (!d.ready || d.pickLoading) {
    return (
      <div className="th-pick" aria-busy="true">
        <div className="th-archwrap" aria-hidden="true">
          <div className="th-arch shape arch" />
        </div>
        {null}
        {d.ready && d.len !== 'any' ? (
          <div className="th-cap">
            <LengthChips key="len" d={d} />
          </div>
        ) : null}
      </div>
    )
  }

  if (!tn && d.len !== 'any') {
    return (
      <div className="th-pick th-none">
        <div className="th-archwrap">
          <div className="th-arch arch th-empty">
            <p className="disp h3">nothing that short on the list.</p>
            <p className="cap">try another length, or find something short.</p>
            <button className="btn sm th-find" type="button" data-open-search="">
              find something <span className="arr" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
        {null}
        <div className="th-cap">
          <LengthChips key="len" d={d} />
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
  const art = backdropUrl(t?.backdropPath, 'w1280') ?? posterUrl(t?.posterPath, 'w780')
  const next = nextCandidate(d.candidates, tn.key)

  const shuffle = () => {
    if (!next) return
    haptic(8)
    const w = wrapRef.current
    const swap = () => {
      justShuffled = animOK()
      // only a new suggestion: the pick stays unpinned, so the deck below stays open (the reader pins with "tonight")
      void setTonight(next, { add: false, pinned: false }).then(
        (restore) => {
          const t = (d.info(next)?.title ?? 'that').toLowerCase()
          toast(`tonight's pick: ${t}.`, {
            undo: () => {
              justShuffled = animOK()
              void restore().catch(() => undefined)
            },
          })
        },
        () => undefined,
      )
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
          {art ? <Img key={art} className="fade" src={art} alt={`Poster for ${title}`} /> : <span className="sr-only">{title}</span>}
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
        {/* once it's logged, where the pick came from no longer applies (logging takes it off the watchlist) */}
        <p className={`cap th-quip${tn.note && !tn.done ? ' th-note' : ''}`}>
          {pickCaption({
            done: tn.done,
            word: nightWord(),
            note: tn.note,
            episode: tn.episode,
            again: tn.again,
            len: d.len,
            runtime: tn.runtime,
            quip: tonightQuip(tn.addedAt, tn.source, undefined, tn.because ? mainTitle(d.info(tn.because)?.title ?? '') || null : null),
          })}
        </p>
        {tn.done ? (
          <p className="cap th-done">done and dusted. ✶</p>
        ) : tn.episode ? (
          <button
            className="btn primary sm"
            type="button"
            aria-label={`Log season ${tn.episode.season} episode ${tn.episode.episode} of ${title}`}
            onClick={() => o.openLog({ mediaKey: tn.key, season: tn.episode!.season, episode: tn.episode!.episode })}
          >
            log {epCode(tn.episode.season, tn.episode.episode)} <Icon name="plus" />
          </button>
        ) : (
          <button className="btn primary sm" type="button" data-open-log={tn.key}>
            log <Icon name="plus" />
          </button>
        )}
        <LengthChips key="len" d={d} />
      </div>
    </div>
  )
}
