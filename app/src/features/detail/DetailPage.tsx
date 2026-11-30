/**
 * The film and show pages (spec §12.7, PLAN F3). A pushed screen (no tab
 * bar): backdrop still, title block, ledger, synopsis, then the tight zone —
 * seasons (shows), your history, where to watch, top cast, recommendations.
 * Desktop (≥1120): two columns, poster and meta | body.
 * Offline: renders from Dexie when the title is cached, otherwise the
 * offline empty state.
 */
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { mediaKey, type Media, type MediaType } from '../../db/db'
import { useEntriesFor } from '../../db/entries'
import { getMedia, useMedia } from '../../db/media'
import { Header } from '../../components/Header'
import { paths } from '../../lib/routes'
import { TmdbError } from '../../lib/tmdb'
import { useOnline } from '../../lib/useOnline'
import { Button } from '../../ui/Button'
import { Cover } from '../../ui/Cover'
import { EmptyState } from '../../ui/EmptyState'
import { Icon } from '../../ui/Icon'
import { IconButton } from '../../ui/IconButton'
import { useToast } from '../../ui/Toast'
import { Skeleton } from '../../ui/bits'
import { logEpisode } from './actions'
import { indexWatches, latestEntry, nextEpisode, realSeasons } from './logic'
import { Backdrop, DetailHero, DetailLedger, Recommendations, Synopsis, TopCast, WhereToWatch, YourHistory } from './parts'
import { Seasons } from './Seasons'
import { deleteEntry } from '../../db/entries'
import { pad4 } from '../../lib/text'
import './detail.css'

type LoadError = 'offline' | 'missing' | 'failed'

/** Share the title's TMDB page (useful to anyone), or copy it. */
function useShare(media: Media | undefined) {
  const toast = useToast()
  return async () => {
    if (!media) return
    const url = `https://www.themoviedb.org/${media.type}/${media.tmdbId}`
    const title = `${media.title}${media.year ? ` (${media.year})` : ''}`
    try {
      if (navigator.share) {
        await navigator.share({ title, text: title, url })
        return
      }
      await navigator.clipboard.writeText(url)
      toast.show({ text: 'Link copied' })
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') toast.show({ text: "Couldn't share this one" })
    }
  }
}

/** Show page: one-tap "Log S1·E3" for the next episode. */
function NextEpisodeButton({ media, idx }: { media: Media; idx: ReturnType<typeof indexWatches> }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const next = nextEpisode(idx, realSeasons(media))
  if (!next) return null
  const label = `S${next.season}·E${next.episode}`
  const go = async () => {
    setBusy(true)
    try {
      const e = await logEpisode(media.key, next.season, next.episode)
      toast.show({ text: `Logged ${label} · No. ${pad4(e.accession)}`, action: { label: 'Undo', onClick: () => void deleteEntry(e.id) } })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button variant="secondary" icon={<Icon name="check" size={16} />} onClick={go} aria-disabled={busy || undefined} aria-label={`Log next episode, ${label}`}>
      Log {label}
    </Button>
  )
}

function Loading({ label }: { label: string }) {
  return (
    <>
      <Header label={label} back />
      <div className="dt-backdrop" aria-hidden="true">
        <div className="skeleton-cover !aspect-auto absolute inset-0 !rounded-none" />
      </div>
      <div className="dt-body" aria-busy="true">
        <span className="vh" role="status">
          Loading
        </span>
        <div className="grid max-w-[480px] gap-3 pt-2">
          <Skeleton shape="text" className="!h-10 w-3/4" />
          <Skeleton shape="text" className="w-1/2" />
          <Skeleton shape="row" count={4} className="mt-4" />
        </div>
      </div>
    </>
  )
}

export function DetailPage({ type }: { type: MediaType }) {
  const { tmdbId } = useParams()
  const id = Number(tmdbId)
  const valid = Number.isInteger(id) && id > 0
  const key = valid ? mediaKey(type, id) : undefined
  const media = useMedia(key)
  const entries = useEntriesFor(key)
  const online = useOnline()
  const [error, setError] = useState<{ key: string; kind: LoadError } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const share = useShare(media)
  const label = type === 'movie' ? 'Film' : 'Show'
  const idx = useMemo(() => indexWatches(entries ?? []), [entries])

  // Explicit load so a miss (offline, 404) can be told apart from "still loading".
  useEffect(() => {
    if (!key) return
    let off = false
    getMedia(key).then(
      () => !off && setError(null),
      (err: unknown) => {
        if (off) return
        const kind: LoadError = err instanceof TmdbError && err.status === 404 ? 'missing' : !navigator.onLine || (err instanceof TmdbError && err.status === 0) ? 'offline' : 'failed'
        setError({ key, kind })
      },
    )
    return () => {
      off = true
    }
  }, [key, attempt, online])

  useEffect(() => {
    if (media) document.title = `${media.title}${media.year ? ` (${media.year})` : ''} · Intertitle`
    return () => {
      document.title = 'Intertitle'
    }
  }, [media])

  if (!valid || (error && error.key === key && error.kind === 'missing' && !media))
    return (
      <>
        <Header label={label} back />
        <div className="px-gutter pt-12">
          <EmptyState plate={3} title="Not in the archive." marker="archive" body={`TMDB has no ${type === 'movie' ? 'film' : 'show'} at this address.`} action={{ label: 'Search instead', to: paths.search }} />
        </div>
      </>
    )

  if (!media) {
    if (error && error.key === key)
      return (
        <>
          <Header label={label} back />
          <div className="px-gutter pt-12">
            {error.kind === 'offline' || !online ? (
              <EmptyState
                plate={6}
                title="The projector's running; the internet isn't."
                marker="internet"
                body="This title isn't saved on this device yet. You can still log films; they'll sync later."
                action={{ label: 'Back to Today', to: paths.today }}
              />
            ) : (
              <EmptyState plate={3} title="The archive didn't answer." marker="answer" body="TMDB couldn't be reached just now." action={{ label: 'Try again', onClick: () => setAttempt((a) => a + 1) }} />
            )}
          </div>
        </>
      )
    return <Loading label={label} />
  }

  const list = entries ?? []
  const tv = media.type === 'tv'

  return (
    <div className="dt-page">
      <Header label={label} back asHeading={false} actions={<IconButton label={`Share ${media.title}`} icon="share" size={20} onClick={share} />} />
      <Backdrop media={media} />
      <div className="dt-body">
        <div className="dt-grid">
          <div className="dt-poster">
            <Cover media={media} width={240} label={false} accession={latestEntry(list)?.accession} />
          </div>
          <DetailHero media={media} entries={list} extra={tv && entries ? <NextEpisodeButton media={media} idx={idx} /> : null} />
          <div className="dt-meta">
            <DetailLedger media={media} entries={list} />
          </div>
          <div className="dt-main">
            <Synopsis media={media} />
            {tv && entries && <Seasons key={media.key} media={media} entries={list} />}
            <YourHistory entries={list} limit={tv ? 6 : undefined} />
            <WhereToWatch media={media} />
            <TopCast media={media} />
            <Recommendations media={media} />
          </div>
        </div>
      </div>
    </div>
  )
}
