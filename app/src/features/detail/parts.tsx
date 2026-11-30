/**
 * Building blocks of the detail pages (spec §12.7): backdrop, hero (title,
 * original title, caption, primary action), ledger, synopsis, top cast,
 * where to watch, your history and recommendations.
 */
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Entry, Media } from '../../db/db'
import { toggleWatchlist, useOnWatchlist } from '../../db/watchlist'
import { useLogSheet } from '../../components/logSheet'
import { coverSpec } from '../../lib/covers'
import { dayOf, formatFullDate, MONTHS, monthOf, today, weekdayShort, yearOf } from '../../lib/dates'
import { region } from '../../lib/region'
import { ratingLabel, ratingText } from '../../lib/rating'
import { paths } from '../../lib/routes'
import { pad4, plural, unitLabel } from '../../lib/text'
import { backdropUrl, logoUrl, useImageCors, useRecommendations, useWatchProviders } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { useSettings } from '../../settings/settings'
import { Button } from '../../ui/Button'
import { FilmCard } from '../../ui/FilmCard'
import { HScroller } from '../../ui/HScroller'
import { Icon } from '../../ui/Icon'
import { OriginalTitle, shouldShowOriginal } from '../../ui/OriginalTitle'
import { Rating } from '../../ui/Rating'
import { Stamp } from '../../ui/Stamp'
import { useToast } from '../../ui/Toast'
import { ChapterMark, Ledger, LedgerRow, LeaderRing, SectionHeader, Skeleton } from '../../ui/bits'
import { averageFor, detailCaption, isShortTitle, latestEntry, pickMarkerWord, providerSections, ratedCount, reviewExcerpt, splitAround } from './logic'
import { macronSafe } from '../../ui/Names'
import { Heart } from '../../ui/Heart'

/* ---------- Backdrop ------------------------------------------------------------ */

/** 16:10 TMDB still with grain and the poster treatment; a Still-archetype field when there is none. */
export function Backdrop({ media }: { media: Media }) {
  const [settings] = useSettings()
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const img = useImageCors()
  const src = settings.posters === 'show' && !failed ? backdropUrl(media.backdropPath, 'w1280') : null
  const spec = { ...coverSpec(media, settings.theme), arch: 'still' as const }
  return (
    <div className="dt-backdrop" aria-hidden="true">
      {(!src || !loaded) && <StillField spec={spec} />}
      {src && (
        <img
          key={img.attempt}
          src={src}
          alt=""
          decoding="async"
          crossOrigin={img.crossOrigin}
          className={loaded ? 'is-loaded' : ''}
          onLoad={() => setLoaded(true)}
          onError={() => img.retry(src, () => setFailed(true))}
        />
      )}
      <div className="dt-grain" />
    </div>
  )
}

function StillField({ spec }: { spec: ReturnType<typeof coverSpec> }) {
  // A still with no title band: the page title sits right below it.
  return (
    <div className="cover still" style={{ ['--cl' as string]: `var(--color-cloth-${spec.cloth})`, ['--fl' as string]: `var(--color-foil-${spec.cloth})` }}>
      <div className="cv-still" style={{ ['--hz' as string]: `${spec.hz}%`, ['--sx' as string]: `${spec.sx}%`, ['--cl2' as string]: `var(--color-cloth-${spec.ground})`, bottom: 0 }}>
        {spec.sun && <i className="cv-sun" />}
        <i className="cv-ground" />
      </div>
      <div className="cv-grain22" />
      <div className="cv-vig" />
    </div>
  )
}

/* ---------- Hero ------------------------------------------------------------------ */

function Tagline({ text }: { text: string }) {
  const parts = splitAround(text, pickMarkerWord(text))
  return (
    <p className="type-title italic text-ink">
      {parts ? (
        <>
          {parts[0]}
          <span className="marker">{parts[1]}</span>
          {parts[2]}
        </>
      ) : (
        text
      )}
    </p>
  )
}

/** Title, original-title line (the screen's accent), caption, chapter mark, primary + secondary actions. */
export function DetailHero({ media, entries, extra }: { media: Media; entries: Entry[]; extra?: ReactNode }) {
  const log = useLogSheet()
  const toast = useToast()
  const onList = useOnWatchlist(media.key)
  const last = latestEntry(entries)
  const short = isShortTitle(media.title)
  const caption = detailCaption(media)
  const avg = averageFor(entries)
  const rated = ratedCount(entries)
  const [settings] = useSettings()

  const flip = async () => {
    const now = await toggleWatchlist(media.key)
    toast.show({
      text: now ? 'Added to watchlist' : 'Removed from watchlist',
      action: { label: 'Undo', onClick: () => void toggleWatchlist(media.key) },
    })
  }

  return (
    <div className="dt-hero">
      <div className="dt-title-wrap">
        {short ? (
          <h1 className="text-ink">
            <span className="vh">{media.title}</span>
            <span aria-hidden="true" className="dt-title is-display type-display">
              {media.title}
            </span>
          </h1>
        ) : (
          <h1 className="dt-title type-headline text-ink">{media.title}</h1>
        )}
      </div>
      <OriginalTitle media={media} accent className="mt-2" />
      {caption && <p className="type-caption mt-1 text-muted">{typeof caption === 'string' ? macronSafe(caption) : caption}</p>}
      <ChapterMark />

      {last ? (
        <>
          <div className="dt-actions">
            <Stamp accession={last.accession} date={last.watchedOn} animate={false} withYear />
            <span className="inline-flex flex-col gap-1">
              <Rating entry={last} size={20} />
              {rated > 1 && avg != null && settings.rating !== 'like' && (
                <span className="type-caption text-muted">
                  Your average {settings.rating === 'ten' ? Math.round(avg) : ratingText(Math.round(avg))}
                  <span className="vh"> ({ratingLabel(Math.round(avg), settings.rating)})</span>
                </span>
              )}
            </span>
          </div>
          <div className="mt-3.5">
            <Button variant="cta" onClick={() => log.open({ mediaKey: media.key })}>
              Log again
            </Button>
          </div>
        </>
      ) : (
        <div className="mt-[22px]">
          <Button variant="cta" onClick={() => log.open({ mediaKey: media.key })}>
            Log it
          </Button>
        </div>
      )}

      <div className="dt-secondary">
        <Button variant="secondary" selected={onList} icon={<Icon name="watchlist" size={16} />} onClick={flip}>
          {onList ? 'On watchlist' : 'Watchlist'}
        </Button>
        {extra}
      </div>
    </div>
  )
}

/** Tagline (the screen's one marker word) and the synopsis in body-serif. */
export function Synopsis({ media }: { media: Media }) {
  if (!media.tagline && !media.overview && media.detailed) return null
  return (
    <div className="pt-6 lg:pt-8">
      {media.tagline && <Tagline text={media.tagline} />}
      {media.overview ? (
        <p className={`type-body-serif max-w-[62ch] text-ink-2 ${media.tagline ? 'mt-3' : ''}`}>{media.overview}</p>
      ) : media.detailed ? null : (
        <div className="grid max-w-[62ch] gap-2">
          <Skeleton shape="text" count={3} />
        </div>
      )}
    </div>
  )
}

/* ---------- Ledger ---------------------------------------------------------------- */

const dash = '—'
const list = (xs?: string[], n = 3): ReactNode => (xs && xs.length ? macronSafe(xs.slice(0, n).join(', ')) : dash)

export function DetailLedger({ media, entries }: { media: Media; entries: Entry[] }) {
  const first = entries.length ? entries.reduce((a, b) => (a.accession < b.accession ? a : b)) : undefined
  const tv = media.type === 'tv'
  const [settings] = useSettings()
  const rows: [string, ReactNode][] = tv
    ? [
        ['Created by', list(media.directors)],
        ['First aired', media.releaseDate ? formatFullDate(media.releaseDate) : media.year ? String(media.year) : dash],
        ['Seasons', media.numberOfSeasons ? String(media.numberOfSeasons) : dash],
        ['Episodes', media.numberOfEpisodes ? String(media.numberOfEpisodes) : dash],
        ['Runtime', media.runtime ? `${media.runtime} min / episode` : dash],
        ['Genre', list(media.genres)],
        ['Country', list(media.countries)],
        ['Language', list(media.languages)],
        ['Status', media.status || dash],
      ]
    : [
        ['Director', list(media.directors)],
        ['Year', media.year ? String(media.year) : dash],
        ['Runtime', media.runtime ? `${media.runtime} min` : dash],
        ['Genre', list(media.genres)],
        ['Country', list(media.countries)],
        ['Language', list(media.languages)],
      ]
  // Only when it says something: a row repeating the title (or a bare dash) is noise. "Show always"
  // applies to the line under the title; the ledger still skips an identical one.
  if (shouldShowOriginal(media, settings.originals === 'hide' ? 'hide' : 'different'))
    rows.push(['Original title', <span key="original" lang={media.originalLanguage}>{media.originalTitle}</span>])
  rows.push(['Accession', first ? `No. ${pad4(first.accession)}` : 'Not yet'])
  return (
    <Ledger label={tv ? 'About this show' : 'About this film'}>
      {rows.map(([k, v]) => (
        <LedgerRow key={k} label={k}>
          {v}
        </LedgerRow>
      ))}
    </Ledger>
  )
}

/* ---------- Top cast (as end credits) --------------------------------------------- */

export function TopCast({ media }: { media: Media }) {
  if (!media.cast?.length) return null
  return (
    <section className="dt-sec" aria-labelledby="dt-cast">
      <SectionHeader id="dt-cast" label="Top cast" />
      <ul className="dt-credits">
        {media.cast.slice(0, 8).map((c) => (
          <li key={`${c.name}-${c.character}`}>
            <span className="nm">{c.name}</span>
            {c.character && <span className="ch type-caption text-muted">{c.character}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ---------- Where to watch ---------------------------------------------------------- */

const regionName = (code: string) => {
  try {
    return new Intl.DisplayNames(undefined, { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

function ProviderLogo({ name, logoPath, href }: { name: string; logoPath: string | null; href: string | null }) {
  const [failed, setFailed] = useState(false)
  const img = useImageCors()
  const src = !failed ? logoUrl(logoPath, 'w92') : null
  const inner = src ? (
    <img key={img.attempt} src={src} alt="" loading="lazy" decoding="async" crossOrigin={img.crossOrigin} onError={() => img.retry(src, () => setFailed(true))} />
  ) : (
    <span className="fallback">{name.slice(0, 2)}</span>
  )
  return href ? (
    <a className="dt-logo" href={href} target="_blank" rel="noopener noreferrer" title={name} aria-label={`${name} (opens JustWatch)`}>
      {inner}
    </a>
  ) : (
    <span className="dt-logo" role="img" aria-label={name} title={name}>
      {inner}
    </span>
  )
}

export function WhereToWatch({ media }: { media: Media }) {
  const online = useOnline()
  const reg = region()
  const q = useWatchProviders(online ? media.type : undefined, media.tmdbId, reg)
  const sections = providerSections(q.data)
  const place = regionName(reg)
  return (
    <section className="dt-sec" aria-labelledby="dt-watch">
      <SectionHeader id="dt-watch" label="Where to watch" aside={`${reg} · ${place}`} />
      {!online && !q.data ? (
        <p className="type-body mt-3 text-ink-2">Where to watch needs a connection. Everything else here works offline.</p>
      ) : q.isPending ? (
        <div className="py-4">
          <LeaderRing label="Loading where to watch" />
        </div>
      ) : q.isError ? (
        <p className="type-body mt-3 text-ink-2">Couldn't load providers right now.</p>
      ) : sections.length === 0 ? (
        <p className="type-body mt-3 text-ink-2">Not streaming, for rent or for sale in {place} right now.</p>
      ) : (
        <div className="dt-providers">
          {sections.map((s) => (
            <div key={s.kind} className="dt-prow">
              <span className="type-label text-ink-2">{s.label}</span>
              <ul className="dt-logos" aria-label={`${s.label} on`}>
                {s.providers.map((p) => (
                  <li key={p.id}>
                    <ProviderLogo name={p.name} logoPath={p.logoPath} href={q.data?.link ?? null} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <p className="type-caption mt-3 text-muted">
        Availability from{' '}
        {q.data?.link ? (
          <a href={q.data.link} target="_blank" rel="noopener noreferrer" className="underline decoration-rule-strong underline-offset-4 hover:decoration-ink">
            JustWatch
          </a>
        ) : (
          'JustWatch'
        )}
        , via TMDB.
      </p>
    </section>
  )
}

/* ---------- Your history ------------------------------------------------------------ */

function HistoryRow({ entry }: { entry: Entry }) {
  const [settings] = useSettings()
  const unit = unitLabel(entry)
  const isToday = entry.watchedOn === today()
  const excerpt = entry.review ? reviewExcerpt(entry.review, 140) : ''
  // The same filled heart as the Diary (§12.10); Rating draws it in like mode or without a rating.
  const likeGlyph = entry.liked && settings.rating !== 'like' && entry.rating != null
  const name = [
    unit || null,
    `watched ${isToday ? 'today, ' : ''}${formatFullDate(entry.watchedOn)}`,
    settings.rating === 'like' ? '' : entry.rating != null ? `rated ${ratingLabel(entry.rating, settings.rating)}` : entry.liked ? '' : 'not rated',
    entry.liked ? 'liked' : '',
    entry.rewatch ? 'rewatch' : '',
    entry.review ? (entry.spoilers ? 'has review with spoilers' : 'has review') : '',
    `accession number ${entry.accession}`,
    'edit',
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <li>
      <Link to={paths.entry(entry.id)} className="hist-row" aria-label={name}>
        <span className="dd" aria-hidden="true">
          <span className="type-day text-ink">{dayOf(entry.watchedOn)}</span>
          <span className="type-label mt-0.5 text-ink-2">{weekdayShort(entry.watchedOn)}</span>
        </span>
        <span className="tx" aria-hidden="true">
          <span className="hist-date type-title text-ink">
            {MONTHS[monthOf(entry.watchedOn)]} {yearOf(entry.watchedOn)}
            {unit && <span className="type-label ml-2 text-ink-2">{unit}</span>}
          </span>
          {excerpt ? (
            entry.spoilers ? (
              <span className="type-caption text-muted">Review hidden · contains spoilers</span>
            ) : (
              <span className="excerpt type-body-serif clamp-2 text-ink-2">{excerpt}</span>
            )
          ) : entry.tags.length ? (
            <span className="type-caption text-muted">{entry.tags.join(' · ')}</span>
          ) : null}
        </span>
        <span className="rc" aria-hidden="true">
          <Rating entry={entry} size={14} />
          {(entry.rewatch || entry.review || likeGlyph) && (
            <span className="gl">
              {likeGlyph && <Heart size={14} />}
              {entry.rewatch && <Icon name="rewatch" size={16} />}
              {entry.review && <Icon name="review" size={16} />}
            </span>
          )}
          <span className="type-caption text-muted">No. {pad4(entry.accession)}</span>
        </span>
      </Link>
    </li>
  )
}

/** Your entries for this title (newest first); each opens the entry editor. */
export function YourHistory({ entries, limit }: { entries: Entry[]; limit?: number }) {
  const [all, setAll] = useState(false)
  if (!entries.length) return null
  const shown = limit && !all ? entries.slice(0, limit) : entries
  return (
    <section className="dt-sec" aria-labelledby="dt-history">
      <SectionHeader id="dt-history" label="Your history" aside={plural(entries.length, 'entry', 'entries')} />
      <ul>
        {shown.map((e) => (
          <HistoryRow key={e.id} entry={e} />
        ))}
      </ul>
      {shown.length < entries.length && (
        <Button variant="quiet" className="mt-2" onClick={() => setAll(true)}>
          Show all {entries.length}
        </Button>
      )}
    </section>
  )
}

/* ---------- Recommendations ---------------------------------------------------------- */

export function Recommendations({ media }: { media: Media }) {
  const online = useOnline()
  const q = useRecommendations(online ? media.type : undefined, media.tmdbId)
  const recs = (q.data ?? []).slice(0, 12)
  if (!online || q.isError || (q.isSuccess && recs.length === 0)) return null
  return (
    <section className="dt-sec pb-4" aria-labelledby="dt-recs">
      <SectionHeader id="dt-recs" label="If you liked this" />
      <div className="mt-4">
        {q.isPending ? (
          <div className="flex gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="w-[104px] flex-none">
                <Skeleton shape="cover" />
              </div>
            ))}
          </div>
        ) : (
          <HScroller label="Recommendations" className="dt-recs">
            {recs.map((r) => (
              <FilmCard key={r.key} media={r} width={110} />
            ))}
          </HScroller>
        )}
      </div>
    </section>
  )
}
