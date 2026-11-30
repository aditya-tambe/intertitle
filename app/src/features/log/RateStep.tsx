/**
 * The Log sheet's rating state (spec §12.5, F1).
 *   Bar:     "Back to search" (picked from search, nothing saved) · Close.
 *   Header:  cover 64×96, title (sheet-head, 2-line clamp), original title,
 *            "1957 · Akira Kurosawa"; after saving, the stamp in its own column.
 *   TV:      the unit line (whole show / season / episode), default = next episode.
 *   Rater:   the first star tap saves (logEntry) and stamps "Accessioned · No. NNNN";
 *            Undo lives in the stamp until the sheet closes, then a 5s Undo toast.
 *   Extras:  date line (no future dates), Like + Rewatch, review (+ spoilers), tags.
 *            Before saving they're held and saved with the first tap; after, every
 *            change saves as it happens (updateEntry; the review is debounced).
 *   Footer:  "Tap a star to log" / "Saved · Close". 4s of inactivity after saving
 *            closes the sheet (touch and mouse only; see useAutoClose).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { parseMediaKey, type Entry, type Media } from '../../db/db'
import { deleteEntry, logEntry, restoreEntry, updateEntry, useAllTags, useEntriesFor } from '../../db/entries'
import { cacheSummary, useMedia } from '../../db/media'
import { isOnWatchlist, removeFromWatchlist, restoreWatchlistItem } from '../../db/watchlist'
import { summaryToMedia, type MediaSummary } from '../../lib/tmdb'
import { today, type LocalDate } from '../../lib/dates'
import { pad4 } from '../../lib/text'
import { useOnline } from '../../lib/useOnline'
import { useSettings } from '../../settings/settings'
import { BoxedToggle, Toggle } from '../../ui/Toggle'
import { Button } from '../../ui/Button'
import { Cover } from '../../ui/Cover'
import { DateLine } from '../../ui/DateStrip'
import { Icon } from '../../ui/Icon'
import { IconButton } from '../../ui/IconButton'
import { LineArrow } from '../../ui/LineArrow'
import { PersonNames } from '../../ui/Names'
import { OriginalTitle } from '../../ui/OriginalTitle'
import { RatingInput } from '../../ui/RatingInput'
import { ReviewField } from '../../ui/ReviewField'
import { Stamp } from '../../ui/Stamp'
import { TagInput } from '../../ui/TagInput'
import { useToast } from '../../ui/Toast'
import { focusQuietly, useAutoClose } from './hooks'
import { dateProblem, dateProblemText, defaultUnit, entriesForUnit, safeWatchedOn, unitFields, unitFrom, WHOLE, type DateProblem, type Unit } from './logic'
import { UnitPicker } from './UnitPicker'
import './log.css'

export interface RateStepProps {
  mediaKey: string
  /** TMDB result it was picked from (cached before logging; header fallback). */
  summary?: MediaSummary
  /** Preselected TV unit (open({season, episode}) or a "continue" suggestion). */
  initialUnit?: Unit
  /** Edit an existing entry (open({entryId})) instead of creating one. */
  entry?: Entry
  /** Picked from search: offer "Back to search" until something is saved. */
  fromSearch: boolean
  onBack: () => void
  onClose: () => void
  titleId: string
  setTall: (tall: boolean) => void
}

interface Draft {
  rating: number | null
  liked: boolean
  /** null = automatic (true when this unit was logged before). */
  rewatch: boolean | null
  watchedOn: LocalDate
  review: string
  spoilers: boolean
  tags: string[]
  /** null = automatic (TV: the next episode, once seasons are known). */
  unit: Unit | null
}

interface Saved {
  id: string | null
  accession: number | null
  /** Undone in this sheet: re-rating restores this entry (same accession). */
  undone: { id: string; accession: number } | null
  /** Saved in this sheet session (stamp animates, Undo, auto-close, close toast). */
  here: boolean
  punch: boolean
}

const NOTHING: Saved = { id: null, accession: null, undone: null, here: false, punch: false }

function fromEntry(e: Entry): Draft {
  return { rating: e.rating, liked: e.liked, rewatch: e.rewatch, watchedOn: e.watchedOn, review: e.review, spoilers: e.spoilers, tags: e.tags, unit: unitFrom(e.season, e.episode) }
}

/** "1949 · Yasujirō Ozu": names with a macron are set in the names face (spec §5.1), never Jost. */
function caption(m: Media | undefined): ReactNode {
  if (!m) return ''
  const lead = [m.year ? String(m.year) : null, m.type === 'tv' ? 'Show' : null].filter(Boolean).join(' · ')
  const who = m.directors?.slice(0, 2) ?? []
  if (!who.length) return lead
  return (
    <>
      {lead}
      {lead ? ' · ' : ''}
      <PersonNames names={who} sep=" & " />
    </>
  )
}

const vibrate = () => {
  try {
    navigator.vibrate?.(8)
  } catch {
    /* no haptics */
  }
}

export function RateStep({ mediaKey, summary, initialUnit, entry, fromSearch, onBack, onClose, titleId, setTall }: RateStepProps) {
  const [settings] = useSettings()
  const mode = settings.rating
  const toast = useToast()
  const online = useOnline()
  const cached = useMedia(mediaKey)
  const media: Media | undefined = cached ?? (summary ? summaryToMedia(summary) : undefined)
  const isTv = (media?.type ?? parseMediaKey(mediaKey)?.type) === 'tv'
  const entries = useEntriesFor(mediaKey)
  const allTags = useAllTags()

  const [d, setD] = useState<Draft>(() =>
    entry ? fromEntry(entry) : { rating: null, liked: false, rewatch: null, watchedOn: today(), review: '', spoilers: false, tags: [], unit: initialUnit ?? (isTv ? null : WHOLE) },
  )
  const dRef = useRef(d)
  const patch = useCallback((p: Partial<Draft>) => {
    dRef.current = { ...dRef.current, ...p }
    setD(dRef.current)
  }, [])

  const [s, setS] = useState<Saved>(() => (entry ? { ...NOTHING, id: entry.id, accession: entry.accession } : NOTHING))
  const sRef = useRef(s)
  const setSaved = useCallback((n: Saved) => {
    sRef.current = n
    setS(n)
  }, [])

  const [dateErr, setDateErr] = useState<DateProblem | null>(null)
  const [reviewOpen, setReviewOpen] = useState(!!entry?.review)
  const [tagsOpen, setTagsOpen] = useState(!!entry?.tags.length)
  const [announce, setAnnounce] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const reviewRef = useRef<HTMLTextAreaElement>(null)
  const tagsRef = useRef<HTMLDivElement>(null)
  const wasOnWatchlist = useRef(false)

  /* ---------- the TV unit: chosen, or the next episode once we know the seasons ---------- */
  const others = (entries ?? []).filter((e) => e.id !== s.id && e.id !== s.undone?.id)
  const autoReady = !isTv || (!!entries && !!cached?.detailed)
  const unit: Unit = d.unit ?? (isTv && autoReady && cached ? defaultUnit(cached, others) : WHOLE)
  const unitPending = isTv && d.unit == null && !autoReady && online
  const priorFor = (u: Unit) => entriesForUnit(others, u).length > 0
  const rewatch = d.rewatch ?? priorFor(unit)

  /* ---------- writes: one queue, so a quick second tap updates rather than re-logs ---------- */
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  const run = useCallback(
    (fn: () => Promise<unknown>) => {
      chain.current = chain.current.then(fn).catch(() => {
        toast.show({ text: 'Couldn’t save that. Try again.' })
      })
    },
    [toast],
  )

  /*
   * A star tap on a show while its seasons are still loading would otherwise
   * freeze "whole show". The tap is held instead and logged as soon as the next
   * episode is known (or the user picks a unit, or the sheet goes offline).
   */
  const [held, setHeld] = useState(false)

  /** Apply `p`; when saved, write it; when `create`, log it first (the star tap). */
  const persist = (p: Partial<Draft>, create: boolean) => {
    const next: Draft = { ...dRef.current, ...p }
    if (create && unitPending && next.unit == null && !sRef.current.id) {
      dRef.current = next
      setD(next)
      setHeld(true)
      setAnnounce('Finding your next episode. It saves in a moment.')
      return
    }
    if (held) setHeld(false)
    if (create && next.unit == null) next.unit = unit // freeze the automatic unit
    dRef.current = next
    setD(next)
    const u = next.unit ?? unit
    const fields = {
      ...unitFields(u),
      watchedOn: safeWatchedOn(next.watchedOn),
      rating: next.rating,
      liked: next.liked,
      rewatch: next.rewatch ?? priorFor(u),
      review: next.review,
      spoilers: next.spoilers,
      tags: next.tags,
    }
    const cur = sRef.current
    if (!cur.id && !create) return
    run(async () => {
      const now = sRef.current
      if (now.id) return updateEntry(now.id, fields)
      if (now.undone) {
        const { id, accession } = now.undone
        await updateEntry(id, { ...fields, deletedAt: null }) // restoreEntry semantics: same accession
        if (wasOnWatchlist.current) await removeFromWatchlist(mediaKey)
        setSaved({ id, accession, undone: null, here: true, punch: true })
        setAnnounce(`Accessioned · No. ${pad4(accession)}`)
        vibrate()
        return
      }
      wasOnWatchlist.current = await isOnWatchlist(mediaKey)
      if (summary) await cacheSummary(summary)
      const e = await logEntry({ mediaKey, ...fields }, { ownToast: true })
      setSaved({ id: e.id, accession: e.accession, undone: null, here: true, punch: true })
      // A persistent live region: a role=status created with its text is often not spoken.
      setAnnounce(`Accessioned · No. ${pad4(e.accession)}`)
      vibrate()
    })
  }

  const persistRef = useRef(persist)
  useEffect(() => {
    persistRef.current = persist
  })
  useEffect(() => {
    if (held && !unitPending) persistRef.current({}, true) // clears `held` as it logs
  }, [held, unitPending])

  const raterEl = () => rootRef.current?.querySelector<HTMLElement>('.rater [role="slider"], .rater button')
  const focusRater = useCallback(() => focusQuietly(raterEl()), [])

  const undo = () => {
    const cur = sRef.current
    if (!cur.id || cur.accession == null) return
    const id = cur.id
    setSaved({ id: null, accession: null, undone: { id, accession: cur.accession }, here: false, punch: false })
    patch({ rating: null, liked: mode === 'like' ? false : dRef.current.liked })
    setAnnounce(`Undone. No. ${pad4(cur.accession)} is no longer in the archive.`)
    run(async () => {
      await deleteEntry(id)
      // The log took it off the watchlist; undoing the log puts it back.
      if (wasOnWatchlist.current) await restoreWatchlistItem(mediaKey)
    })
    requestAnimationFrame(focusRater)
  }

  /* ---------- review: saved 600ms after typing stops, and on blur / close ---------- */
  const reviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flushReview = () => {
    if (!reviewTimer.current) return
    clearTimeout(reviewTimer.current)
    reviewTimer.current = null
    persist({}, false)
  }
  const onReview = (v: string) => {
    patch({ review: v })
    if (reviewTimer.current) clearTimeout(reviewTimer.current)
    reviewTimer.current = setTimeout(() => {
      reviewTimer.current = null
      persist({}, false)
    }, 600)
  }
  const flushRef = useRef(flushReview)
  useEffect(() => {
    flushRef.current = flushReview
  })

  /* ---------- focus the rater when the step appears ---------- */
  // A layout effect runs before the Sheet's focus trap, which then also lands on [data-autofocus].
  useLayoutEffect(() => {
    raterEl()?.setAttribute('data-autofocus', '')
    focusRater()
  }, [focusRater])

  useEffect(() => {
    if (reviewOpen && !entry?.review) {
      setTall(true)
      reviewRef.current?.focus({ preventScroll: false })
    }
    // only when the review row is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewOpen])
  useEffect(() => {
    if (tagsOpen && !entry?.tags.length) tagsRef.current?.querySelector('input')?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagsOpen])

  /* ---------- closing: flush the review; offer Undo for 5s in a toast ---------- */
  const toastRef = useRef(toast)
  const mediaKeyRef = useRef(mediaKey)
  useEffect(() => {
    toastRef.current = toast
    mediaKeyRef.current = mediaKey
  }, [toast, mediaKey])
  useEffect(
    () => () => {
      flushRef.current()
      const cur = sRef.current
      if (!cur.here || !cur.id || cur.accession == null) return
      const id = cur.id
      const t = toastRef.current
      // Logging a watchlisted film took it off the watchlist (F6): one toast says both, and its
      // Undo undoes both. It shows once the sheet has closed, so its Undo is reachable by keyboard.
      const wl = wasOnWatchlist.current
      const key = mediaKeyRef.current
      t.show({
        text: `Logged · No. ${pad4(cur.accession)}${wl ? ' · off the watchlist' : ''}`,
        action: {
          label: 'Undo',
          onClick: () => {
            Promise.all([deleteEntry(id), wl ? restoreWatchlistItem(key) : undefined])
              .then(() =>
                t.show({
                  text: wl ? 'Log removed · back on the watchlist' : 'Log removed',
                  action: { label: 'Redo', onClick: () => void Promise.all([restoreEntry(id), wl ? removeFromWatchlist(key) : undefined]) },
                }),
              )
              .catch(() => t.show({ text: 'Couldn’t undo that.' }))
          },
        },
      })
    },
    [],
  )

  useAutoClose(rootRef, s.here && !!s.id, onClose)

  /* ---------- render ---------- */
  const title = media?.title ?? (online ? 'Loading…' : 'This title')
  const hint = mode === 'like' ? 'Tap the heart to log' : mode === 'ten' ? 'Tap the scale to log' : 'Tap a star to log'

  return (
    <div ref={rootRef}>
      <div className="lg-bar is-rate">
        {fromSearch && !s.id ? (
          <button type="button" className="lg-back" onClick={onBack} aria-label="Back to search">
            <LineArrow length={40} back />
            <span className="type-label" aria-hidden="true">
              Search
            </span>
          </button>
        ) : (
          <span />
        )}
        <IconButton label="Close" icon="close" size={20} onClick={onClose} />
      </div>

      <div className={`lg-head${s.id && s.accession != null ? ' has-stamp' : ''}`}>
        {media ? <Cover media={media} width={64} watched={!!s.id} punchAnim={s.punch} label={false} /> : <div className="skeleton-cover w-16" aria-hidden="true" />}
        <div className="lg-tx">
          <h2 id={titleId} className="lg-title type-sheet-head clamp-2 text-ink">
            {title}
          </h2>
          {media && <OriginalTitle media={media} />}
          <p className="type-caption text-muted">{caption(media)}</p>
          {!media && !online && <p className="type-caption text-muted">Details load when you’re back online. You can still log it.</p>}
        </div>
        {s.id && s.accession != null && (
          <div className="lg-stamp">
            <Stamp accession={s.accession} date={safeWatchedOn(d.watchedOn)} onUndo={s.here ? undo : undefined} animate={s.here} />
          </div>
        )}
      </div>

      {isTv && media && <UnitPicker media={media} entries={entries ?? []} unit={unit} pending={unitPending} onChange={(u) => persist({ unit: u }, false)} />}

      <div className="sheet-divider" aria-hidden="true" />

      <RatingInput value={d.rating} liked={d.liked} onRate={(v) => persist({ rating: v }, true)} onLike={(b) => persist({ liked: b }, true)} />

      <div className="lg-extras">
        <div>
          <DateLine
            value={d.watchedOn}
            onChange={(v) => {
              const problem = dateProblem(v)
              setDateErr(problem)
              if (!problem) persist({ watchedOn: v }, false)
            }}
          />
          {dateErr && (
            <p className="lg-error type-caption" role="alert">
              <Icon name="error" size={16} />
              {dateProblemText[dateErr]}
            </p>
          )}
        </div>

        <div className={`lg-toggles${mode === 'like' ? ' is-single' : ''}`}>
          {mode !== 'like' && <BoxedToggle pressed={d.liked} onChange={(b) => persist({ liked: b }, false)} icon="like" label="Like" pressedLabel="Liked" />}
          <BoxedToggle pressed={rewatch} onChange={(b) => persist({ rewatch: b }, false)} icon="rewatch" label="Rewatch" pressedLabel="Rewatch ✓" />
        </div>

        {reviewOpen ? (
          <div className="lg-more">
            <ReviewField ref={reviewRef} value={d.review} onChange={onReview} onBlur={flushReview} />
            <div className="lg-row">
              <span className="type-label text-ink-2" aria-hidden="true">
                Contains spoilers
              </span>
              <Toggle checked={d.spoilers} onChange={(b) => persist({ spoilers: b }, false)} label="Contains spoilers" />
            </div>
          </div>
        ) : (
          <button type="button" className="writerow" onClick={() => setReviewOpen(true)}>
            <Icon name="review" size={20} />
            <span className="lg-writerow-text type-body">Write a few words…</span>
          </button>
        )}

        {tagsOpen ? (
          <div ref={tagsRef}>
            <TagInput value={d.tags} onChange={(t) => persist({ tags: t }, false)} suggestions={allTags} />
          </div>
        ) : (
          <button type="button" className="writerow" onClick={() => setTagsOpen(true)} aria-expanded={false}>
            <Icon name="list" size={20} />
            <span className="lg-writerow-text type-body">Add tags…</span>
            <Icon name="chevdown" size={16} />
          </button>
        )}
      </div>

      <p role="status" className="vh">
        {announce}
      </p>

      <div className="lg-foot">
        {s.id ? (
          <Button variant="primary" block onClick={onClose}>
            {s.here ? 'Saved · Close' : 'Done'}
          </Button>
        ) : (
          <>
            <span className="type-caption text-muted">{held ? 'Finding your next episode…' : hint}</span>
            <Button variant="quiet" onClick={() => persist({}, true)}>
              Just log it
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
