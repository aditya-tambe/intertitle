/**
 * Today (spec §12.9 "Today screen (exactly one hero)", Plate VI; F6).
 *
 *  - Loose zone: the arch masthead with the archive count (the one hero),
 *    the wordmark inside it, FILMS IN THE ARCHIVE, the date and "Log a film ———›".
 *  - Tight zone, inside the arch's descending sides (few choices per screen):
 *      Tonight (ONE ledger row from the watchlist) · Continue watching ·
 *      Double feature · Recently accessioned (one shelf row).
 *  - After the arch, in the same 560 column: Trending this week (online) and
 *    Because you liked X (online), one cover scroller each (PLAN F6 asks for
 *    them; the spec keeps the arch's tight zone to the three rows above).
 * No marker on this screen (the tab underline is the marker); the empty state's
 * marker word replaces it when the archive is empty.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Entry, Media } from '../../db/db'
import { deleteEntry, restoreEntry, useEntries } from '../../db/entries'
import { cacheSummary } from '../../db/media'
import { useWatchlist } from '../../db/watchlist'
import { useLogSheet } from '../../components/logSheet'
import { layoutShelf } from '../../lib/covers'
import { formatLongDate, today } from '../../lib/dates'
import { detailPathForKey, paths } from '../../lib/routes'
import { pad4, unitLabel } from '../../lib/text'
import { useRecommendations, useTrending, type MediaSummary } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { useSettings } from '../../settings/settings'
import { Button } from '../../ui/Button'
import { Cover } from '../../ui/Cover'
import { EmptyState } from '../../ui/EmptyState'
import { FilmCard } from '../../ui/FilmCard'
import { HScroller } from '../../ui/HScroller'
import { Icon } from '../../ui/Icon'
import { MediaRow } from '../../ui/MediaRow'
import { RollingNumeral } from '../../ui/RollingNumeral'
import { ShelfRow } from '../../ui/ShelfRow'
import { SectionHeader, Skeleton } from '../../ui/bits'
import { useToast } from '../../ui/Toast'
import { logEpisode } from './actions'
import { useDetailedMedia, useSeasonEpisodes } from './hooks'
import { becauseYouLiked, continueWatching, doubleFeature, tonightPicks, tonightReason, type ContinueItem } from './logic'
import './discover.css'

const RECENT = 8
const WATCHLIST_DETAIL = 60
const CARD_ROW = 12

/* ---------- small pieces ---------------------------------------------------------- */

function Section({ id, label, aside, children, className = '' }: { id: string; label: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`dc-sec ${className}`} aria-labelledby={id}>
      <SectionHeader id={id} label={label} aside={aside} />
      {children}
    </section>
  )
}

/** "Films in the archive" while every log is a film; "Watches" once shows are in it (as Stats). */
function Hero({ count, filmsOnly, onLog }: { count: number | undefined; filmsOnly: boolean; onLog: () => void }) {
  const word = filmsOnly ? (count === 1 ? 'Film' : 'Films') : count === 1 ? 'Watch' : 'Watches'
  return (
    <div className="dc-hero">
      <p className="type-wordmark text-ink">Intertitle</p>
      <p className="dc-count type-numeral text-ink">
        {count === undefined ? <span className="invisible">0</span> : <RollingNumeral value={count} id="today-count" />}
      </p>
      <p className="dc-unit type-label text-ink">{word} in the archive</p>
      <p className="dc-date type-caption text-ink-2">{formatLongDate(today())}</p>
      <Button variant="cta" onClick={onLog}>
        Log a film
      </Button>
    </div>
  )
}

/* ---------- Tonight ------------------------------------------------------------------- */

function Tonight({ picks, total, listed, now }: { picks: { media: Media; addedAt: number }[]; total: number; listed: number; now: Date }) {
  const log = useLogSheet()
  return (
    <Section
      id="today-tonight"
      label="Tonight"
      aside={
        <Link to={paths.watchlist} className="dc-more type-caption">
          {total > picks.length ? `All ${total}` : 'Watchlist'}
          <Icon name="chevron" size={16} />
        </Link>
      }
    >
      {!picks.length && !total && (
        <p className="dc-none type-caption text-ink-2">{listed ? 'Everything on your watchlist is logged.' : 'Nothing on your watchlist yet. Add films from any detail page.'}</p>
      )}
      {picks.map(({ media, addedAt }) => (
        <MediaRow
          key={media.key}
          media={media}
          caption={tonightReason({ key: media.key, runtime: media.runtime, addedAt }, now)}
          aside={
            <Button variant="cta" small arrow={40} onClick={() => log.open({ mediaKey: media.key })} aria-label={`Log ${media.title}`}>
              Log it
            </Button>
          }
        />
      ))}
    </Section>
  )
}

/* ---------- Continue watching ----------------------------------------------------------- */

function ContinueWatching({ items, media }: { items: ContinueItem[]; media: Map<string, Media> }) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const logNext = async (it: ContinueItem, m: Media) => {
    if (busy) return
    setBusy(it.key)
    try {
      const e: Entry = await logEpisode(it.key, it.season, it.episode)
      toast.show({
        text: `Logged ${unitLabel(e)} · No. ${pad4(e.accession)}`,
        action: {
          label: 'Undo',
          onClick: () => {
            deleteEntry(e.id)
              .then(() => toast.show({ text: `${m.title} ${unitLabel(e)} unlogged`, action: { label: 'Redo', onClick: () => void restoreEntry(e.id) } }))
              .catch(() => toast.show({ text: 'Couldn’t undo that.' }))
          },
        },
      })
    } catch {
      toast.show({ text: 'Couldn’t log that episode.' })
    } finally {
      setBusy(null)
    }
  }
  return (
    <Section id="today-continue" label="Continue watching" aside="Next episode">
      {items.map((it) => {
        const m = media.get(it.key)
        if (!m) return null
        const unit = unitLabel(it)
        return (
          <MediaRow
            key={it.key}
            media={m}
            caption={`Next · ${unit}${it.episodeName ? ` · ${it.episodeName}` : ''}`}
            onLongPress={null}
            aside={
              <Button variant="cta" small arrow={40} disabled={busy === it.key} onClick={() => void logNext(it, m)} aria-label={`Log ${m.title} ${unit}`}>
                Log it
              </Button>
            }
          />
        )
      })}
    </Section>
  )
}

/* ---------- Double feature ----------------------------------------------------------------- */

function DoubleFeatureSection({ a, b, reason }: { a: Media; b: Media; reason: string }) {
  const cover = (m: Media) => (
    <Link to={detailPathForKey(m.key)} aria-label={`Open ${m.title}${m.year ? `, ${m.year}` : ''}`}>
      <Cover media={m} width={96} label={false} />
    </Link>
  )
  return (
    <Section id="today-double" label="Double feature" aside="Pairs tonight">
      <div className="dc-dfeat">
        {cover(a)}
        <span className="dc-amp type-quote" aria-hidden="true">
          &amp;
        </span>
        {cover(b)}
      </div>
      <p className="dc-dfeat-r type-caption text-ink-2">{reason}</p>
    </Section>
  )
}

/* ---------- Recently accessioned ---------------------------------------------------------- */

function RecentShelf({ list, accessions, latest }: { list: Media[]; accessions: Map<string, number>; latest: number }) {
  const [settings] = useSettings()
  const height = settings.density === 'compact' ? 112 : 132
  const items = useMemo(() => layoutShelf(list, { theme: settings.theme, coverHeight: height, maxWidth: Infinity, single: true })[0] ?? [], [list, settings.theme, height])
  return (
    <Section id="today-recent" label="Recently accessioned" aside={`No. ${pad4(latest)}`}>
      <div className="dc-shelf">
        <HScroller label="Recently accessioned">
          <ShelfRow items={items} height={height} single accessions={accessions} />
        </HScroller>
      </div>
    </Section>
  )
}

/* ---------- TMDB rows: trending, because you liked ---------------------------------------- */

function CardRow({ id, label, aside, list, loading, logged, watchlisted }: { id: string; label: ReactNode; aside?: ReactNode; list: MediaSummary[] | undefined; loading: boolean; logged: Set<string>; watchlisted: Set<string> }) {
  const log = useLogSheet()
  if (!loading && !list?.length) return null
  const name = typeof label === 'string' ? label : id
  return (
    <Section id={id} label={label} aside={aside}>
      <div className="dc-cards">
        {loading && !list ? (
          <div className="flex gap-3" aria-hidden="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="dc-skel">
                <Skeleton shape="cover" />
              </div>
            ))}
          </div>
        ) : (
          <HScroller label={name}>
            {list!.map((s) => (
              <div key={s.key} className="dc-card">
                <FilmCard
                  media={s}
                  width={112}
                  watched={logged.has(s.key)}
                  onWatchlist={watchlisted.has(s.key)}
                  onLongPress={() => {
                    void cacheSummary(s).then(() => log.open({ mediaKey: s.key }))
                  }}
                />
              </div>
            ))}
          </HScroller>
        )}
      </div>
    </Section>
  )
}

function Trending({ logged, watchlisted }: { logged: Set<string>; watchlisted: Set<string> }) {
  const q = useTrending('all', 'week', true)
  if (q.isError) return null
  return <CardRow id="today-trending" label="Trending this week" aside="TMDB" list={q.data?.slice(0, CARD_ROW)} loading={q.isPending} logged={logged} watchlisted={watchlisted} />
}

function BecauseYouLiked({ seed, logged, watchlisted }: { seed: Media; logged: Set<string>; watchlisted: Set<string> }) {
  const q = useRecommendations(seed.type, seed.tmdbId)
  const list = useMemo(() => q.data?.filter((s) => !logged.has(s.key)).slice(0, CARD_ROW), [q.data, logged])
  if (q.isError) return null
  return (
    <CardRow
      id="today-because"
      label={`Because you liked ${seed.title}`}
      aside="TMDB"
      list={list}
      loading={q.isPending}
      logged={logged}
      watchlisted={watchlisted}
    />
  )
}

/* ---------- the screen ------------------------------------------------------------------- */

export function TodayView() {
  const entries = useEntries()
  const watchlist = useWatchlist()
  const online = useOnline()
  const log = useLogSheet()
  const [now] = useState(() => new Date())

  const model = useMemo(() => {
    const list = entries ?? []
    const logged = new Set(list.map((e) => e.mediaKey))
    const accessions = new Map<string, number>()
    const recentKeys: string[] = []
    const tvKeys: string[] = []
    for (const e of list) {
      if (!accessions.has(e.mediaKey)) {
        accessions.set(e.mediaKey, e.accession)
        if (recentKeys.length < RECENT) recentKeys.push(e.mediaKey)
      }
      if (e.season != null && !tvKeys.includes(e.mediaKey) && tvKeys.length < 24) tvKeys.push(e.mediaKey)
    }
    const wl = (watchlist ?? []).filter((w) => !logged.has(w.mediaKey))
    const wlKeys = wl.map((w) => w.mediaKey)
    const seed = becauseYouLiked(list, today())
    const detailKeys = [...tvKeys, ...wlKeys.slice(0, WATCHLIST_DETAIL), ...(seed ? [seed.mediaKey] : [])]
    const keys = [...new Set([...detailKeys, ...recentKeys, ...wlKeys])]
    const latest = list.reduce((a, e) => Math.max(a, e.accession), 0)
    return { list, logged, accessions, recentKeys, wl, keys, detailKeys, seedKey: seed?.mediaKey, latest }
  }, [entries, watchlist])

  const media = useDetailedMedia(model.keys, model.detailKeys)

  const derived = useMemo(() => {
    if (!media) return null
    const candidates = model.wl.flatMap((w) => {
      const m = media.get(w.mediaKey)
      return m ? [{ key: m.key, runtime: m.runtime, addedAt: w.addedAt, media: m }] : []
    })
    const tonight = tonightPicks(candidates, now, 1)
    const cont = continueWatching(model.list, media, today())
    const taken = new Set(tonight.map((t) => t.key))
    const df = doubleFeature(
      model.wl
        .slice(0, WATCHLIST_DETAIL)
        .map((w) => media.get(w.mediaKey))
        .filter((m): m is Media => !!m && !taken.has(m.key)),
      now,
    )
    const recent = model.recentKeys.map((k) => media.get(k)).filter((m): m is Media => !!m)
    const seed = model.seedKey ? media.get(model.seedKey) : undefined
    return { tonight, cont, df, recent, seed }
  }, [media, model, now])

  useSeasonEpisodes(derived?.cont.map((c) => ({ key: c.key, season: c.season })) ?? [], media)

  const watchlisted = useMemo(() => new Set((watchlist ?? []).map((w) => w.mediaKey)), [watchlist])
  const count = entries?.length
  const filmsOnly = !entries?.some((e) => e.mediaKey.startsWith('tv:'))
  const empty = count === 0

  // Tonight always shows once there is an archive (or a watchlist): its link is the phone's way to the watchlist.
  const tonight = derived && entries && watchlist && (derived.tonight.length || !empty || watchlisted.size) ? <Tonight picks={derived.tonight} total={model.wl.length} listed={watchlisted.size} now={now} /> : null
  const cont = derived?.cont.length && media ? <ContinueWatching items={derived.cont} media={media} /> : null

  return (
    <div className="dc-mast">
      <div className="arch-wrap">
        <section className="arch dc-arch" aria-label="Today">
          <div className="arch-clip" aria-hidden="true">
            <div className="atmos-beam" />
            <div className="atmos-shadow" />
          </div>
          <Hero count={count} filmsOnly={filmsOnly} onLog={() => log.open()} />

          <div className="dc-tight">
            {empty && (
              <div className="dc-empty">
                <EmptyState
                  title="Every archive starts with one film."
                  marker="film"
                  body="Log what you watched tonight, or bring your Letterboxd history with you."
                  secondary={{ label: 'Import from Letterboxd', to: paths.data }}
                />
              </div>
            )}
            {tonight}
            {cont}
            {derived?.df && <DoubleFeatureSection {...derived.df} />}
            {derived && derived.recent.length > 0 && <RecentShelf list={derived.recent} accessions={model.accessions} latest={model.latest} />}
          </div>
        </section>
      </div>
      {online && (
        <div className="dc-after">
          <Trending logged={model.logged} watchlisted={watchlisted} />
          {derived?.seed && <BecauseYouLiked seed={derived.seed} logged={model.logged} watchlisted={watchlisted} />}
        </div>
      )}
    </div>
  )
}
