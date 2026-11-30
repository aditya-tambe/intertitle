/**
 * Diary (PLAN F4, spec §12.6, Plate VI): your watches by date, newest first,
 * grouped by month under a bled display month name with sticky headers.
 *   Header `DIARY / 2026`, a year strip, in-diary search, Type / Rating / Tags filters.
 *   Rows are ui/DiaryRow ledger lines (whole row → /entry/:id; long-press logs),
 *   with swipe left → Edit / Delete (confirm, then Undo toast), swipe right →
 *   quick re-rate in the Log sheet; hover actions on desktop.
 *   Desktop (≥1120): a sticky month index on the right.
 *   Performance: rows render progressively (150, then +300 as you near the end)
 *   and month sections use content-visibility, so 5,000 entries stay smooth.
 * Filter state lives in the URL (?y=&t=&r=&tag=&q=) so Back from the editor
 * returns to the same view and scroll position.
 */
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry, type Media } from '../db/db'
import { deleteEntry, restoreEntry, useEntries } from '../db/entries'
import { useMediaMap } from '../db/media'
import { Header } from '../components/Header'
import { useLogSheet } from '../components/logSheet'
import { useSyncRuntime } from '../features/sync/store'
import { MONTHS, formatFullDate } from '../lib/dates'
import { paths } from '../lib/routes'
import { useSettings } from '../settings/settings'
import { EmptyState } from '../ui/EmptyState'
import { Skeleton } from '../ui/bits'
import { useConfirm } from '../ui/Confirm'
import { useToast } from '../ui/Toast'
import { DiaryTools } from '../features/diary/DiaryTools'
import { MonthIndex } from '../features/diary/MonthIndex'
import { SwipeRow } from '../features/diary/SwipeRow'
import { useStable } from '../features/diary/useStable'
import {
  NO_FILTER,
  defaultYear,
  diaryParams,
  diaryYears,
  filterEntries,
  groupDiary,
  inScope,
  isEmptyFilter,
  limitThrough,
  monthCountLabel,
  parseDiaryParams,
  sliceMonths,
  tagCounts,
  type DiaryFilter,
  type DiaryMonth,
  type DiaryUrlState,
  type YearScope,
} from '../features/diary/filter'
import '../features/diary/diary.css'

const INITIAL_ROWS = 150
const MORE_ROWS = 300
const SCROLL_KEY = 'intertitle.diary.scroll'
const NO_PENDING: ReadonlySet<string> = new Set()

const monthHeadingId = (key: string) => `diary-m-${key}`

interface SavedScroll {
  key: string
  y: number
  limit: number
}

function readSaved(key: string): SavedScroll | null {
  try {
    const raw = sessionStorage.getItem(SCROLL_KEY)
    const s = raw ? (JSON.parse(raw) as SavedScroll) : null
    return s && s.key === key ? s : null
  } catch {
    return null
  }
}

export function Diary() {
  const entries = useEntries()
  const [settings] = useSettings()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const navType = useNavigationType()
  const log = useLogSheet()
  const confirm = useConfirm()
  const toast = useToast()

  /* ---------- filter state (URL) ---------- */
  const url = useMemo(() => parseDiaryParams(params), [params])
  const years = useMemo(() => (entries ? diaryYears(entries) : []), [entries])
  const year: YearScope = url.year ?? defaultYear(years)
  const [query, setQuery] = useState(url.query)
  const deferredQuery = useDeferredValue(query)

  const writeUrl = useCallback(
    (next: DiaryUrlState) => setParams(diaryParams(next), { replace: true, preventScrollReset: true }),
    [setParams],
  )
  const onFilter = (patch: Partial<DiaryFilter>) => writeUrl({ ...url, query, ...patch })
  const onYear = (y: YearScope) => writeUrl({ ...url, query, year: y })
  const onClear = () => {
    setQuery('')
    writeUrl({ ...NO_FILTER, year: url.year })
  }

  // The query reaches the URL after a pause (typing never waits on the router).
  useEffect(() => {
    if (query === url.query) return
    const t = setTimeout(() => writeUrl({ ...url, query }), 300)
    return () => clearTimeout(t)
  }, [query, url, writeUrl])

  const filter = useMemo<DiaryFilter>(
    () => ({ type: url.type, rating: url.rating, tags: url.tags, query: deferredQuery }),
    [url.type, url.rating, url.tags, deferredQuery],
  )

  /* ---------- data ---------- */
  const scoped = useMemo(() => (entries ? entries.filter((e) => inScope(e, year)) : []), [entries, year])
  const keys = useMemo(() => [...new Set(scoped.map((e) => e.mediaKey))], [scoped])
  const media = useMediaMap(keys, { fetchMissing: true })
  const filtered = useMemo(() => filterEntries(scoped, media, filter), [scoped, media, filter])
  const months = useMemo(() => groupDiary(filtered), [filtered])
  const tags = useMemo(() => tagCounts(scoped), [scoped])
  const counts = useMemo(() => new Map(months.map((m) => [m.key, monthCountLabel(m.items.map((i) => i.entry))])), [months])

  // Rings only while an account is signed in: signed out, nothing is waiting to go anywhere.
  const syncOn = !!useSyncRuntime().user
  const pending = useLiveQuery(
    async () => (syncOn ? new Set((await db.outbox.where('table').equals('entries').toArray()).map((o) => o.rowKey)) : NO_PENDING),
    [syncOn],
    NO_PENDING,
  )

  /* ---------- progressive render + scroll restore ---------- */
  const [saved] = useState(() => (navType === 'POP' ? readSaved(location.key) : null)) // first render only
  const filterKey = `${year}|${url.type}|${url.rating}|${url.tags.join(',')}|${deferredQuery}`
  const [limitState, setLimitState] = useState({ key: filterKey, n: Math.max(INITIAL_ROWS, saved?.limit ?? 0) })
  const limit = limitState.key === filterKey ? limitState.n : INITIAL_ROWS
  const setLimit = useCallback((n: number) => setLimitState({ key: filterKey, n }), [filterKey])
  const visible = useMemo(() => sliceMonths(months, limit), [months, limit])

  const sentinel = useRef<HTMLDivElement>(null)
  const hasMore = visible.shown < visible.rows
  useEffect(() => {
    const el = sentinel.current
    if (!hasMore || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((list) => list.some((x) => x.isIntersecting) && setLimit(limit + MORE_ROWS), { rootMargin: '1600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, limit, setLimit])

  const scrollY = useRef(0)
  const limitRef = useRef(limit)
  useEffect(() => {
    limitRef.current = limit
  }, [limit])
  useLayoutEffect(() => {
    const onScroll = () => {
      scrollY.current = window.scrollY
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    const key = location.key
    return () => {
      window.removeEventListener('scroll', onScroll)
      try {
        sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ key, y: scrollY.current, limit: limitRef.current } satisfies SavedScroll))
      } catch {
        /* storage blocked */
      }
    }
  }, [location.key])

  const ready = entries !== undefined && media !== undefined
  const restored = useRef(false)
  useEffect(() => {
    if (!ready || restored.current) return
    restored.current = true
    if (saved && saved.y > 0) requestAnimationFrame(() => window.scrollTo(0, saved.y))
  }, [ready, saved])

  /* ---------- desktop month index: active month + jump ---------- */
  const [activeKey, setActiveKey] = useState<string | null>(null)
  useEffect(() => {
    if (!ready || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 1120px)')
    let raf = 0
    const measure = () => {
      raf = 0
      if (!mq.matches) return
      const top = 52 + 48
      let key: string | null = null
      for (const el of document.querySelectorAll<HTMLElement>('.diary-month[data-month]')) {
        if (el.getBoundingClientRect().top <= top) key = el.dataset.month ?? null
        else break
      }
      setActiveKey(key ?? document.querySelector<HTMLElement>('.diary-month[data-month]')?.dataset.month ?? null)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    mq.addEventListener?.('change', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      mq.removeEventListener?.('change', onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [ready, visible])

  const jumpTo = useRef<string | null>(null)
  const [jumpTick, setJumpTick] = useState(0)
  const onJump = useCallback(
    (key: string) => {
      const need = limitThrough(months, key)
      if (need > limit) setLimit(need)
      jumpTo.current = key
      setJumpTick((t) => t + 1)
    },
    [months, limit, setLimit],
  )
  useEffect(() => {
    const key = jumpTo.current
    if (!key) return
    const h = document.getElementById(monthHeadingId(key))
    if (!h) return
    jumpTo.current = null
    h.closest('section')?.scrollIntoView({ block: 'start' })
    h.focus({ preventScroll: true })
    setActiveKey(key)
  }, [jumpTick, visible])

  /* ---------- row actions ---------- */
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    if (!openId) return
    const onDown = (e: PointerEvent) => {
      const row = (e.target as Element | null)?.closest?.('[data-swipe-id]')
      if (!row || row.getAttribute('data-swipe-id') !== openId) setOpenId(null)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [openId])

  const onEdit = useStable((e: Entry) => navigate(paths.entry(e.id)))
  const onRelog = useStable((e: Entry) => log.open({ mediaKey: e.mediaKey, season: e.season ?? undefined, episode: e.episode ?? undefined, entryId: e.id }))
  const onDelete = useStable(async (e: Entry, title: string) => {
    const ok = await confirm({
      title: 'Delete this entry?',
      body: `${title} · ${formatFullDate(e.watchedOn)}. It leaves your diary, shelf and stats; you can undo for a few seconds.`,
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    // Focus moves to the neighbouring row, never to <body>.
    const rows = [...document.querySelectorAll<HTMLElement>('.diary-rows .dsw')]
    const i = rows.findIndex((r) => r.dataset.swipeId === e.id)
    const next = (rows[i + 1] ?? rows[i - 1])?.querySelector<HTMLElement>('.drow')
    await deleteEntry(e.id)
    setOpenId(null)
    toast.show({ text: `Deleted · ${title}`, action: { label: 'Undo', onClick: () => void restoreEntry(e.id) } })
    setTimeout(() => (next?.isConnected ? next : document.querySelector<HTMLElement>('.diary-rows .drow, .diary-searchrow input'))?.focus(), 0)
  })

  /* ---------- render ---------- */
  const label = `Diary / ${year === 'all' ? 'All' : year}`
  const rowPx = (settings.density === 'compact' ? 56 : 72) * (Number(settings.textScale) / 100)

  if (!ready)
    return (
      <>
        <Header label={label} />
        <div className="px-gutter pt-8" aria-busy="true">
          <Skeleton shape="text" className="mb-6 w-40" />
          <Skeleton shape="row" count={6} />
        </div>
      </>
    )

  if (entries.length === 0)
    return (
      <>
        <Header label={label} />
        <div className="px-gutter pt-12 pb-16">
          <EmptyState
            plate={6}
            title="The diary is waiting for its first film."
            marker="film"
            body="Log what you watch and it's entered here by date, a line in the ledger for every night."
            action={{ label: 'Log a film', onClick: () => log.open() }}
            secondary={{ label: 'Import from Letterboxd', to: paths.data }}
          />
        </div>
      </>
    )

  const narrowed = !isEmptyFilter(filter)

  return (
    <>
      <Header label={label} />
      <DiaryTools
        years={years}
        total={entries.length}
        year={year}
        onYear={onYear}
        query={query}
        onQuery={setQuery}
        filter={filter}
        onFilter={onFilter}
        tags={tags}
        ratingMode={settings.rating}
        shown={filtered.length}
        inYear={scoped.length}
        onClear={onClear}
      />

      {months.length === 0 ? (
        <div className="px-gutter pt-8 pb-16">
          {narrowed ? (
            <EmptyState
              plate={4}
              title="Nothing in the diary matches."
              marker="matches"
              body={year === 'all' ? 'Try fewer filters or another word.' : `Only ${year} is searched. Try fewer filters, or every year.`}
              action={{ label: 'Clear filters', onClick: onClear }}
              secondary={year === 'all' ? undefined : { label: 'Search every year', onClick: () => onYear('all') }}
            />
          ) : (
            <EmptyState
              plate={6}
              title={`Nothing logged in ${year}.`}
              marker={String(year)}
              action={{ label: 'Show every year', onClick: () => onYear('all') }}
            />
          )}
        </div>
      ) : (
        <div className="diary-body">
          <div className="min-w-0">
            {visible.months.map((m) => (
              <MonthSection
                key={m.key}
                month={m}
                countLabel={counts.get(m.key) ?? ''}
                est={Math.round(m.items.length * rowPx + 120)}
                media={media}
                pending={pending}
                openId={openId}
                onOpenChange={setOpenId}
                onEdit={onEdit}
                onDelete={onDelete}
                onRelog={onRelog}
              />
            ))}
            {hasMore && (
              <div ref={sentinel} className="diary-more">
                <Skeleton shape="row" count={2} className="w-full" />
                <span className="vh">More entries load as you scroll.</span>
              </div>
            )}
          </div>
          <MonthIndex months={months} active={activeKey} onJump={onJump} />
        </div>
      )}
    </>
  )
}

interface MonthSectionProps {
  month: DiaryMonth
  countLabel: string
  est: number
  media: Map<string, Media>
  pending: ReadonlySet<string>
  openId: string | null
  onOpenChange: (id: string | null) => void
  onEdit: (e: Entry) => void
  onDelete: (e: Entry, title: string) => void
  onRelog: (e: Entry) => void
}

/**
 * The bled month word (§6): it may run off the LEFT edge only. When the word
 * at the display size is wider than its line (a phone at 320px with 130% text,
 * "SEPTEMBER" in Bodoni) it steps down to fit, never clipped on the right.
 */
function BledWord({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const box = el?.parentElement
    if (!el || !box) return
    let lastW = -1
    const fit = (force = false) => {
      const avail = box.clientWidth
      if (!force && avail === lastW) return
      lastW = avail
      el.style.fontSize = ''
      const need = el.offsetWidth
      if (avail > 0 && need > avail) el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * (avail / need) * 0.98)}px`
    }
    fit(true)
    const ro = new ResizeObserver(() => fit())
    ro.observe(box)
    // Text size and edition (face) change the word's width without resizing its line.
    const mo = new MutationObserver(() => fit(true))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-text-scale', 'data-theme', 'data-type'] })
    let live = true
    document.fonts?.ready.then(() => live && fit(true)).catch(() => undefined)
    return () => {
      live = false
      ro.disconnect()
      mo.disconnect()
    }
  }, [text])
  return (
    <span ref={ref} aria-hidden="true" className="diary-mword">
      {text}
    </span>
  )
}

const MonthSection = memo(function MonthSection({ month, countLabel, est, media, pending, openId, onOpenChange, onEdit, onDelete, onRelog }: MonthSectionProps) {
  const id = monthHeadingId(month.key)
  const name = MONTHS[month.month]
  return (
    <section className="diary-month" data-month={month.key} aria-labelledby={id} style={{ containIntrinsicSize: `auto ${est}px` }}>
      <div className="diary-meta bg-page" aria-hidden="true">
        <span className="type-label text-ink-2">Diary / {month.year}</span>
        <span className="type-caption text-muted">{countLabel}</span>
      </div>
      <h2 id={id} tabIndex={-1} className="diary-mname bg-page type-display text-ink">
        <BledWord text={name} />
        <span className="vh">
          {name} {month.year}, {countLabel}
        </span>
      </h2>
      <ul className="diary-rows">
        {month.items.map(({ entry, repeatDay }) => (
          <li key={entry.id}>
            <SwipeRow
              entry={entry}
              media={media.get(entry.mediaKey)}
              repeatDay={repeatDay}
              pending={pending.has(entry.id)}
              open={openId === entry.id}
              onOpenChange={onOpenChange}
              onEdit={onEdit}
              onDelete={onDelete}
              onRelog={onRelog}
            />
          </li>
        ))}
      </ul>
    </section>
  )
})
