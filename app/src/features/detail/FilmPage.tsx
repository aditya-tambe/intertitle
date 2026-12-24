/**
 * /film/:tmdbId and /show/:tmdbId (mockup e-app/js/film.js). It's printed in the app's pair, like every
 * page; only with "film pages in their own colours" on does it take the film's (your pick for it, else the poster's;
 * calm prints only the page, loud the whole shell). Giant title over the poster, then "you." (your verdict), about (synopsis +
 * where to watch), seasons (shows), cast, more like this. The log ring / rail / L log this title while it's up.
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { mediaKey as keyOf, type Media, type MediaType } from '../../db/db'
import { useEntriesFor } from '../../db/entries'
import { getMedia, useMedia } from '../../db/media'
import { useOnWatchlist } from '../../db/watchlist'
import { Topbar } from '../../components/Topbar'
import { region as currentRegion } from '../../lib/region'
import { TmdbError } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { useFilmPrint } from '../../look/film'
import { useLogTarget } from '../../look/logTarget'
import { announce, boing, haptic } from '../../look/motion'
import { takeMorph } from '../../look/nav'
import { PALETTES, type PaletteIndex } from '../../look/palettes'
import { Giant, Img } from '../../look/type'
import { useSettings } from '../../settings/settings'
import { useFilmPairKept, useTitleExtras } from './hooks'
import { verdictEntry } from './logic'
import { About, Cast, Hero, MoreLike, You } from './parts'
import { Seasons } from './Seasons'
import './film.css'

type LoadError = 'missing' | 'offline' | 'failed'

export function FilmPage({ type }: { type: MediaType }) {
  const { tmdbId = '' } = useParams()
  const id = /^\d+$/.test(tmdbId) && Number(tmdbId) > 0 ? Number(tmdbId) : 0
  if (!id) return <NotInArchive type={type} />
  return <FilmRoute key={`${type}:${id}`} type={type} id={id} />
}

function FilmRoute({ type, id }: { type: MediaType; id: number }) {
  const key = keyOf(type, id)
  const media = useMedia(key)
  const online = useOnline()
  const [error, setError] = useState<LoadError | null>(null)
  const [attempt, setAttempt] = useState(0)
  // arrived from a poster: the hero starts as that poster's pixels (consumed once, on the first render)
  const [morph] = useState(() => takeMorph(key))

  // an explicit load, so "not on TMDB" and "TMDB didn't answer" can be told apart from "still loading"
  useEffect(() => {
    let off = false
    getMedia(key).then(
      () => !off && setError(null),
      (err: unknown) => {
        if (off) return
        setError(err instanceof TmdbError && err.status === 404 ? 'missing' : !navigator.onLine || (err instanceof TmdbError && err.status === 0) ? 'offline' : 'failed')
      },
    )
    return () => {
      off = true
    }
  }, [key, attempt, online])

  useEffect(() => {
    if (!media) return
    document.title = `${media.title}${media.year ? ` (${media.year})` : ''} · Love, Cinema`
  }, [media])

  if (!media && error === 'missing') return <NotInArchive type={type} />
  if (!media) return <Loading mediaKey={key} error={error} morph={morph} onRetry={() => setAttempt((a) => a + 1)} />
  return <FilmBody media={media} morph={morph} />
}

function FilmBody({ media, morph }: { media: Media; morph: { src: string | null } | null }) {
  const key = media.key
  const [settings] = useSettings()
  const entries = useEntriesFor(key)
  const onList = useOnWatchlist(key)
  const extras = useTitleExtras(media.type, media.tmdbId)
  const artRef = useRef<HTMLDivElement>(null)
  // where a reprint wipes out from (loud): the ↻ sticker after a cycle, else the poster
  const cycleFrom = useRef<Element | null>(null)
  const [originRef] = useState(() => ({
    get current(): Element | null {
      const c = cycleFrom.current
      cycleFrom.current = null
      return c ?? artRef.current
    },
  }))

  useLogTarget(key)
  const { pair, choose } = useFilmPairKept(key, media.posterPath)
  const print = useFilmPrint(pair, { originRef })
  const shownPair: PaletteIndex = pair ?? settings.palette

  const cycle = (el: HTMLButtonElement) => {
    const n = ((shownPair + 1) % PALETTES.length) as PaletteIndex
    cycleFrom.current = el
    choose(n)
    boing(el)
    haptic(8)
    announce(`reprinted in ${PALETTES[n].name}`)
  }

  const list = entries ?? []
  const cast = extras.data?.cast.length ? extras.data.cast : (media.cast ?? []).map((c, i) => ({ id: -i - 1, name: c.name, character: c.character, profilePath: null }))
  const region = currentRegion()

  return (
    <div className="page">
      <div className="film" data-key={key} {...print}>
        <Hero
          media={media}
          mediaKey={key}
          last={list[0]}
          rated={verdictEntry(media.type, list)}
          onList={onList}
          trailer={extras.data?.trailer ?? null}
          makers={extras.data?.makers}
          shownPair={shownPair}
          onCycle={settings.autoColour ? cycle : undefined}
          morph={morph}
          artRef={artRef}
        />
        {entries ? <You mediaKey={key} entries={list} type={media.type} /> : null}
        <About media={media} region={region} />
        {media.type === 'tv' && entries ? <Seasons media={media} entries={list} /> : null}
        <Cast cast={cast} />
        <MoreLike media={media} />
        {!media.detailed ? (
          <section className="blk dark">
            <p className="cap">loading the rest of the print…</p>
          </section>
        ) : null}
      </div>
    </div>
  )
}

/* ---------------- loading / TMDB down ---------------- */
function Loading({ mediaKey, error, morph, onRetry }: { mediaKey: string; error: LoadError | null; morph: { src: string | null } | null; onRetry: () => void }) {
  const down = error === 'failed' || error === 'offline'
  return (
    <div className="page">
      <div className="film" data-key={mediaKey}>
        <section className="blk dark film-hero film-loading" aria-busy={!down} aria-labelledby="ft">
          <Topbar back palette={false} />
          {morph?.src && !down ? (
            <div className="fh-art">
              <span className="fh-shadow" aria-hidden="true" />
              <span className="shape fh-shape">
                <Img className="film-hero-img ok no-fade" src={morph.src} exact alt="" style={{ viewTransitionName: 'poster' }} />
              </span>
            </div>
          ) : null}
          <Giant text={down ? 'no|signal.' : 'rolling|the reel…'} id="ft" fit={0.96} max={160} key={down ? 'down' : 'loading'} />
          <p className="cap" role="status">
            {error === 'offline'
              ? "you're offline, and this one isn't saved on this device yet. you can still log films; they'll sync later."
              : error === 'failed'
                ? "the film archive isn't answering. try again in a sec?"
                : 'fetching the print…'}
          </p>
          {down ? (
            <div className="fh-act">
              <button className="btn primary" type="button" onClick={onRetry}>
                try again
              </button>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}

/* ---------------- unknown id ---------------- */
function NotInArchive({ type }: { type: MediaType }) {
  return (
    <div className="page">
      <section className="blk light">
        <Topbar back palette={false} />
        <Giant text="not in|the archive." fit={0.96} max={220} />
        <p className="cap rise" style={{ ['--i' as string]: 1 }}>
          there's no {type === 'tv' ? 'show' : 'film'} at this address. maybe search for it?
        </p>
        <div className="fh-act">
          <button className="btn primary" type="button" data-open-search="">
            search
          </button>
          <Link className="btn ghost" to="/">
            back to today
          </Link>
        </div>
      </section>
    </div>
  )
}
