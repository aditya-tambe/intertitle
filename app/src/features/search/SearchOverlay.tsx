/**
 * The search overlay (mockup search.js). Mounted once by the Layout:
 *   <SearchOverlay open query onQueryChange onClose />
 * URL: /search?q=… (back closes it). The shell is the mockup's: .sx > .sx-scrim + .sx-panel > .sx-head + .sx-body,
 * input #sx-q (⌘K focuses it while open). A film link inside is pushed on top of the search, so back returns to
 * the same query and its results (the most common fix: opening the wrong amélie).
 *
 * Instant results (120ms debounce; old results stay up while the next ones load; a skeleton only the first time),
 * a ranking that finds the film you mean (rank.ts: yours, exact titles, how widely seen, "dune 2021" year hints),
 * your diary's matches first, people (yours first, then TMDB's with popularity ≥ 5) that open their films, a top
 * card only when it's earned, filters (all / films / shows / mine + decade + genre) and a zero state of recent
 * searches, moods, what's worth a look (trending but out at home, then well-loved films) and your diary. Offline (or TMDB down) it searches your own titles.
 * Keys: ↓ from the field into the results, arrows walk them, ↵ opens, ⌘↵ logs, W wants, Esc closes (Layout).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { useNavigate } from 'react-router'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useLiveQuery } from 'dexie-react-hooks'
import { alive, db, type Entry, type Media, type MediaType } from '../../db/db'
import { byNewest } from '../../db/entries'
import { cacheSummary } from '../../db/media'
import { toggleWatchlist } from '../../db/watchlist'
import { getDetails, isRateLimitError } from '../../lib/tmdb'
import { useSettledTrending } from '../../lib/settledPicks'
import { detailPathForKey } from '../../lib/routes'
import { useOnline } from '../../lib/useOnline'
import { Icon } from '../../look/Icon'
import { PosterCard } from '../../look/PosterCard'
import { useOverlay, useOverlayPresence } from '../../look/overlay'
import { announce } from '../../look/motion'
import { openMenu } from '../../look/menuStore'
import { isMac, toast } from '../../look/toastStore'
import { discoverHits, findPerson, hitToSummary, mediaToHit, multiSearch, personCredits, typedSearch, type Hit, type PersonHit } from './api'
import { DECADES, GENRES, MOODS, diaryPeople, earnsTop, genreById, localMatch, parseQuery, passes, peopleIndex, rerank, tmdbPeople, titleMatch, nrm, type ParsedQuery, type TypeFilter } from './rank'
import { DiaryRow, MoodTile, PersonRow, SkeletonGrid, SkeletonTop, TopCard, type PersonRowData } from './parts'
import { forgetSearch, rememberSearch, useRecent } from './recent'
import { takeHeldKeys } from './keys'

export interface SearchOverlayProps {
  open: boolean
  /** ?q= from the URL. */
  query: string
  /** Keep ?q= in step with the field (replace, no history entry). */
  onQueryChange: (q: string) => void
  onClose: () => void
}

export function SearchOverlay({ open, query, onQueryChange, onClose }: SearchOverlayProps) {
  const { mounted, shown } = useOverlayPresence(open)
  if (!mounted) return null
  return (
    <div className={`sx${shown ? ' open' : ''}`} id="search" role="dialog" aria-modal="true" aria-label="Search">
      <div className="sx-scrim" data-close-search="" onClick={onClose} />
      <div className="sx-panel" id="sx-panel">
        <SearchPanel open={open} query={query} onQueryChange={onQueryChange} onClose={onClose} />
      </div>
    </div>
  )
}

interface PersonFilter {
  name: string
  id: number | null
}

/* ---------------- your titles, live ---------------- */

interface Library {
  /** Live entries, newest first. */
  entries: Entry[]
  media: Map<string, Media>
  diary: Set<string>
  /** Diary + list. */
  mine: Set<string>
  listed: Set<string>
}

function useLibrary(): Library | undefined {
  return useLiveQuery(async () => {
    const entries = (await db.entries.filter(alive).toArray()).sort(byNewest)
    const list = await db.watchlist.filter(alive).toArray()
    const diary = new Set(entries.map((e) => e.mediaKey))
    const listed = new Set(list.map((w) => w.mediaKey))
    const mine = new Set([...diary, ...listed])
    const rows = await db.media.bulkGet([...mine])
    const media = new Map<string, Media>()
    rows.forEach((m) => m && media.set(m.key, m))
    return { entries, media, diary, mine, listed }
  }, [])
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

const desk = () => typeof window !== 'undefined' && window.innerWidth >= 1000 && window.matchMedia('(hover: hover) and (pointer: fine)').matches

/* ---------------- fetching ---------------- */

interface Remote {
  hits: Hit[]
  people: PersonHit[]
}

async function fetchRemote(q: ParsedQuery, type: TypeFilter, deep: boolean, person: PersonFilter | null, decadeGenre: { decade: number | null; genre: number | null }): Promise<Remote> {
  if (person) {
    const id = person.id ?? (await findPerson(person.name))?.id ?? null
    return { hits: id ? await personCredits(id) : [], people: [] }
  }
  const extra = (p: Promise<Hit[]>) => p.catch(() => [] as Hit[])
  if (q.full.length >= 2) {
    if (type === 'all') {
      const [multi, ...more] = await Promise.all([
        multiSearch(q.full),
        ...(q.year ? [extra(typedSearch('movie', q.text, q.year)), extra(typedSearch('tv', q.text, q.year))] : []),
        ...(deep ? [extra(typedSearch('movie', q.full, undefined, 2)), extra(typedSearch('tv', q.full))] : []),
      ])
      return { hits: [...multi.hits, ...more.flat()], people: multi.people }
    }
    const [first, ...more] = await Promise.all([
      typedSearch(type, q.full),
      ...(q.year ? [extra(typedSearch(type, q.text, q.year))] : []),
      ...(deep ? [extra(typedSearch(type, q.full, undefined, 2))] : []),
    ])
    return { hits: [...first, ...more.flat()], people: [] }
  }
  const t: MediaType = type === 'tv' ? 'tv' : 'movie'
  const f = { genre: genreById(decadeGenre.genre), decade: decadeGenre.decade }
  const [a, b] = await Promise.all([discoverHits(t, f, 1), extra(discoverHits(t, f, 2))])
  return { hits: [...a, ...b], people: [] }
}

/* ---------------- the panel ---------------- */

function SearchPanel({ open, query, onQueryChange, onClose }: SearchOverlayProps) {
  const navigate = useNavigate()
  const overlay = useOverlay()
  const online = useOnline()
  const lib = useLibrary()
  const recent = useRecent()

  /* ---- the field ---- */
  const [held] = useState(takeHeldKeys)
  const [text, setText] = useState(() => query + held)
  const input = useRef<HTMLInputElement>(null)
  const sent = useRef(query)
  // a new ?q= from outside (back/forward, openSearch(q)) wins over the field; our own echo doesn't
  useEffect(() => {
    if (query !== sent.current) {
      sent.current = query
      setText(query)
    }
  }, [query])
  // the URL follows the field, a beat behind the typing
  useEffect(() => {
    if (!open || text === sent.current) return
    const t = setTimeout(() => {
      sent.current = text
      onQueryChange(text)
    }, 250)
    return () => clearTimeout(t)
  }, [open, text, onQueryChange])

  // focus at once, so keys typed straight after ⌘K land in the field
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.focus({ preventScroll: true })
    // the caret goes to the end; selecting the query on open drew it as a grey block (E6)
    el.setSelectionRange(el.value.length, el.value.length)
    announce('search open. type anything. escape closes.')
    const t = setTimeout(() => {
      const panel = document.getElementById('sx-panel')
      if (panel && !panel.contains(document.activeElement)) el.focus({ preventScroll: true })
    }, 60)
    return () => clearTimeout(t)
    // once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ---- filters (fresh each opening, so it always opens on the zero state or your query) ---- */
  const [type, setType] = useState<TypeFilter>('all')
  const [diaryOnly, setDiaryOnly] = useState(false)
  const [decade, setDecade] = useState<number | null>(null)
  const [genre, setGenre] = useState<number | null>(null)
  const [person, setPerson] = useState<PersonFilter | null>(null)
  const filters = useMemo(() => ({ type, decade, genre }), [type, decade, genre])
  const filtersOn = type !== 'all' || diaryOnly || !!decade || !!genre || !!person

  /* ---- the query ---- */
  const q = useMemo(() => parseQuery(text), [text])
  const dText = useDebounced(text, 120)
  const dq = useMemo(() => parseQuery(dText), [dText])
  const deep = !!(decade || genre)
  const wantsRemote = online && !diaryOnly && (!!person || dq.full.length >= 2 || deep || (!dq.full && type !== 'all'))
  const remote = useQuery({
    queryKey: ['search-v2', person ? `p:${person.id ?? person.name}` : dq.full, person ? 'all' : type, deep && !person, person ? null : decade, person ? null : genre],
    queryFn: () => fetchRemote(dq, type, deep, person, { decade, genre }),
    enabled: wantsRemote,
    placeholderData: keepPreviousData,
    staleTime: 15 * 60_000,
    retry: (n, err) => n < 1 && !isRateLimitError(err),
  })
  const pending = q.full !== dq.full
  // judged on what is typed now (the debounced query trails it by 120ms)
  const willFetch = online && !diaryOnly && (!!person || q.full.length >= 2 || deep || (!q.full && type !== 'all'))
  const loading = willFetch && (remote.isFetching || pending)
  const zero = !q.full && !filtersOn

  // what's yours, as of this opening: wanting or logging a result mustn't reshuffle the list under your focus
  const [mineAtOpen, setMineAtOpen] = useState<Set<string> | null>(null)
  if (lib && !mineAtOpen) setMineAtOpen(lib.mine)
  const ctx = useMemo(() => ({ q, mine: mineAtOpen ?? new Set<string>() }), [q, mineAtOpen])
  const index = useMemo(() => peopleIndex(lib ? lib.media.values() : []), [lib])

  /* ---- results ---- */
  const { hits, offline } = useMemo(() => {
    const libHits = (keys: Iterable<string>) => [...keys].map((k) => lib?.media.get(k)).filter((m): m is Media => !!m)
    const withPerson = (name: string) => libHits(lib?.mine ?? []).filter((m) => m.directors?.includes(name) || m.cast?.some((c) => c.name === name))
    const localFor = (keys: Iterable<string>) => {
      const ms = libHits(keys)
      if (!q.full) return ms.map(mediaToHit)
      return ms
        .map((m) => ({ m, s: localMatch(m, q) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .map((x) => mediaToHit(x.m))
    }
    let list: Hit[]
    let off = false
    if (person) {
      const mineFirst = withPerson(person.name).map(mediaToHit)
      const theirs = !diaryOnly && online && remote.data ? remote.data.hits : []
      if (!diaryOnly && (!online || (remote.isError && !remote.data))) off = true
      list = [...mineFirst, ...theirs]
      if (diaryOnly) list = list.filter((h) => lib?.diary.has(h.key))
    } else if (diaryOnly) {
      list = localFor(lib?.diary ?? [])
    } else if (q.full.length < 2 && !deep && (q.full || type === 'all')) {
      // one letter: just your own titles until there's enough to ask TMDB
      list = q.full ? localFor(lib?.mine ?? []) : []
    } else if (!online || (remote.isError && !remote.data)) {
      off = true
      list = q.full ? rerank(localFor(lib?.mine ?? []), ctx) : localFor(lib?.mine ?? [])
    } else {
      list = remote.data?.hits ?? []
      if (q.full) list = rerank(list, ctx)
    }
    const seen = new Set<string>()
    list = list.filter((h) => (seen.has(h.key) ? false : (seen.add(h.key), true)) && passes(h, filters))
    return { hits: list.slice(0, 40), offline: off }
  }, [lib, q, ctx, person, diaryOnly, online, remote.data, remote.isError, deep, type, filters])

  const firstLoad = willFetch && !remote.data && !remote.isError
  const top = hits[0]
  const big = !person && !firstLoad && earnsTop(top, ctx)
  const rest = big ? hits.slice(1) : hits

  /* ---- from your diary: matches on the very first keystroke ---- */
  const diaryRows = useMemo(() => {
    if (!lib || !q.full || person) return []
    const n = nrm(q.text)
    const seen = new Set<string>()
    const out: { entry: Entry; media: Media }[] = []
    for (const e of lib.entries) {
      if (seen.has(e.mediaKey)) continue
      const m = lib.media.get(e.mediaKey)
      if (!m || !titleMatch(m, n)) continue
      seen.add(e.mediaKey)
      out.push({ entry: e, media: m })
      if (out.length >= 3) break
    }
    return out
  }, [lib, q, person])

  /* ---- people: yours first, then TMDB's ---- */
  const people = useMemo<PersonRowData[]>(() => {
    if (!q.full || person || diaryOnly) return []
    const theirs = type === 'all' ? tmdbPeople(remote.data?.people ?? [], q.full, 3) : []
    const diaryKeys = lib?.diary ?? new Set<string>()
    const rows: PersonRowData[] = diaryPeople(index, q.full).map((p) => {
      const t = theirs.find((x) => x.name === p.name)
      return {
        name: p.name,
        id: t?.id ?? null,
        profilePath: t?.profilePath ?? null,
        dirN: [...p.dir].filter((k) => diaryKeys.has(k)).length,
        castN: [...p.cast].filter((k) => diaryKeys.has(k)).length,
        listed: true,
      }
    })
    for (const t of theirs) {
      if (rows.length >= 2) break
      if (!rows.some((r) => r.name === t.name)) rows.push({ name: t.name, id: t.id, profilePath: t.profilePath, dirN: 0, castN: 0, listed: false })
    }
    return rows.slice(0, 2)
  }, [q.full, person, diaryOnly, type, remote.data, lib, index])

  /* ---- the top card's details (runtime, director, seasons) ---- */
  const topMedia = top ? lib?.media.get(top.key) : undefined
  const details = useQuery({
    queryKey: ['search-top', top?.key],
    queryFn: () => getDetails(top!.type, top!.tmdbId),
    enabled: big && online && !!top && !topMedia?.detailed,
    staleTime: 60 * 60_000,
    retry: false,
  })
  const topDetails = topMedia?.detailed ? topMedia : (details.data ?? topMedia)
  const topMine = useMemo(() => (top && lib ? lib.entries.filter((e) => e.mediaKey === top.key) : []), [top, lib])

  /* ---- zero state ---- */
  // trending, minus films still in cinemas or not out yet
  const trending = useSettledTrending(zero && online)
  const zeroDiary = useMemo(() => {
    if (!lib) return []
    const seen = new Set<string>()
    const out: { entry: Entry; media: Media }[] = []
    for (const e of lib.entries) {
      const m = lib.media.get(e.mediaKey)
      if (!m || seen.has(e.mediaKey)) continue
      seen.add(e.mediaKey)
      out.push({ entry: e, media: m })
      if (out.length >= 4) break
    }
    return out
  }, [lib])

  /* ---- actions ---- */
  const hitFor = useCallback((key: string) => hits.find((h) => h.key === key) ?? remote.data?.hits.find((h) => h.key === key), [hits, remote.data])
  const stash = useCallback(
    (key: string) => {
      const h = hitFor(key)
      if (h && !lib?.media.has(key)) void cacheSummary(hitToSummary(h)).catch(() => undefined)
    },
    [hitFor, lib],
  )
  const remember = useCallback(() => {
    if (text.trim()) rememberSearch(text)
  }, [text])
  const openKey = useCallback(
    (key: string) => {
      remember()
      stash(key)
      navigate(detailPathForKey(key))
    },
    [remember, stash, navigate],
  )
  const logKey = useCallback(
    (key: string) => {
      remember()
      stash(key)
      overlay.openLog({ mediaKey: key })
    },
    [remember, stash, overlay],
  )
  const want = useCallback(
    async (key: string) => {
      stash(key)
      const title = (hitFor(key)?.title ?? lib?.media.get(key)?.title ?? 'that').toLowerCase()
      const added = await toggleWatchlist(key)
      toast(`${added ? '+' : '−'} want: ${title}`, {
        undo: () => void toggleWatchlist(key),
        speak: `${added ? 'added' : 'removed'} ${title} ${added ? 'to' : 'from'} your list`,
      })
    },
    [stash, hitFor, lib],
  )

  // ↵ before the results caught up: act once they arrive
  const pendingEnter = useRef<null | 'open' | 'log'>(null)
  const firstKey = top?.key ?? diaryRows[0]?.entry.mediaKey
  useEffect(() => {
    if (!pendingEnter.current || loading || pending) return
    const how = pendingEnter.current
    pendingEnter.current = null
    if (!firstKey) return
    if (how === 'log') logKey(firstKey)
    else openKey(firstKey)
  }, [loading, pending, firstKey, logKey, openKey])

  /* ---- keyboard ---- */
  const body = useRef<HTMLDivElement>(null)
  const focusables = () => {
    const b = body.current
    if (!b || zero) return { list: [] as HTMLElement[], gridStart: 0 }
    const pre = [...b.querySelectorAll<HTMLElement>('#sx-diary .drow, #sx-person .sx-person, #sx-top .stc-link')]
    const grid = [...b.querySelectorAll<HTMLElement>('#sx-grid .pc')]
    return { list: [...pre, ...grid], gridStart: pre.length }
  }
  const onInputKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      const f = focusables().list[0]
      if (f) {
        e.preventDefault()
        f.focus()
      }
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (e.nativeEvent.isComposing) return
      const how = e.metaKey || e.ctrlKey ? 'log' : 'open'
      if (loading || pending) {
        pendingEnter.current = how
        return
      }
      if (!firstKey) return
      if (how === 'log') logKey(firstKey)
      else openKey(firstKey)
    }
  }
  const onBodyKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const { list, gridStart } = focusables()
    const active = document.activeElement as HTMLElement | null
    const i = active ? list.indexOf(active) : -1
    if (i < 0) return
    const key = active?.dataset.key ?? active?.closest<HTMLElement>('[data-key]')?.dataset.key
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && key) {
      e.preventDefault()
      logKey(key)
      return
    }
    if (e.code === 'KeyW' && !e.metaKey && !e.ctrlKey && !e.altKey && key) {
      e.preventDefault()
      void want(key)
      return
    }
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
    const gridEl = body.current?.querySelector('#sx-grid')
    const cols = gridEl ? getComputedStyle(gridEl).gridTemplateColumns.split(' ').filter(Boolean).length || 3 : 3
    let j = i
    const inGrid = i >= gridStart
    if (e.key === 'ArrowRight') j = inGrid ? i + 1 : i
    if (e.key === 'ArrowLeft') j = inGrid ? i - 1 : i
    if (e.key === 'ArrowDown') j = inGrid ? i + cols : i + 1
    if (e.key === 'ArrowUp') j = !inGrid ? i - 1 : i - gridStart < cols ? gridStart - 1 : i - cols
    e.preventDefault()
    if (j < 0) {
      input.current?.focus()
      return
    }
    if (j < gridStart && inGrid && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) j = i
    list[Math.min(j, list.length - 1)]?.focus()
  }

  // links inside: the film page goes on top of search in history (back reopens it); remember what was searched
  const onLinkCapture = (e: ReactMouseEvent) => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href^="/film/"], a[href^="/show/"]') : null
    if (!a) return
    remember()
    const key = a.dataset.key ?? a.closest<HTMLElement>('[data-key]')?.dataset.key
    if (key) stash(key)
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return
    e.preventDefault()
    navigate(new URL(a.href).pathname)
  }

  /* ---- chips ---- */
  const chipRows = useRef<(HTMLDivElement | null)[]>([])
  const rowCue = (row: HTMLDivElement | null) => {
    if (!row) return
    const over = row.scrollWidth > row.clientWidth + 2
    row.classList.toggle('over', over)
    row.classList.toggle('at-end', !over || row.scrollLeft + row.clientWidth >= row.scrollWidth - 4)
  }
  useEffect(() => {
    const all = () => chipRows.current.forEach(rowCue)
    all()
    window.addEventListener('resize', all)
    return () => window.removeEventListener('resize', all)
  }, [])

  const pickMenu = (f: 'decade' | 'genre', at: HTMLElement) => {
    const items =
      f === 'decade'
        ? DECADES.map((d) => ({ label: `${String(d).slice(2)}s`, checked: decade === d, run: () => setDecade(decade === d ? null : d) }))
        : GENRES.map((g) => ({ label: g.label, checked: genre === g.id, run: () => setGenre(genre === g.id ? null : g.id) }))
    openMenu(items, { at, title: f === 'decade' ? 'which decade?' : 'what kind?' })
  }
  const stickers: [string, string, () => void][] = []
  if (person) stickers.push(['person', person.name.split(' ').pop()!.toLowerCase(), () => setPerson(null)])
  if (decade) stickers.push(['decade', `${String(decade).slice(2)}s`, () => setDecade(null)])
  if (genre) stickers.push(['genre', genreById(genre)?.label ?? 'genre', () => setGenre(null)])

  const pickPerson = (p: PersonRowData) => {
    setPerson({ name: p.name, id: p.id })
    announce(`showing films with ${p.name}`)
  }

  /* ---- words ---- */
  const n = hits.length
  const note = offline ? (online ? ' · tmdb isn’t answering, so just your diary and list' : ' · offline, so just your diary and list') : ''
  const hint = desk() ? ` · ↵ open · ${isMac ? '⌘↵' : 'ctrl ↵'} log · W want` : ''
  const status = zero ? '' : loading ? '' : n ? `${n} results${q.full ? ` for ${q.full}` : ''}${person ? ` with ${person.name}` : ''}.${top ? ` top result ${top.title}.` : ''}` : `no results for ${q.full || 'these filters'}`

  return (
    <>
      <div className="sx-head light">
        <div className="sx-bar">
          <label className="field sx-field">
            <span className="sr-only">Search films, shows and people</span>
            <Icon name="search" />
            <input
              ref={input}
              id="sx-q"
              type="search"
              placeholder="search anything…"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              aria-controls="sx-res"
              aria-describedby="sx-status"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                if (person) setPerson(null)
              }}
              onKeyDown={onInputKey}
            />
            <button
              className="clear"
              type="button"
              aria-label="Clear search"
              hidden={!text}
              onClick={() => {
                setText('')
                setPerson(null)
                input.current?.focus()
              }}
            >
              <Icon name="x" />
            </button>
          </label>
          <button className="ibtn sx-close" type="button" data-close-search="" aria-label="Close search (esc)" onClick={onClose}>
            <Icon name="x" />
            <span className="sx-done" aria-hidden="true">
              done
            </span>
          </button>
        </div>
        <div className="sx-rows">
          <div className="chips sx-chips sx-row" role="toolbar" aria-label="Show" ref={(el) => void (chipRows.current[0] = el)} onScroll={(e) => rowCue(e.currentTarget)}>
            {(
              [
                ['all', 'all'],
                ['movie', 'films'],
                ['tv', 'shows'],
              ] as const
            ).map(([v, label]) => (
              <button key={v} className="chip" type="button" data-f="type" data-v={v} aria-pressed={type === v} onClick={() => setType(v)}>
                {label}
              </button>
            ))}
            <button className="chip" type="button" data-f="diary" aria-pressed={diaryOnly} aria-label="On my diary" onClick={() => setDiaryOnly((x) => !x)}>
              mine
            </button>
          </div>
          <div className="chips sx-chips sx-row" role="toolbar" aria-label="Narrow it down" ref={(el) => void (chipRows.current[1] = el)} onScroll={(e) => rowCue(e.currentTarget)}>
            <button className="chip" type="button" data-menu-f="decade" aria-haspopup="menu" aria-pressed={!!decade} onClick={(e) => pickMenu('decade', e.currentTarget)}>
              {decade ? `${String(decade).slice(2)}s` : 'decade'} <span aria-hidden="true">▾</span>
            </button>
            <button className="chip" type="button" data-menu-f="genre" aria-haspopup="menu" aria-pressed={!!genre} onClick={(e) => pickMenu('genre', e.currentTarget)}>
              {genre ? (genreById(genre)?.label ?? 'genre') : 'genre'} <span aria-hidden="true">▾</span>
            </button>
          </div>
        </div>
        <div className={`sx-load${loading ? ' on' : ''}`} aria-hidden="true">
          <i />
        </div>
      </div>
      <div className="sx-body" id="sx-res" ref={body} onClickCapture={onLinkCapture} onKeyDown={onBodyKey}>
        {zero ? (
          <div className="sx-zero" id="sx-zero">
            {recent.length ? (
              <section className="sx-sec">
                <h3 className="kick">recent</h3>
                <div className="chips sx-recent">
                  {recent.map((r) => (
                    <span className="chip rchip" key={r}>
                      <button
                        type="button"
                        className="rq"
                        data-q={r}
                        onClick={() => {
                          setText(r)
                          input.current?.focus()
                        }}
                      >
                        {r}
                      </button>
                      <button type="button" className="rx" data-rm={r} aria-label={`Forget ${r}`} onClick={() => forgetSearch(r)}>
                        <span aria-hidden="true">×</span>
                      </button>
                    </span>
                  ))}
                </div>
              </section>
            ) : null}
            <section className="sx-sec">
              <h3 className="disp h3">in the mood to…</h3>
              <div className="moods">
                {MOODS.map((m, i) => (
                  <MoodTile key={m.word} mood={m} i={i} onPick={(g) => setGenre(g)} />
                ))}
              </div>
            </section>
            {trending.data?.length ? (
              <section className="sx-sec">
                <h3 className="disp h3">worth a look.</h3>
                <div className="car">
                  <div className="car-track" id="sx-trend" role="list" aria-label="Worth a look">
                    {trending.data
                      .slice(0, 14)
                      .map((t) => (
                        <div role="listitem" key={t.key}>
                          <PosterCard mediaKey={t.key} title={t.title} year={t.year} posterPath={t.posterPath} sub={t.year ? String(t.year) : ''} />
                        </div>
                      ))}
                  </div>
                </div>
              </section>
            ) : null}
            {zeroDiary.length ? (
              <section className="sx-sec">
                <h3 className="disp h3">from your diary.</h3>
                <div className="sx-dlist">
                  {zeroDiary.map((r) => (
                    <DiaryRow key={r.entry.mediaKey} entry={r.entry} media={r.media} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        ) : (
          <div className={`sx-results${loading && !firstLoad ? ' stale' : ''}`} id="sx-results">
            <div className="sx-diary" id="sx-diary">
              {diaryRows.length ? (
                <>
                  <h3 className="kick">from your diary</h3>
                  {diaryRows.map((r) => (
                    <DiaryRow key={r.entry.mediaKey} entry={r.entry} media={r.media} />
                  ))}
                </>
              ) : null}
            </div>
            <div className="sx-person-w" id="sx-person">
              {people.map((p) => (
                <PersonRow key={p.name} p={p} onPick={pickPerson} />
              ))}
            </div>
            <div id="sx-top">
              {firstLoad ? (
                <SkeletonTop />
              ) : big && top ? (
                <TopCard key={top.key} hit={top} details={topDetails} mine={topMine} onLog={() => logKey(top.key)} />
              ) : !n && !loading ? (
                <div className="sx-empty">
                  <p className="disp h3">nothing.</p>
                  <p className="cap">
                    {offline
                      ? `nothing in your diary or list by that name${online ? '' : '. the rest of the catalogue is back when you’re online'}.`
                      : `not even a straight-to-dvd sequel. try another spelling${filtersOn ? ', or loosen a filter' : ''}?`}
                  </p>
                </div>
              ) : null}
            </div>
            <div className="sx-countrow">
              <span className="sx-stks" id="sx-stks">
                {stickers.map(([f, label, off]) => (
                  <button
                    key={f}
                    className="sx-stk"
                    type="button"
                    data-unf={f}
                    aria-label={`Remove filter: ${label}`}
                    onClick={() => {
                      off()
                      input.current?.focus({ preventScroll: true })
                    }}
                  >
                    {label} <span aria-hidden="true">×</span>
                  </button>
                ))}
              </span>
              <p className="meta sx-count" id="sx-count">
                {n && !firstLoad ? `${n} ${n === 1 ? 'match' : 'matches'}${note}${hint}` : offline ? note.replace(/^ · /, '') : ''}
              </p>
            </div>
            <div className="pgrid sx-grid" id="sx-grid" role="list">
              {firstLoad ? (
                <SkeletonGrid />
              ) : (
                rest.map((h) => (
                  <div role="listitem" data-key={h.key} key={h.key}>
                    <PosterCard mediaKey={h.key} title={h.title} year={h.year} posterPath={h.posterPath} sub={h.year ? String(h.year) : ''} flag={h.type === 'tv' ? 'series' : ''} />
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
      <p className="sr-only" id="sx-status" aria-live="polite">
        {status}
      </p>
    </>
  )
}
