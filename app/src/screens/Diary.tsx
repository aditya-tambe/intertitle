/**
 * Diary (mockup e-app/js/diary.js, calm copy from f-calm): a printed calendar. Giant month names, giant day
 * numerals biting the poster, 5★ nights as feature rows, perforations between months.
 * Swipe a row right to love it, left for edit / delete (⋯ does the same from the keyboard).
 * ?uid=<entry id> scrolls to that entry, flashes it and focuses its title. Filters (?t= ?r= ?tag= ?q=) use the v1
 * filter logic. Big diaries: months render as you approach them (and .dmonth is content-visibility: auto).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Topbar } from '../components/Topbar'
import type { Entry } from '../db/db'
import { deleteEntry, restoreEntry, updateEntry, useEntries } from '../db/entries'
import { useMediaMap } from '../db/media'
import { detailPathForKey } from '../lib/routes'
import { plural } from '../features/stats/year'
import { backdropUrl, posterUrl } from '../lib/tmdb'
import { useSettings } from '../settings/settings'
import { useOverlay } from '../look/overlay'
import { Giant, HeroArt } from '../look/type'
import { openMenu, type MenuItem } from '../look/menuStore'
import { animOK, announce, boing, collapseOut, haptic } from '../look/motion'
import { fitBatch } from '../look/fit'
import { shareTitle } from '../look/share'
import { toast } from '../look/toastStore'
import {
  diaryParams,
  filterEntries,
  groupDiary,
  isEmptyFilter,
  parseDiaryParams,
  ratingOptions,
  tagCounts,
  type DiaryFilter,
  type RatingFilter,
  type TypeFilter,
} from '../features/diary/filter'
import { useStable } from '../features/diary/useStable'
import { DiaryMonth, featureSet, monthName, monthSig, type MonthData } from '../features/diary/DiaryMonth'
import { useSwipeRows } from '../features/diary/useSwipeRows'
import '../features/diary/diary.css'

const FIRST = 6
const BATCH = 4

function useWide(q = '(min-width: 1000px)') {
  const [on, setOn] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches)
  useEffect(() => {
    const mq = matchMedia(q)
    const f = () => setOn(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [q])
  return on
}

const TYPE_LABEL: Record<TypeFilter, string> = { all: 'all', movie: 'films', tv: 'shows' }

/**
 * The month index under the head. Up to 18 months: one chip per month (the mockup). Bigger diaries: the newest
 * year's months, then one chip per older year (it jumps to that year's latest month), so an imported archive
 * doesn't print a wall of a hundred chips.
 */
function monthIndex(months: MonthData[], thisYear: number) {
  const chip = (g: MonthData) => ({
    id: g.key,
    key: g.key,
    label: `${monthName(g.month).slice(0, 3)}${g.year !== thisYear ? ` ’${String(g.year).slice(2)}` : ''}`,
    n: g.entries.length,
    aria: `${monthName(g.month)} ${g.year}, ${plural(g.entries.length, 'entry', 'entries')}`,
  })
  if (months.length <= 18) return months.map(chip)
  const newest = months[0].year
  const out = months.filter((g) => g.year === newest).map(chip)
  const years = new Map<number, { key: string; n: number }>()
  for (const g of months) {
    if (g.year === newest) continue
    const y = years.get(g.year)
    if (y) y.n += g.entries.length
    else years.set(g.year, { key: g.key, n: g.entries.length })
  }
  for (const [y, v] of years) out.push({ id: `y${y}`, key: v.key, label: String(y), n: v.n, aria: `${y}, ${plural(v.n, 'entry', 'entries')}` })
  return out
}

export function Diary() {
  const entries = useEntries()
  const keys = useMemo(() => (entries ? [...new Set(entries.map((e) => e.mediaKey))] : []), [entries])
  const media = useMediaMap(keys, { fetchMissing: true })
  const [params, setParams] = useSearchParams()
  const [settings] = useSettings()
  const overlay = useOverlay()
  const navigate = useNavigate()
  const wide = useWide()
  const thisYear = new Date().getFullYear()
  const rootRef = useRef<HTMLDivElement>(null)

  /* ---------- filters (URL state) ---------- */
  const filter: DiaryFilter = useMemo(() => {
    const p = parseDiaryParams(params)
    return { type: p.type, rating: p.rating, tags: p.tags, query: p.query }
  }, [params])
  const setFilter = useCallback(
    (f: DiaryFilter) => {
      const next = diaryParams({ ...f })
      setParams(next, { replace: true, preventScrollReset: true })
    },
    [setParams],
  )
  const [q, setQ] = useState(filter.query)
  useEffect(() => setQ(filter.query), [filter.query])

  const filtered = useMemo(() => (entries ? filterEntries(entries, media, filter) : undefined), [entries, media, filter])
  const months: MonthData[] = useMemo(
    () => (filtered ? groupDiary(filtered).map((g) => ({ key: g.key, year: g.year, month: g.month, entries: g.items.map((i) => i.entry) })) : []),
    [filtered],
  )
  const feats = useMemo(() => featureSet(filtered ?? [], media), [filtered, media])

  /* ---------- progressive months ---------- */
  const [shown, setShown] = useState(FIRST)
  const sentinel = useRef<HTMLDivElement>(null)
  const more = months.length > shown
  useEffect(() => {
    const el = sentinel.current
    if (!el || !more || typeof IntersectionObserver === 'undefined') return
    const main = document.getElementById('main')
    const io = new IntersectionObserver((rs) => rs.some((r) => r.isIntersecting) && setShown((s) => s + BATCH), { root: main, rootMargin: '1600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [more, shown])
  // keep long-list giants fitted as months arrive (Giant lazy queues them too; this catches font swaps)
  useLayoutEffect(() => {
    const root = rootRef.current
    if (root) fitBatch(root)
  }, [shown, wide])

  /* ---------- jumps + deep link ---------- */
  const pendingScroll = useRef<{ id: string; uid?: string } | null>(null)
  const ensureMonth = (key: string) => {
    const i = months.findIndex((g) => g.key === key)
    if (i >= 0 && i >= shown) setShown(i + 1)
  }
  const jump = useStable((target: string) => {
    const key = target.replace(/^m-/, '')
    ensureMonth(key)
    pendingScroll.current = { id: target }
    setTick((t) => t + 1)
  })
  const [tick, setTick] = useState(0)
  const uid = params.get('uid')
  useEffect(() => {
    if (!uid || !entries) return
    const e = entries.find((x) => x.id === uid)
    if (!e) {
      const next = new URLSearchParams(params)
      next.delete('uid')
      setParams(next, { replace: true, preventScrollReset: true })
      return
    }
    if (filtered && !filtered.some((x) => x.id === uid)) {
      setParams({ uid }, { replace: true, preventScrollReset: true }) // the filter hid it: show everything
      return
    }
    ensureMonth(e.watchedOn.slice(0, 7))
    pendingScroll.current = { id: `m-${e.watchedOn.slice(0, 7)}`, uid }
    setTick((t) => t + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, entries === undefined, filtered === undefined])

  useEffect(() => {
    const p = pendingScroll.current
    if (!p) return
    // a timeout, not rAF: runs after the Layout restores scroll and focus, and still runs in a hidden tab
    const t = setTimeout(() => {
      const root = rootRef.current
      const main = document.getElementById('main')
      if (!root || !main) return
      const li = p.uid ? root.querySelector<HTMLElement>(`.swipe-row[data-uid="${CSS.escape(p.uid)}"]`) : null
      const target = li ?? document.getElementById(p.id)
      if (!target) return
      pendingScroll.current = null
      const smooth = animOK()
      const y = () => main.scrollTop + target.getBoundingClientRect().top - main.getBoundingClientRect().top - (li ? main.clientHeight * 0.3 : 8)
      main.scrollTo({ top: y(), behavior: smooth ? 'smooth' : 'auto' })
      // months off-screen are estimated sizes until they render: settle once the scroll lands
      setTimeout(() => {
        const ty = y()
        if (Math.abs(ty - main.scrollTop) > 40) main.scrollTo({ top: ty, behavior: 'auto' })
      }, smooth ? 650 : 40)
      if (li) {
        const top = li.querySelector<HTMLElement>('.sr-top')
        if (top && smooth && top.animate) {
          const pop = getComputedStyle(li).getPropertyValue('--pop').trim() || '#F0642F'
          const bg = getComputedStyle(top).backgroundColor
          top.animate([{ backgroundColor: pop }, { backgroundColor: bg }], { duration: 900, easing: 'ease-out', delay: 350, fill: 'backwards' })
        }
        li.querySelector<HTMLElement>('a.dtitle')?.focus({ preventScroll: true })
        const next = new URLSearchParams(window.location.search)
        next.delete('uid')
        setParams(next, { replace: true, preventScrollReset: true })
      } else {
        target.querySelector<HTMLElement>('.giant')?.focus({ preventScroll: true })
      }
    }, 40)
    return () => clearTimeout(t)
  }, [tick, shown, setParams])

  /* ---------- row actions ---------- */
  const titleOf = (e: Entry) => media?.get(e.mediaKey)?.title ?? 'that entry'
  const find = (id: string) => entries?.find((x) => x.id === id)
  const like = useStable((id: string, li: HTMLElement) => {
    const e = find(id)
    if (!e) return
    haptic([8, 30, 8])
    const liked = !e.liked
    void updateEntry(id, { liked }).then(() => setTimeout(() => boing(li.querySelector('.dmeta .lk') ?? li.querySelector('.dmeta')), 40))
    announce(`${liked ? 'loved' : 'unloved'} ${titleOf(e).toLowerCase()}`)
  })
  const edit = useStable((id: string) => overlay.openLog({ entryId: id }))
  const del = useStable((id: string, li: HTMLElement) => {
    const e = find(id)
    if (!e) return
    const t = titleOf(e).toLowerCase()
    const go = () => {
      void deleteEntry(id)
      toast(`deleted ${t}.`, { undo: () => void restoreEntry(id) })
    }
    const top = li.querySelector<HTMLElement>('.sr-top')
    if (animOK() && top?.animate) {
      top.animate([{ transform: getComputedStyle(top).transform }, { transform: 'translateX(-60%) rotate(-3deg)', opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' })
      setTimeout(() => void collapseOut(li, { remove: false, ms: 240 }).then(go), 220)
    } else go()
  })
  const menu = useStable((id: string, anchor: HTMLElement) => {
    const e = find(id)
    if (!e) return
    const li = anchor.closest<HTMLElement>('.swipe-row')
    openMenu(
      [
        { label: e.liked ? 'unlove' : 'love it', icon: 'heart', run: () => li && like(id, li) },
        { label: 'edit entry', icon: 'pencil', run: () => edit(id) },
        { label: e.mediaKey.startsWith('tv:') ? 'show page' : 'film page', icon: 'arrow', run: () => navigate(detailPathForKey(e.mediaKey)) },
        { label: 'share', icon: 'share', run: () => void shareTitle(e.mediaKey, titleOf(e)) },
        { label: 'delete', icon: 'trash', run: () => li && del(id, li) },
      ],
      { at: anchor, title: titleOf(e) },
    )
  })
  const handlers = useMemo(() => ({ like, edit, del, menu, jump }), [like, edit, del, menu, jump])
  useSwipeRows(rootRef, handlers)

  /* ---------- filter menu ---------- */
  const ratingOpts = useMemo(() => ratingOptions(settings.rating), [settings.rating])
  const tags = useMemo(() => tagCounts(entries ?? []).slice(0, 10), [entries])
  const ratingWord = (r: RatingFilter) => {
    if (r === 'any') return 'any rating'
    if (r === 'liked') return 'loved'
    if (r === 'notliked') return 'not loved'
    if (r === 'unrated') return 'unrated'
    const o = ratingOpts.find((x) => x.value === r)
    return settings.rating === 'stars' ? `${'★'.repeat(Number(r.slice(1)))}` : (o?.label ?? r)
  }
  const filterLabel = [TYPE_LABEL[filter.type], ratingWord(filter.rating), ...filter.tags.map((t) => `#${t}`)].join(' · ')
  const openFilter = (anchor: HTMLElement) => {
    const pick = (f: Partial<DiaryFilter>) => () => setFilter({ ...filter, ...f })
    const check = (on: boolean) => (on ? ' ✓' : '')
    const items: MenuItem[] = [
      { section: 'show' },
      ...(['all', 'movie', 'tv'] as TypeFilter[]).map((t) => ({ label: `${TYPE_LABEL[t]}${check(filter.type === t)}`, run: pick({ type: t }) })),
      { section: 'rating' },
      ...ratingOpts.map((o) => ({ label: `${ratingWord(o.value)}${check(filter.rating === o.value)}`, run: pick({ rating: o.value }) })),
      ...(settings.rating !== 'like' ? [{ label: `loved${check(filter.rating === 'liked')}`, run: pick({ rating: 'liked' }) }] : []),
    ]
    if (tags.length) {
      items.push({ section: 'tags' })
      for (const { tag, count } of tags) {
        const on = filter.tags.includes(tag)
        items.push({ label: `#${tag} (${count})${check(on)}`, run: pick({ tags: on ? filter.tags.filter((x) => x !== tag) : [...filter.tags, tag] }) })
      }
    }
    if (!isEmptyFilter(filter)) items.push({ label: 'clear filters', icon: 'x', run: () => setFilter({ type: 'all', rating: 'any', tags: [], query: '' }) })
    openMenu(items, { at: anchor, title: 'filter' })
  }
  const qTimer = useRef(0)
  const onQuery = (v: string) => {
    setQ(v)
    clearTimeout(qTimer.current)
    qTimer.current = window.setTimeout(() => setFilter({ ...filter, query: v }), 160)
  }

  /* ---------- hero ---------- */
  const all = entries ?? []
  const lead = useMemo(() => {
    if (!entries || !media) return null
    const e = entries.find((x) => media.get(x.mediaKey)?.backdropPath) ?? entries.find((x) => media.get(x.mediaKey)?.posterPath)
    const m = e ? media.get(e.mediaKey) : undefined
    return m ? (m.backdropPath ? backdropUrl(m.backdropPath, 'w1280') : posterUrl(m.posterPath, 'w780')) : null
  }, [entries, media])
  const rewatches = all.filter((e) => e.rewatch).length
  const fives = all.filter((e) => e.rating === 10).length
  const quip = all.length
    ? fives
      ? `${plural(all.length, 'entry', 'entries')}. ${plural(rewatches, 'rewatch', 'rewatches')}. ${fives} five-star${fives === 1 ? '' : 's'}.`
      : `${plural(all.length, 'entry', 'entries')}. no five-stars yet.`
    : 'nothing logged. the night is young.'
  const filtering = !isEmptyFilter(filter)
  const index = useMemo(() => monthIndex(months, thisYear), [months, thisYear])
  const sigs = months.slice(0, shown).map((g) => monthSig(g, feats, media))

  return (
    <div className="page" ref={rootRef}>
      <section className={`blk light diary-head${lead ? ' has-art' : ''}`}>
        <Topbar />
        <Giant text="diary." fit={0.97} max={300} className={`over knock${lead ? ' has-art' : ''}`}>
          {lead ? <HeroArt src={lead} shape="arch" bleed="right" tilt={-3} w="58%" wD="46%" shapeClass /> : null}
        </Giant>
        {entries ? (
          <p className="cap rise d-quip" style={{ ['--i' as string]: 1 }}>
            {quip}
          </p>
        ) : null}
        {all.length ? (
          <div className="d-tools rise" style={{ ['--i' as string]: 2 }}>
            <label className="d-find">
              <span className="sr-only">Find in your diary</span>
              <input type="search" value={q} placeholder="find in your diary" onChange={(e) => onQuery(e.target.value)} enterKeyHint="search" />
            </label>
            <button className="sticker stk d-filt" type="button" aria-haspopup="menu" aria-label={`Filter: ${filterLabel}`} onClick={(e) => openFilter(e.currentTarget)}>
              {filterLabel} ▾
            </button>
          </div>
        ) : null}
        {months.length ? (
          <nav className="chips rise" style={{ ['--i' as string]: 3 }} aria-label="Jump to month">
            {index.map((c) => (
              <a className="chip" href={`#m-${c.key}`} data-jump={`m-${c.key}`} key={c.id} aria-label={c.aria}>
                {c.label} <b>{c.n}</b>
              </a>
            ))}
          </nav>
        ) : null}
        {filtering && filtered ? (
          <p className="meta d-count" aria-live="polite">
            {filtered.length} of {plural(all.length, 'entry', 'entries')}
          </p>
        ) : null}
      </section>

      {/* the rows wait for their titles and posters (a tick after the entries), so no "untitled" flashes (E10) */}
      {(media ? months.slice(0, shown) : []).map((g, i) => (
        <DiaryMonth key={g.key} g={g} index={i} feats={feats} media={media} wide={wide} thisYear={thisYear} sig={sigs[i]} />
      ))}
      {more && media ? <div ref={sentinel} className="d-more" aria-hidden="true" /> : null}

      {entries && !all.length ? (
        <section className="blk dark d-empty">
          <p className="disp h3">empty.</p>
          <p className="cap">your diary starts the first time you log something.</p>
          <p className="d-empty-act">
            <button className="btn popb" type="button" data-open-log="">
              log last night <span className="plus" aria-hidden="true">+</span>
            </button>
          </p>
        </section>
      ) : null}
      {filtering && filtered && !filtered.length ? (
        <section className="blk dark sh-nomatch d-nomatch">
          <p className="cap">nothing in the diary matches that.</p>
          <button className="btn ghost sm" type="button" onClick={() => setFilter({ type: 'all', rating: 'any', tags: [], query: '' })}>
            clear filters
          </button>
        </section>
      ) : null}
    </div>
  )
}
