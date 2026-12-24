/**
 * Film / show page blocks (v2, mockup e-app/js/film.js): the hero printed in the film's pair, "you." (your
 * verdict), about (synopsis + where to watch), cast, more like this. Markup and class names follow the mockup.
 */
import { Fragment, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from 'react'
import { Link } from 'react-router'
import type { Entry, Media } from '../../db/db'
import { updateEntry } from '../../db/entries'
import { removeFromWatchlist, restoreWatchlistItem, toggleWatchlist } from '../../db/watchlist'
import { Topbar } from '../../components/Topbar'
import { dayOf, monthOf, MONTHS, yearOf } from '../../lib/dates'
import { paths } from '../../lib/routes'
import { pad4 } from '../../lib/text'
import { posterUrl, imageUrl, useRecommendations, useWatchProviders, type WatchProviders } from '../../lib/tmdb'
import { Icon } from '../../look/Icon'
import { clearTonight, setTonight, useTonight } from '../../look/filmDay'
import { animOK, announce, boing, haptic } from '../../look/motion'
import { useOverlay } from '../../look/overlay'
import { PALETTES, type PaletteIndex } from '../../look/palettes'
import { PosterCard } from '../../look/PosterCard'
import { Stars } from '../../look/Stars'
import { shareTitle, titleLine } from '../../look/share'
import { starText } from '../../look/starText'
import { toast } from '../../look/toastStore'
import { Badge, Giant, Img } from '../../look/type'
import { isDated } from '../stats/compute'
import { presetLog } from '../log/keep'
import { UNDATED_WORD } from '../log/draft'
import { editWatchNote } from '../shelf/note'
import { shareVerdict } from '../share/verdict'
import { personState } from '../person/api'
import { useClamp, useWatchNote, type CastCard, type PersonRef } from './hooks'
import { linkPeople, metaParts, providerSections, splitSynopsis, unitLabel, verdictEntry, wrapTitle } from './logic'

const rise = (i: number) => ({ ['--i' as string]: i })

/* ---------------- carousel buttons (mockup ui.js carButtons) ---------------- */
function CarButtons({ label, track }: { label: string; track: RefObject<HTMLDivElement | null> }) {
  const go = (dir: number) => {
    const tr = track.current
    if (tr) tr.scrollBy({ left: dir * tr.clientWidth * 0.8, behavior: animOK() ? 'smooth' : 'auto' })
  }
  return (
    <div className="car-btns">
      <button className="ibtn" type="button" aria-label={`Scroll ${label} back`} onClick={() => go(-1)}>
        <Icon name="back" />
      </button>
      <button className="ibtn" type="button" aria-label={`Scroll ${label} forward`} onClick={() => go(1)}>
        <Icon name="forward" />
      </button>
    </div>
  )
}

/* ---------------- hero ---------------- */
export interface HeroProps {
  media: Media
  mediaKey: string
  last: Entry | undefined
  /** The entry your verdict comes from: the latest, or for a show the latest with stars (verdictEntry). */
  rated: Entry | undefined
  onList: boolean
  trailer: string | null
  /** The pair shown now (the film's, else yours), for the ↻ sticker. */
  shownPair: PaletteIndex
  /** Left out when film pages use the app's pair: then there's no sticker. */
  onCycle?: (el: HTMLButtonElement) => void
  morph: { src: string | null } | null
  artRef: RefObject<HTMLDivElement | null>
  /** The directors (film) / creators (show) from TMDB, so their names in the meta line link to their pages. */
  makers?: readonly PersonRef[]
}

/** "1999 · 2h 16m · lana wachowski & lilly wachowski", each name a link to their page when TMDB knows who they are. */
function MetaLine({ media, makers }: { media: Media; makers?: readonly PersonRef[] }) {
  const { lead, by, people } = metaParts(media)
  return (
    <p className="meta fh-meta rise" style={rise(1)}>
      {lead}
      {people.length ? (
        <>
          {lead ? ' · ' : ''}
          {by}
          {linkPeople(people, makers).map(({ name, person }, i) => (
            <Fragment key={name}>
              {i ? ' & ' : ''}
              {person ? (
                <Link className="fh-who" to={paths.person(person.id)} state={personState(person.name, person.profilePath)}>
                  {name}
                </Link>
              ) : (
                name
              )}
            </Fragment>
          ))}
        </>
      ) : null}
    </p>
  )
}

/** The note on a want-list title ("rahul said: watch it with the lights off"), under the watchlist button. */
function WatchNote({ mediaKey }: { mediaKey: string }) {
  const note = useWatchNote(mediaKey)
  if (!note) return null
  return (
    <p className="fh-note rise" style={rise(3)}>
      <span className="sr-only">Your watchlist note: </span>
      <span className="fh-note-t">“{note}”</span>{' '}
      <button className="more fh-note-e" type="button" aria-label="Edit the note" onClick={() => editWatchNote(mediaKey)}>
        edit
      </button>
    </p>
  )
}

export function Hero({ media, mediaKey, last, rated, onList, trailer, shownPair, onCycle, morph, artRef, makers }: HeroProps) {
  const o = useOverlay()
  const tonight = useTonight()
  const isTonight = tonight?.key === mediaKey
  // up to ~420px wide on desktop: sharp screens there need the 1280 print
  const big = posterUrl(media.posterPath ?? media.backdropPath, window.innerWidth >= 1000 && window.devicePixelRatio > 1 ? 'w1280' : 'w780')
  // arrived by a poster morph: start with the poster's own pixels, swap to the big print once it has decoded
  const [src, setSrc] = useState<string | null>(morph?.src ?? null)
  useEffect(() => {
    if (!big || !src || src === big) return
    let live = true
    const i = new Image()
    i.crossOrigin = 'anonymous'
    i.src = big
    i.decode().then(
      () => live && setSrc(big),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [big, src])
  const shown = src ?? big
  const tv = media.type === 'tv'
  const genres = (media.genres ?? []).slice(0, 2).map((g) => g.toLowerCase())
  const rating = rated?.rating ? rated.rating / 2 : 0
  const next = ((shownPair + 1) % PALETTES.length) as PaletteIndex

  const love = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget
    boing(btn)
    if (!last) {
      // the heart on something you haven't logged means "seen it, loved it": open the log with love already on
      haptic([8, 30, 8])
      presetLog(mediaKey, { liked: true })
      o.openLog({ mediaKey })
      return
    }
    const on = !last.liked
    haptic(on ? [8, 30, 8] : 6)
    await updateEntry(last.id, { liked: on })
    announce(on ? `loved ${media.title}` : `unloved ${media.title}`)
  }
  const watch = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget
    boing(btn)
    haptic(8)
    const on = await toggleWatchlist(mediaKey)
    toast(on ? 'on your watchlist.' : 'off your watchlist.', {
      undo: () => void (on ? removeFromWatchlist(mediaKey) : restoreWatchlistItem(mediaKey)),
      // why it's on the list, while you still remember; the note sheet hands focus back to the bookmark
      action: on
        ? {
            label: 'add a note',
            onClick: () => {
              if (btn.isConnected) btn.focus({ preventScroll: true })
              editWatchNote(mediaKey)
            },
          }
        : undefined,
    })
  }

  // a want-list title can be tonight's film from here too (the poster's quick menu is a long-press on phones)
  const pinTonight = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    boing(e.currentTarget)
    haptic(8)
    const title = media.title.toLowerCase()
    if (isTonight) {
      const was = tonight
      await clearTonight()
      toast('no film pinned for tonight.', { undo: () => void (was ? setTonight(was.key, { add: false, pinned: was.pinned }) : undefined) })
    } else {
      const undo = await setTonight(mediaKey, { add: false })
      toast(`${title} tonight.`, { undo: () => void undo() })
    }
  }

  const share = (e: ReactMouseEvent<HTMLButtonElement>) => {
    boing(e.currentTarget)
    haptic(6)
    void shareTitle(mediaKey, titleLine(media))
  }

  return (
    <section className="blk dark film-hero" aria-labelledby="ft">
      <Topbar back palette={false} />
      {shown ? (
        <div className="fh-art" ref={artRef}>
          <span className="fh-shadow" aria-hidden="true" />
          <span className="shape fh-shape">
            {/* while the poster loads (or if it never does): a printed plate with the title's initial, not a blank card */}
            <span className="fh-ph" aria-hidden="true">
              {(media.title.match(/[\p{L}\p{N}]/u)?.[0] ?? '·').toLowerCase()}
            </span>
            <Img
              className={`film-hero-img ${morph?.src ? 'ok no-fade' : 'fade'}`}
              src={shown}
              exact
              alt={`Poster for ${media.title}`}
              style={morph ? { viewTransitionName: 'poster' } : undefined}
            />
          </span>
        </div>
      ) : null}
      <span className="fh-badge-slot">
        {rated && rating ? (
          <Badge text={`your no. ${pad4(rated.accession)} ✶ rated ${starText(rating)} ✶ `} className="alt fh-badge" />
        ) : (
          <span className="sticker stk fh-unseen" aria-hidden="true">
            {last ? 'unrated.' : 'unseen.'}
          </span>
        )}
      </span>
      <div className="fh-type">
        <Giant text={wrapTitle(media.title)} id="ft" fit={0.98} max={190} maxD={250} key={media.title} label={media.title} />
        <MetaLine media={media} makers={makers} />
        <p className="kick fh-kick rise" style={rise(2)}>
          {tv ? 'a series' : 'a film'}
          {genres.length ? ` · ${genres.join(' / ')}` : ''}
        </p>
        {last ? <p className="sr-only">{`Your number ${pad4((rated && rating ? rated : last).accession)}${rating ? `, rated ${rating} of 5` : ''}.`}</p> : null}
      </div>
      <div className="fh-act rise" style={rise(2)}>
        <button className="ibtn heart fh-love" type="button" aria-pressed={!!last?.liked} aria-label="Love" onClick={love}>
          <Icon name="heart" />
        </button>
        <button className="ibtn" type="button" aria-pressed={onList} aria-label="Watchlist" onClick={watch}>
          <Icon name="bookmark" />
        </button>
        {onList || isTonight ? (
          <button className="btn ghost sm fh-tonight" type="button" onClick={pinTonight}>
            {isTonight ? 'not tonight' : 'watch tonight'}
          </button>
        ) : null}
        {trailer ? (
          <a className="ibtn" href={`https://www.youtube.com/watch?v=${encodeURIComponent(trailer)}`} target="_blank" rel="noopener noreferrer" aria-label="Watch the trailer on YouTube (new tab)">
            <Icon name="play" />
          </a>
        ) : null}
        <button className="ibtn" type="button" aria-label="Share" onClick={share}>
          <Icon name="share" />
        </button>
      </div>
      {onList ? <WatchNote mediaKey={mediaKey} /> : null}
      {onCycle ? (
        <button
          className="sticker stk reprint"
          type="button"
          data-cycle=""
          aria-label={`reprint. now ${PALETTES[shownPair].name}, next ${PALETTES[next].name}`}
          onClick={(e) => onCycle(e.currentTarget)}
        >
          reprint ↻ <b>{PALETTES[shownPair].name}</b>
        </button>
      ) : null}
    </section>
  )
}

/* ---------------- you. ---------------- */
function watchedLine(e: Entry): string {
  if (!isDated(e)) return [`watched ${UNDATED_WORD}`, unitLabel(e), e.liked ? 'loved' : ''].filter(Boolean).join(' · ')
  const yr = yearOf(e.watchedOn) !== new Date().getFullYear() ? ` ${yearOf(e.watchedOn)}` : ''
  const unit = unitLabel(e)
  return `watched ${dayOf(e.watchedOn)} ${MONTHS[monthOf(e.watchedOn)].slice(0, 3).toLowerCase()}${yr}${unit ? ` · ${unit}` : ''}${e.liked ? ' · loved' : ''}`
}

function Review({ entry }: { entry: Entry }) {
  const [shown, setShown] = useState(!entry.spoilers)
  const c = useClamp<HTMLQuoteElement>(entry.review)
  const veiled = !shown
  return (
    <div className="you-r">
      <blockquote ref={c.ref} className={`you-rev${c.open ? ' open' : ''}${veiled ? ' is-spoiler' : ''}`} id="you-rev" aria-hidden={veiled || undefined}>
        “{entry.review}”
      </blockquote>
      {veiled ? (
        <button className="more" type="button" onClick={() => setShown(true)}>
          spoilers. show the review
        </button>
      ) : c.over || c.open ? (
        <button className="more" type="button" aria-expanded={c.open} aria-controls="you-rev" onClick={c.toggle}>
          {c.open ? 'less ↑' : 'more ↓'}
        </button>
      ) : null}
    </div>
  )
}

/** Your latest entry printed as a story-sized picture (features/share/verdict.ts says how it went in a toast). */
function ShareVerdict({ entryId }: { entryId: string }) {
  const [busy, setBusy] = useState(false)
  const go = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (busy) return
    boing(e.currentTarget)
    haptic(6)
    setBusy(true)
    try {
      await shareVerdict(entryId)
    } finally {
      setBusy(false)
    }
  }
  return (
    <button className="sticker stk you-share" type="button" aria-busy={busy || undefined} onClick={go}>
      share my verdict
    </button>
  )
}

export function You({ mediaKey, entries, type }: { mediaKey: string; entries: Entry[]; type: Media['type'] }) {
  const o = useOverlay()
  const last = entries[0]
  const rated = verdictEntry(type, entries)
  if (!last) {
    return (
      <section className="blk dark you unlogged" id="you" aria-labelledby="you-h">
        <div className="you-l">
          <Giant text="you." as="h2" fit={0.96} max={170} maxD={150} id="you-h" />
        </div>
        <div className="you-r you-none">
          <Giant text="not yet." as="p" fit={0.7} max={120} maxD={140} />
          <p className="cap">seen it? log it.</p>
          <button className="btn popb" type="button" data-open-log={mediaKey}>
            log{' '}
            <span className="plus" aria-hidden="true">
              <Icon name="plus" />
            </span>
          </button>
        </div>
      </section>
    )
  }
  const n = entries.length
  return (
    <section className="blk dark you logged" id="you" aria-labelledby="you-h">
      <div className="you-l">
        <Giant text="you." as="h2" fit={0.96} max={170} maxD={150} id="you-h" />
        <p className="kick you-d">{watchedLine(last)}</p>
        {rated?.rating ? (
          <>
            <p className="you-s">
              <Stars rating={rated.rating / 2} size="40" />
            </p>
            {rated !== last ? <p className="meta you-from">{`your stars for ${unitLabel(rated) || 'the whole show'}`}</p> : null}
          </>
        ) : (
          <p className="cap">no stars given.</p>
        )}
        <p className="you-row">
          <Link
            className="sticker stk"
            to={paths.entry(last.id)}
            onClick={(e) => {
              e.preventDefault()
              o.openLog({ entryId: last.id })
            }}
          >
            edit
          </Link>
          <ShareVerdict entryId={last.id} />
          {n > 1 ? (
            <Link className="sticker stk" to={`${paths.diary}?uid=${encodeURIComponent(last.id)}`} aria-label={`${n} logs in your diary`}>
              ×{n} logs
            </Link>
          ) : null}
          <button className="btn popb sm" type="button" data-open-log={mediaKey}>
            log again{' '}
            <span className="plus" aria-hidden="true">
              <Icon name="plus" />
            </span>
          </button>
        </p>
      </div>
      {last.review ? <Review entry={last} key={last.id} /> : null}
    </section>
  )
}

/* ---------------- about: synopsis + where to watch ---------------- */
function regionName(iso: string): string {
  try {
    return (new Intl.DisplayNames(['en'], { type: 'region' }).of(iso) ?? iso).toLowerCase()
  } catch {
    return iso.toLowerCase()
  }
}

const hasAny = (pv: WatchProviders | undefined) => providerSections(pv).length > 0

function ProviderGroups({ pv }: { pv: WatchProviders }) {
  return (
    <>
      {providerSections(pv).map((s) => {
        const shown = s.providers.slice(0, 6)
        const more = s.providers.length - shown.length
        return (
          <div className="pv-g" key={s.kind}>
            <p className="kick">{s.label.toLowerCase()}</p>
            <ul className="pvc-row" role="list">
              {shown.map((p) => (
                <li className="pvc" key={p.id}>
                  {p.name.toLowerCase()}
                </li>
              ))}
              {more > 0 ? <li className="pvc">+{more}</li> : null}
            </ul>
          </div>
        )
      })}
    </>
  )
}

function Providers({ media, region }: { media: Media; region: string }) {
  const here = useWatchProviders(media.type, media.tmdbId, region)
  const needUs = region !== 'US' && here.isSuccess && !hasAny(here.data)
  const us = useWatchProviders(media.type, needUs ? media.tmdbId : undefined, 'US')
  const name = regionName(region)
  let body
  if (here.isPending) body = <p className="body pv-none">checking {name}…</p>
  else if (here.isError) body = <p className="body pv-none">couldn't reach the listings just now.</p>
  else if (hasAny(here.data)) {
    body = (
      <>
        <p className="kick pv-where">in {name}</p>
        <ProviderGroups pv={here.data} />
        {here.data.link ? <AllOptions href={here.data.link} /> : null}
      </>
    )
  } else if (needUs && us.data && hasAny(us.data)) {
    body = (
      <>
        <p className="kick pv-where">not streaming in {name}. here's the us.</p>
        <ProviderGroups pv={us.data} />
        {us.data.link ? <AllOptions href={us.data.link} /> : null}
      </>
    )
  } else body = <p className="body pv-none">not streaming in {name}. yet.</p>
  return (
    <>
      <h2 className="disp h3">where to watch.</h2>
      {body}
    </>
  )
}

function AllOptions({ href }: { href: string }) {
  return (
    <a className="btn ghost sm" href={href} target="_blank" rel="noopener noreferrer">
      all options{' '}
      <span className="arr" aria-hidden="true">
        ↗
      </span>
    </a>
  )
}

export function About({ media, region }: { media: Media; region: string }) {
  const { quote, body } = splitSynopsis(media.overview, media.tagline)
  const c = useClamp<HTMLParagraphElement>(body)
  return (
    <section className="blk light film-about" aria-label={`About ${media.title}`}>
      <div className="fa-grid">
        <div className="fa-syn">
          {quote ? <p className="disp fa-quote">{quote}</p> : null}
          {body ? (
            <>
              <p ref={c.ref} className={`body fa-body${c.open ? ' open' : ''}`} id="fa-body">
                {body}
              </p>
              {c.over || c.open ? (
                <button className="more" type="button" aria-expanded={c.open} aria-controls="fa-body" onClick={c.toggle}>
                  {c.open ? 'less ↑' : 'more ↓'}
                </button>
              ) : null}
            </>
          ) : null}
          {!quote && !body ? <p className="body">{media.detailed ? 'no synopsis on file. go in blind.' : 'loading the synopsis…'}</p> : null}
        </div>
        <div className="fa-side">
          <Providers media={media} region={region} />
        </div>
      </div>
    </section>
  )
}

/* ---------------- cast ---------------- */
export function Cast({ cast }: { cast: CastCard[] }) {
  const track = useRef<HTMLDivElement>(null)
  if (!cast.length) return null
  return (
    <section className="blk dark film-cast car-host" aria-labelledby="fc-h">
      <div className="sec-head">
        <h2 className="disp" id="fc-h">
          cast.
        </h2>
        <CarButtons label="cast" track={track} />
      </div>
      <div className="car">
        <div className="car-track cast-row" role="list" ref={track}>
          {cast.map((c) => {
            const src = imageUrl(c.profilePath, 'w185')
            const inner = (
              <>
                <span className="shape circ cast-img">
                  {src ? <Img className="fade" src={src} alt="" loading="lazy" /> : <span className="cast-i">{c.name[0]}</span>}
                </span>
                <b className="cast-n">{c.name}</b>
                <span className="meta cast-c">{c.character}</span>
              </>
            )
            // a card from TMDB (a real id) opens their page; the cached cast (names only, offline) stays a card
            return (
              <div role="listitem" key={`${c.id}-${c.name}`}>
                {c.id > 0 ? (
                  <Link className="cast cast-link" to={paths.person(c.id)} state={personState(c.name, c.profilePath)} aria-label={c.character ? `${c.name}, as ${c.character}` : c.name}>
                    {inner}
                  </Link>
                ) : (
                  <div className="cast">{inner}</div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ---------------- more like this ---------------- */
export function MoreLike({ media }: { media: Media }) {
  const recs = useRecommendations(media.type, media.tmdbId)
  const track = useRef<HTMLDivElement>(null)
  const list = (recs.data ?? []).filter((r) => r.posterPath).slice(0, 14)
  if (!list.length) return null
  return (
    <section className="blk light film-more car-host" aria-labelledby="fm-h">
      <div className="sec-head">
        <h2 className="disp" id="fm-h">
          more like this.
        </h2>
        <CarButtons label="more like this" track={track} />
      </div>
      <div className="car">
        <div className="car-track" role="list" ref={track}>
          {list.map((r) => (
            <div role="listitem" key={r.key}>
              <PosterCard mediaKey={r.key} title={r.title} year={r.year} posterPath={r.posterPath} sub={r.year ? String(r.year) : ''} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
