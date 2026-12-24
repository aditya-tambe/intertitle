/**
 * /person/:id: a director, an actor, a writer. Printed like a film page (the film hero's markup: their photo where the
 * poster goes, their name as the giant), then what your diary makes of them ("seen 7 of 23 · your average ★★★½"),
 * then their work in poster grids, one block per kind of credit (directed, acted, wrote, crew), the kind they're
 * known for first. Cards mark what you've seen (stars, heart, "seen"), what's on your list and what's not out yet.
 * Popular / by year is one toggle for every block, kept on this device (meta person.sort).
 * Hundreds of credits: each block shows a screenful and grows on "show more".
 * Offline with nothing cached: says so, and lists the titles in your diary that name them.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import type { Media } from '../../db/db'
import { useEntries } from '../../db/entries'
import { useMediaMap } from '../../db/media'
import { setMeta, useMeta } from '../../db/meta'
import { useWatchlist } from '../../db/watchlist'
import { Topbar } from '../../components/Topbar'
import { today } from '../../lib/dates'
import { imageUrl, TmdbError } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { haptic } from '../../look/motion'
import { PosterCard } from '../../look/PosterCard'
import { Seg } from '../../look/Seg'
import { starText, starWords } from '../../look/starText'
import { Badge, Giant, Img } from '../../look/type'
import { wrapTitle } from '../detail/logic'
import { linkedPerson, usePersonRaw } from './api'
import { buildPerson, cardSub, diaryIndex, GROUP_WORD, headLine, PERSON_SORTS, seenSummary, seenWords, sortCredits, type Credit, type Group, type Mine, type PersonData, type PersonSort } from './logic'
import '../detail/film.css'
import './person.css'

const SORT_KEY = 'person.sort'
const SORT_OPTIONS = [
  { value: 'popular', label: 'popular', aria: 'Most popular first' },
  { value: 'year', label: 'by year', aria: 'Newest first' },
] as const
const rise = (i: number) => ({ ['--i' as string]: i })

export function PersonPage() {
  const { id: raw = '' } = useParams()
  const id = /^\d+$/.test(raw) && Number(raw) > 0 ? Number(raw) : 0
  if (!id) return <NotInArchive />
  return <PersonRoute key={id} id={id} />
}

function PersonRoute({ id }: { id: number }) {
  const location = useLocation()
  // what the link knew (name, photo): kept from the first render, so the head prints before TMDB answers
  const [linked] = useState(() => linkedPerson(location.state))
  const q = usePersonRaw(id)
  const entries = useEntries()
  const mine = useMemo(() => diaryIndex(entries ?? []), [entries])
  const data = useMemo(() => (q.data ? buildPerson(q.data, (k) => mine.has(k)) : null), [q.data, mine])
  const name = data?.name || linked?.name || ''

  useEffect(() => {
    if (name) document.title = `${name} · Love, Cinema`
  }, [name])

  if (q.error instanceof TmdbError && q.error.status === 404) return <NotInArchive />
  if (!data || !entries) return <Loading name={linked?.name ?? ''} photo={linked?.profilePath ?? null} failed={q.isError} onRetry={() => void q.refetch()} />
  return <PersonBody data={data} mine={mine} />
}

/* ---------------- the page ---------------- */
function PersonBody({ data, mine }: { data: PersonData; mine: Map<string, Mine> }) {
  const saved = useMeta<string>(SORT_KEY, 'popular')
  const [local, setLocal] = useState<PersonSort | null>(null)
  const sort: PersonSort = local ?? (PERSON_SORTS.includes(saved as PersonSort) ? (saved as PersonSort) : 'popular')
  const setSort = (s: PersonSort) => {
    if (s === sort) return
    haptic(5)
    setLocal(s)
    void setMeta(SORT_KEY, s)
  }
  const wl = useWatchlist()
  const onList = useMemo(() => new Set((wl ?? []).map((w) => w.mediaKey)), [wl])
  const all = useMemo(() => data.groups.flatMap((g) => g.credits), [data])
  const summary = useMemo(() => seenSummary(all, mine), [all, mine])

  return (
    <div className="page">
      <div className="film person" data-person={data.id}>
        <Hero name={data.name} photo={data.profilePath} head={headLine(data)} seen={summary.seen} total={summary.total} avg={summary.avg} sort={sort} onSort={data.groups.length ? setSort : undefined} />
        {data.groups.length ? (
          data.groups.map((g, i) => <Work key={g.group} group={g.group} credits={g.credits} sort={sort} mine={mine} onList={onList} tone={i % 2 ? 'dark' : 'light'} />)
        ) : (
          <section className="blk light person-work">
            <p className="cap">no films or shows on file for {data.name.toLowerCase()} yet.</p>
          </section>
        )}
      </div>
    </div>
  )
}

/* ---------------- head: the film hero, with a face ---------------- */
interface HeroProps {
  name: string
  photo: string | null
  head: string
  seen: number
  total: number
  avg: number | null
  sort: PersonSort
  onSort?: (s: PersonSort) => void
}

function Hero({ name, photo, head, seen, total, avg, sort, onSort }: HeroProps) {
  const src = imageUrl(photo, 'h632')
  const words = seenWords({ seen, total })
  return (
    <section className={`blk dark film-hero person-hero${src ? '' : ' no-art'}`} aria-labelledby="pt">
      <Topbar back palette={false} />
      {src ? <Photo name={name} src={src} /> : null}
      <span className="fh-badge-slot">{seen ? <Badge text={`seen ${seen} of ${total} ✶ ${avg ? `${starText(avg)} ✶ ` : ''}`} className="alt fh-badge" /> : null}</span>
      <div className="fh-type">
        <Giant text={wrapTitle(name)} id="pt" fit={0.98} max={190} maxD={250} key={name} label={name} />
        {head ? (
          <p className="meta fh-meta rise" style={rise(1)}>
            {head}
          </p>
        ) : null}
        {words ? (
          <p className="kick fh-kick rise" style={rise(2)}>
            {words}
            {avg ? (
              <>
                {' · your average '}
                <span aria-hidden="true">{starText(avg)}</span>
                <span className="sr-only">{starWords(avg)}</span>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
      {onSort ? (
        <div className="fh-act rise" style={rise(2)}>
          <Seg label="Sort their work" options={SORT_OPTIONS} value={sort} onChange={onSort} className="pw-sort" />
        </div>
      ) : null}
    </section>
  )
}

function Photo({ name, src }: { name: string; src: string }) {
  return (
    <div className="fh-art">
      <span className="fh-shadow" aria-hidden="true" />
      <span className="shape fh-shape">
        <span className="fh-ph" aria-hidden="true">
          {(name.match(/[\p{L}\p{N}]/u)?.[0] ?? '·').toLowerCase()}
        </span>
        <Img className="person-img fade" src={src} exact alt={`Photo of ${name}`} />
      </span>
    </div>
  )
}

/* ---------------- one kind of credit ---------------- */
const firstStep = () => (typeof window !== 'undefined' && window.innerWidth >= 1000 ? 18 : 12)
const MORE = 36

function Work({ group, credits, sort, mine, onList, tone }: { group: Group; credits: Credit[]; sort: PersonSort; mine: Map<string, Mine>; onList: Set<string>; tone: 'light' | 'dark' }) {
  const sorted = useMemo(() => sortCredits(credits, sort), [credits, sort])
  const [shown, setShown] = useState(firstStep)
  const grid = useRef<HTMLDivElement>(null)
  const focusFrom = useRef<number | null>(null)
  const s = seenSummary(credits, mine)
  const now = today()
  const left = sorted.length - shown

  // "show more": focus lands on the first new card, so the keyboard carries on where the list grew
  useEffect(() => {
    const i = focusFrom.current
    focusFrom.current = null
    if (i == null) return
    grid.current?.querySelectorAll<HTMLElement>('.pc')[i]?.focus({ preventScroll: false })
  }, [shown])

  const id = `pw-${group}`
  return (
    <section className={`blk ${tone} person-work`} aria-labelledby={id}>
      <div className="sec-head">
        <h2 className="disp" id={id}>
          {GROUP_WORD[group]}
        </h2>
        <p className="meta pw-count">{seenWords(s)}</p>
      </div>
      <div className="pgrid pw-grid" role="list" id={`${id}-grid`} ref={grid}>
        {sorted.slice(0, shown).map((c) => {
          const m = mine.get(c.key)
          const soon = !!c.date && c.date > now
          return (
            <div role="listitem" key={c.key}>
              <PosterCard
                mediaKey={c.key}
                title={c.title}
                posterPath={c.posterPath}
                stars={m?.rating ? m.rating / 2 : 0}
                liked={m?.liked}
                flag={m ? 'seen' : soon ? 'soon' : onList.has(c.key) ? 'want' : ''}
                sub={cardSub(c, group)}
              />
            </div>
          )
        })}
      </div>
      {left > 0 ? (
        <button
          className="btn ghost sm pw-more"
          type="button"
          aria-controls={`${id}-grid`}
          onClick={() => {
            focusFrom.current = shown
            setShown((n) => n + MORE)
          }}
        >
          show {Math.min(MORE, left)} more{' '}
          <span className="pw-left" aria-hidden="true">
            · {left} to go
          </span>
        </button>
      ) : null}
    </section>
  )
}

/* ---------------- loading / no signal ---------------- */
function Loading({ name, photo, failed, onRetry }: { name: string; photo: string | null; failed: boolean; onRetry: () => void }) {
  const online = useOnline()
  const down = failed || !online
  const src = imageUrl(photo, 'h632')
  return (
    <div className="page">
      <div className="film person">
        <section className={`blk dark film-hero person-hero film-loading${src ? '' : ' no-art'}`} aria-busy={!down} aria-labelledby="pt">
          <Topbar back palette={false} />
          {src ? <Photo name={name} src={src} /> : null}
          <div className="fh-type">
            <Giant text={name ? wrapTitle(name) : down ? 'no|signal.' : 'rolling|the reel…'} id="pt" fit={0.96} max={name ? 190 : 160} maxD={name ? 250 : 0} key={`${name}-${down}`} label={name || undefined} />
          </div>
          <p className="cap" role="status">
            {!online ? "you're offline, and their filmography isn't saved on this device. here's what your diary knows." : failed ? "the film archive isn't answering. try again in a sec?" : 'fetching the filmography…'}
          </p>
          {down ? (
            <div className="fh-act">
              <button className="btn primary" type="button" onClick={onRetry}>
                try again
              </button>
            </div>
          ) : null}
        </section>
        {down && name ? <FromYourDiary name={name} /> : null}
      </div>
    </div>
  )
}

/** Offline: the titles in your diary whose cached credits name this person. */
function FromYourDiary({ name }: { name: string }) {
  const entries = useEntries()
  const mine = useMemo(() => diaryIndex(entries ?? []), [entries])
  const media = useMediaMap([...mine.keys()])
  const list = useMemo(() => [...(media?.values() ?? [])].filter((m: Media) => m.directors?.includes(name) || m.cast?.some((c) => c.name === name)), [media, name])
  if (!media) return null
  return (
    <section className="blk light person-work" aria-labelledby="pw-mine">
      <div className="sec-head">
        <h2 className="disp" id="pw-mine">
          in your diary.
        </h2>
      </div>
      {list.length ? (
        <div className="pgrid pw-grid" role="list">
          {list.map((m) => {
            const my = mine.get(m.key)
            return (
              <div role="listitem" key={m.key}>
                <PosterCard mediaKey={m.key} title={m.title} posterPath={m.posterPath} stars={my?.rating ? my.rating / 2 : 0} liked={my?.liked} sub={m.year ? String(m.year) : ''} />
              </div>
            )
          })}
        </div>
      ) : (
        <p className="cap">nothing of theirs in your diary yet.</p>
      )}
    </section>
  )
}

/* ---------------- unknown id ---------------- */
function NotInArchive() {
  return (
    <div className="page">
      <section className="blk light">
        <Topbar back palette={false} />
        <Giant text="not in|the archive." fit={0.96} max={220} />
        <p className="cap rise" style={rise(1)}>
          there's no one at this address. maybe search for them?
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
