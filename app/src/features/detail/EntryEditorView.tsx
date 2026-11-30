/**
 * The entry editor (/entry/:id, PLAN F3): every field of one diary entry —
 * rating, date, like, rewatch, TV unit (whole show / season / episode), tags,
 * review and spoiler flag — saved through updateEntry with a debounced
 * autosave and a "Saved" label. Delete asks first, then offers Undo.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import type { Entry, Media } from '../../db/db'
import { deleteEntry, restoreEntry, updateEntry, useAllTags, useEntry } from '../../db/entries'
import { getSeasonEpisodes, useMedia } from '../../db/media'
import { Header } from '../../components/Header'
import { formatFullDate, toLocalDate } from '../../lib/dates'
import { detailPathForKey, paths } from '../../lib/routes'
import { pad4, surname, unitLabel } from '../../lib/text'
import { useSettings } from '../../settings/settings'
import { Button } from '../../ui/Button'
import { useConfirm } from '../../ui/Confirm'
import { Cover } from '../../ui/Cover'
import { macronSafe } from '../../ui/Names'
import { DateLine } from '../../ui/DateStrip'
import { EmptyState } from '../../ui/EmptyState'
import { Icon } from '../../ui/Icon'
import { OriginalTitle } from '../../ui/OriginalTitle'
import { RatingInput } from '../../ui/RatingInput'
import { ReviewField } from '../../ui/ReviewField'
import { Segmented } from '../../ui/Segmented'
import { TagInput } from '../../ui/TagInput'
import { BoxedToggle, Toggle } from '../../ui/Toggle'
import { useToast } from '../../ui/Toast'
import { SectionHeader, Skeleton } from '../../ui/bits'
import { diffDraft, draftOf, realSeasons, scopeOf, validWatchedOn, withScope, type EntryDraft, type EntryScope } from './logic'
import './detail.css'

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Debounced autosave of a draft against the last saved values. */
function useAutosave(id: string, initial: EntryDraft) {
  const [draft, setDraft] = useState(initial)
  const [status, setStatus] = useState<SaveState>('idle')
  const draftRef = useRef(initial)
  const saved = useRef(initial)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const changes = diffDraft(saved.current, draftRef.current)
    if (Object.keys(changes).length === 0) {
      setStatus((s) => (s === 'saving' ? 'saved' : s))
      return
    }
    const snapshot = draftRef.current
    try {
      await updateEntry(id, changes)
      saved.current = { ...saved.current, ...changes }
      // Only report "Saved" when nothing changed while the write ran.
      setStatus(draftRef.current === snapshot ? 'saved' : 'saving')
    } catch {
      setStatus('error')
    }
  }, [id])

  const change = useCallback(
    (patch: Partial<EntryDraft>, delay = 250) => {
      const next = { ...draftRef.current, ...patch }
      draftRef.current = next
      setDraft(next)
      setStatus('saving')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delay)
    },
    [flush],
  )

  // Never lose an edit: flush when the page hides and when the editor unmounts.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onHide)
      void flush()
    }
  }, [flush])

  return { draft, change, flush, status }
}

function SaveLabel({ status }: { status: SaveState }) {
  return (
    <span role="status" className={`ed-saved type-label ${status === 'error' ? 'text-danger' : 'text-ink-2'}`}>
      {status === 'saving' ? (
        'Saving…'
      ) : status === 'saved' ? (
        <span className="inline-flex items-center gap-1">
          <Icon name="check" size={16} />
          Saved
        </span>
      ) : status === 'error' ? (
        <span className="inline-flex items-center gap-1">
          <Icon name="warning" size={16} />
          Not saved
        </span>
      ) : (
        <span className="text-muted">Autosaves</span>
      )}
    </span>
  )
}

/** Whole show / season / episode, with season + episode pickers (TV entries). */
function UnitPicker({ media, draft, onChange }: { media: Media | undefined; draft: EntryDraft; onChange: (patch: Partial<EntryDraft>) => void }) {
  const scope = scopeOf(draft)
  const seasons = media ? realSeasons(media) : []
  const seasonNumbers = seasons.length ? seasons.map((s) => s.number) : Array.from({ length: Math.max(draft.season ?? 1, media?.numberOfSeasons ?? 1) }, (_, i) => i + 1)
  const current = seasons.find((s) => s.number === draft.season)
  const episodes = current?.episodes?.length ? current.episodes : null
  const epCount = Math.max(current?.episodeCount ?? 0, episodes?.length ?? 0, draft.episode ?? 1)
  const key = media?.key

  useEffect(() => {
    if (scope !== 'episode' || !key || draft.season == null || episodes) return
    getSeasonEpisodes(key, draft.season).catch(() => undefined)
  }, [scope, key, draft.season, episodes])

  const setScope = (s: EntryScope) => {
    const next = withScope(draft, s, seasonNumbers[0] ?? 1)
    onChange({ season: next.season, episode: next.episode })
  }

  return (
    <div className="grid gap-4">
      <Segmented<EntryScope>
        label="What you watched"
        value={scope}
        onChange={setScope}
        options={[
          { value: 'show', label: 'Whole show' },
          { value: 'season', label: 'Season' },
          { value: 'episode', label: 'Episode' },
        ]}
      />
      {scope !== 'show' && (
        <div className="ed-pair">
          <div className="field">
            <label className="field-label" htmlFor="ed-season">
              Season
            </label>
            <select id="ed-season" value={draft.season ?? seasonNumbers[0]} onChange={(e) => onChange({ season: Number(e.target.value), episode: scope === 'episode' ? 1 : null })}>
              {seasonNumbers.map((n) => (
                <option key={n} value={n}>
                  {seasons.find((s) => s.number === n)?.name ?? `Season ${n}`}
                </option>
              ))}
            </select>
          </div>
          {scope === 'episode' && (
            <div className="field">
              <label className="field-label" htmlFor="ed-episode">
                Episode
              </label>
              <select id="ed-episode" value={draft.episode ?? 1} onChange={(e) => onChange({ episode: Number(e.target.value) })}>
                {(episodes ?? Array.from({ length: epCount }, (_, i) => ({ number: i + 1, name: '' }))).map((ep) => (
                  <option key={ep.number} value={ep.number}>
                    {ep.number}
                    {ep.name ? ` · ${ep.name}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Editor({ entry }: { entry: Entry }) {
  const [settings] = useSettings()
  const media = useMedia(entry.mediaKey)
  const suggestions = useAllTags()
  const confirm = useConfirm()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const { draft, change, flush, status } = useAutosave(entry.id, draftOf(entry))
  const tv = media?.type === 'tv' || entry.mediaKey.startsWith('tv:')
  const likeMode = settings.rating === 'like'
  const title = media?.title ?? '…'
  const unit = unitLabel(draft)
  const dir = media?.directors?.[0]
  const caption = [media?.year ? String(media.year) : '', dir ? `${tv ? '' : 'Dir. '}${surname(dir)}` : ''].filter(Boolean).join(' · ')

  const back = () => {
    if (location.key !== 'default') navigate(-1)
    else navigate(detailPathForKey(entry.mediaKey), { replace: true })
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this entry?',
      body: `No. ${pad4(entry.accession)} · ${title}${unit ? ` ${unit}` : ''}, watched ${formatFullDate(draft.watchedOn)}. You can undo right after.`,
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    await flush()
    back()
    await deleteEntry(entry.id)
    toast.show({ text: `Deleted No. ${pad4(entry.accession)}`, action: { label: 'Undo', onClick: () => void restoreEntry(entry.id) } })
  }

  return (
    <>
      <Header label={`Entry / No. ${pad4(entry.accession)}`} back asHeading={false} actions={<SaveLabel status={status} />} />
      <div className="mx-auto max-w-[560px] px-gutter pb-12 lg:max-w-none lg:px-8">
        <h1 className="vh">
          Edit entry No. {pad4(entry.accession)}, {title}
        </h1>
        <div className="ed-layout">
          <div className="ed-col">
            <section className="ed-sec">
              <Link to={detailPathForKey(entry.mediaKey)} className="ed-head" aria-label={`${title}${media?.year ? `, ${media.year}` : ''}. Open the ${tv ? 'show' : 'film'} page`}>
                <span aria-hidden="true">{media ? <Cover media={media} width={64} label={false} /> : <Skeleton shape="cover" className="w-16" />}</span>
                <span className="grid min-w-0 gap-1" aria-hidden="true">
                  <span className="ed-title type-sheet-head clamp-2 text-ink">
                    {title}
                    {unit && <span className="type-label ml-2 align-middle text-ink-2">{unit}</span>}
                  </span>
                  {media && <OriginalTitle media={media} />}
                  {caption && <span className="type-caption text-muted">{macronSafe(caption)}</span>}
                  <span className="type-caption text-muted">
                    Accessioned No. {pad4(entry.accession)} · {formatFullDate(toLocalDate(new Date(entry.createdAt)))}
                  </span>
                </span>
              </Link>
            </section>

            <section className="ed-sec" aria-labelledby="ed-rating">
              <SectionHeader id="ed-rating" label={likeMode ? 'Like' : 'Rating'} aside={!likeMode && draft.rating == null ? 'Not rated' : undefined} />
              <div className="mt-3">
                <RatingInput value={draft.rating} liked={draft.liked} onRate={(v) => change({ rating: v }, 150)} onLike={(b) => change({ liked: b }, 150)} />
              </div>
              {!likeMode && draft.rating != null && (
                <Button variant="quiet" className="mt-1" onClick={() => change({ rating: null }, 150)}>
                  Clear rating
                </Button>
              )}
            </section>

            <section className="ed-sec" aria-labelledby="ed-when">
              <SectionHeader id="ed-when" label="Watched" />
              <DateLine className="mt-1" value={draft.watchedOn} onChange={(d) => validWatchedOn(d) && change({ watchedOn: d }, 150)} />
              <div className={`ed-pair mt-3${likeMode ? ' is-single' : ''}`}>
                {!likeMode && <BoxedToggle icon="like" label="Like" pressedLabel="Liked" pressed={draft.liked} onChange={(b) => change({ liked: b }, 150)} />}
                <BoxedToggle icon="rewatch" label="Rewatch" pressedLabel="Rewatch ✓" pressed={draft.rewatch} onChange={(b) => change({ rewatch: b }, 150)} />
              </div>
            </section>

            {tv && (
              <section className="ed-sec" aria-labelledby="ed-unit">
                <SectionHeader id="ed-unit" label="Episode" aside={unit || 'Whole show'} />
                <div className="mt-3">
                  <UnitPicker media={media} draft={draft} onChange={(p) => change(p, 150)} />
                </div>
              </section>
            )}
          </div>

          <div className="ed-col">
            <section className="ed-sec" aria-labelledby="ed-words">
              <SectionHeader id="ed-words" label="Your words" />
              <div className="mt-3 grid gap-6">
                <TagInput value={draft.tags} onChange={(tags) => change({ tags }, 150)} suggestions={suggestions} />
                <ReviewField value={draft.review} onChange={(review) => change({ review }, 700)} onBlur={() => void flush()} hideLabel={false} rows={6} />
                <div className="ed-row">
                  <span className="type-label text-ink-2" aria-hidden="true">
                    Contains spoilers
                  </span>
                  <Toggle checked={draft.spoilers} onChange={(b) => change({ spoilers: b }, 150)} label="Review contains spoilers" />
                </div>
              </div>
            </section>

            <section className="ed-sec">
              <Button variant="danger" icon={<Icon name="trash" size={16} />} onClick={remove}>
                Delete entry
              </Button>
            </section>
          </div>
        </div>
      </div>
    </>
  )
}

export function EntryEditorView() {
  const { id } = useParams()
  const entry = useEntry(id)
  if (entry === undefined)
    return (
      <>
        <Header label="Entry" back />
        <div className="mx-auto grid max-w-[560px] gap-3 px-gutter pt-6" aria-busy="true">
          <span className="vh" role="status">
            Loading
          </span>
          <Skeleton shape="row" count={5} />
        </div>
      </>
    )
  if (entry === null)
    return (
      <>
        <Header label="Entry" back={paths.diary} />
        <div className="px-gutter pt-12">
          <EmptyState plate={5} title="This entry isn't in the archive." marker="archive" body="It may have been deleted, here or on another device." action={{ label: 'Open the diary', to: paths.diary }} />
        </div>
      </>
    )
  return <Editor key={entry.id} entry={entry} />
}
