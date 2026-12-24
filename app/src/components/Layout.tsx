/**
 * The app shell (mockup index.html): the desktop rail, the .main scroller with #view, the phone tab bar, #pull,
 * the search and log overlays, and (calm) the minibar.
 *
 * Screens render under <Routes location={screen}>: the location itself, or, while an overlay URL is showing
 * (/search, /log…, /entry/:id), the screen it was opened over (router state `bg`; Today on a cold deep link).
 * Screen chunks load lazily (React.lazy) and render inside a transition, so the old page stays up until the new
 * one is ready; page moves are view transitions (look/nav.ts).
 *
 * On every new page: giants fitted, scroll restored per route (film pages pushed fresh start at the top), the
 * entrance (full once per route, quick on revisits), and focus moves to the page's giant h1 (keyboard users in
 * the tab bar / rail keep their place and hear the title instead).
 */
import { Fragment, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType, useSearchParams, type Location } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, alive } from '../db/db'
import { MetaKeys } from '../db/meta'
import { paths } from '../lib/routes'
import { useSettings } from '../settings/settings'
import { Minibar } from '../look/Minibar'
import { animOK, announce, haptic, quickRise, settleImages } from '../look/motion'
import { fitGiants } from '../look/fit'
import { noteDisplayed, screenName } from '../look/nav'
import { OverlayContext, overlayPath, parseOverlay, type LogTarget, type OverlayApi, type OverlayState } from '../look/overlay'
import { setOverlayCheck } from '../look/palette'
import { installPosterMenu } from '../look/posterMenu'
import { closeMenu } from '../look/menuStore'
import { SearchOverlay } from '../features/search/SearchOverlay'
import { LogSheet } from '../features/log/LogSheet'
import { gateFor } from '../features/onboarding/logic'
import { META_SIGNED_OUT, META_SYNC_USER } from '../features/sync/auth'
import { META_LOCAL_ACCOUNT } from '../features/sync/localAccount'
import { useSyncRuntime } from '../features/sync/store'
import { TabBar } from './TabBar'
import { Rail } from './Rail'
import { usePullToSearch, useShortcuts } from './shortcuts'
import { disarmVisible, entranceFor, runEntrance } from './entrances'
import { factsOf, focusSelector } from './focusMemo'
import { NotFound } from '../screens/NotFound'

/* ---------------- screens (one chunk each) ---------------- */
const Today = lazy(() => import('../screens/Today').then((m) => ({ default: m.Today })))
const Diary = lazy(() => import('../screens/Diary').then((m) => ({ default: m.Diary })))
const Shelf = lazy(() => import('../screens/Shelf').then((m) => ({ default: m.Shelf })))
const Stats = lazy(() => import('../screens/Stats').then((m) => ({ default: m.Stats })))
const YearCard = lazy(() => import('../screens/YearCard').then((m) => ({ default: m.YearCard })))
const FilmDetail = lazy(() => import('../screens/FilmDetail').then((m) => ({ default: m.FilmDetail })))
const ShowDetail = lazy(() => import('../screens/ShowDetail').then((m) => ({ default: m.ShowDetail })))
const Person = lazy(() => import('../screens/Person').then((m) => ({ default: m.Person })))
const Settings = lazy(() => import('../screens/Settings').then((m) => ({ default: m.Settings })))
// NotFound is tiny and main.tsx already imports its RouteError, so it ships in the entry chunk.

/** Warm every screen chunk once the first page is up, so later moves never wait on the network. */
function preloadScreens() {
  const all = [
    () => import('../screens/Today'),
    () => import('../screens/Diary'),
    () => import('../screens/Shelf'),
    () => import('../screens/Stats'),
    () => import('../screens/YearCard'),
    () => import('../screens/FilmDetail'),
    () => import('../screens/ShowDetail'),
    () => import('../screens/Person'),
    () => import('../screens/Settings'),
  ]
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1200))
  idle(() => all.forEach((f) => void f().catch(() => {})))
}

const TITLES: Record<string, string> = { today: 'today', diary: 'diary', shelf: 'shelf', stats: 'your year', settings: 'make it yours', film: 'film', other: 'not found' }
const SECTION_TITLES: Record<string, string> = { '/settings/account': 'account', '/settings/data': 'your data', '/settings/about': 'about' }

/**
 * 'show' = redirect to onboarding; 'account' = redirect to its account card; 'ok' = carry on; undefined = still
 * checking. An account is a signed-in user, a name on this device, or having signed out here on purpose.
 */
function useOnboardingGate(titlePage: boolean): ReturnType<typeof gateFor> | undefined {
  const { user, authReady } = useSyncRuntime()
  const g = useLiveQuery(async () => {
    const [done, local, syncUser, signedOut] = await db.meta.bulkGet([MetaKeys.onboardingDone, META_LOCAL_ACCOUNT, META_SYNC_USER, META_SIGNED_OUT])
    const hasEntries = !!done?.value || !!(await db.entries.filter(alive).first())
    return { done: !!done?.value, hasEntries, hasAccount: !!(local?.value || syncUser?.value || signedOut?.value) }
  }, [])
  if (!g) return undefined
  const gate = gateFor({ ...g, hasAccount: g.hasAccount || !!user, titlePage })
  // the stored sign-in (or a return from Google) may still be loading: don't ask for an account yet
  return gate === 'account' && !authReady ? undefined : gate
}

type ScreenLoc = Pick<Location, 'pathname' | 'search' | 'hash'> & { key?: string; state?: unknown }
const pickLoc = (l: ScreenLoc): NonNullable<OverlayState['bg']> => ({ pathname: l.pathname, search: l.search, hash: l.hash, key: l.key ?? 'bg', state: l.state ?? null })

/* ---------------- per page: fit, scroll, entrance, focus, title ---------------- */
const scrolls = new Map<string, number>()
let currentScrollKey = ''
let firstPage = true

/** A page whose rows arrive a moment after it mounts (the diary waits for its titles) can't scroll back to where
 * you were yet: try again as it grows, until it's tall enough, you touch it, or a second and a half has passed. */
function restoreWhenTall(main: HTMLElement, view: HTMLElement, want: number) {
  let done = false
  const stop = () => {
    if (done) return
    done = true
    ro.disconnect()
    clearTimeout(t)
    main.removeEventListener('touchstart', stop)
    main.removeEventListener('wheel', stop)
    main.removeEventListener('keydown', stop)
  }
  const ro = new ResizeObserver(() => {
    if (main.scrollHeight - main.clientHeight < want - 2) return
    main.scrollTop = want
    stop()
  })
  ro.observe(view)
  const t = setTimeout(stop, 1500)
  main.addEventListener('touchstart', stop, { passive: true })
  main.addEventListener('wheel', stop, { passive: true })
  main.addEventListener('keydown', stop)
}

function PageMounted({ loc, push }: { loc: ScreenLoc; push: boolean }) {
  useLayoutEffect(() => {
    const main = document.getElementById('main')
    const view = document.getElementById('view')
    if (!main || !view) return
    const name = screenName(loc.pathname)
    view.dataset.view = name
    const key = loc.pathname + loc.search
    currentScrollKey = key
    fitGiants(view)
    settleImages(view)
    const want = name === 'film' && push ? 0 : (scrolls.get(key) ?? 0)
    main.scrollTop = want
    if (want > 2 && main.scrollTop < want - 2) restoreWhenTall(main, view, want)
    runEntrance(main, view, entranceFor(name === 'film' ? loc.pathname : name))
    document.title = `${SECTION_TITLES[loc.pathname] ?? TITLES[name] ?? name} · Love, Cinema`
    if (firstPage) {
      firstPage = false
      preloadScreens()
      return
    }
    // no view transitions in this browser: the mockup's short fallback slide (no opacity)
    if (!('startViewTransition' in document) && animOK()) {
      view.classList.remove('slide-in', 'back')
      void view.offsetWidth
      view.classList.add('slide-in')
      if (!push) view.classList.add('back')
      setTimeout(() => view.classList.remove('slide-in', 'back'), 400)
    }
    // focus follows the route: keyboard/tab nav keeps its place and hears the title; everything else lands on the giant
    const ae = document.activeElement
    if (ae && ae.closest('.tabbar, .rail')) {
      announce(`${TITLES[name] ?? name}.`)
      return
    }
    // coming back (not a new page): focus returns to the row or control you left from, like the scroll does (A2)
    const memo = push ? undefined : focusMemo.get(key)
    const back = memo ? view.querySelector<HTMLElement>(memo) : null
    if (back) {
      focusQuietly(back)
      return
    }
    const giant = () => view.querySelector<HTMLElement>('.page .giant, .page h1, h1')
    const g = giant()
    if (g) focusQuietly(g)
    else main.focus({ preventScroll: true })
    // what we want may arrive a moment later: diary rows wait for their titles, and a film page swaps its title
    // when the data lands (focus then falls to <body>). Follow it until it shows up or you do something.
    const lost = () => {
      const a = document.activeElement
      return !a || a === document.body || a === main
    }
    return followView(view, () => {
      const row = memo ? view.querySelector<HTMLElement>(memo) : null
      if (row) {
        if (lost() || document.activeElement === g) focusQuietly(row)
        return true
      }
      const ng = lost() ? giant() : null
      if (ng) focusQuietly(ng)
      return !memo && !!ng
    })
  }, [loc.pathname]) // eslint-disable-line react-hooks/exhaustive-deps -- once per page
  return null
}

const focusMemo = new Map<string, string>()

function focusQuietly(el: HTMLElement) {
  if (!el.hasAttribute('tabindex') && !el.matches('a[href], button, input, select, textarea')) el.setAttribute('tabindex', '-1')
  el.focus({ preventScroll: true })
}

/** Call check on every change to the page for 2s, until it returns true or the user presses, scrolls or types.
 *  Returns stop (the page's effect cleanup, so a page left quickly doesn't move focus on the next one). */
function followView(view: HTMLElement, check: () => boolean): () => void {
  let done = false
  const stop = () => {
    if (done) return
    done = true
    mo.disconnect()
    clearTimeout(t)
    for (const ev of USER_EVENTS) document.removeEventListener(ev, stop, true)
  }
  const mo = new MutationObserver(() => {
    if (check()) stop()
  })
  mo.observe(view, { childList: true, subtree: true })
  const t = setTimeout(stop, 2000)
  for (const ev of USER_EVENTS) document.addEventListener(ev, stop, { capture: true, passive: true })
  return stop
}
const USER_EVENTS = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const

export function Layout() {
  const location = useLocation()
  const navigate = useNavigate()
  const navType = useNavigationType()
  const [params, setParams] = useSearchParams()
  const [settings] = useSettings()

  /* ---- which overlay, which screen underneath ---- */
  const overlay = parseOverlay(location.pathname, location.search)
  const lastScreen = useRef<ScreenLoc | null>(null)
  const bg = (location.state as OverlayState | null)?.bg
  const screenLoc: ScreenLoc = overlay ? (bg ?? lastScreen.current ?? { pathname: '/', search: '', hash: '', key: 'default' }) : location
  if (!overlay) lastScreen.current = location
  const screen = screenName(screenLoc.pathname)
  const overlayKind = overlay?.kind ?? null
  const gate = useOnboardingGate(screen === 'film' && !overlay)

  const overlayRef = useRef(overlayKind)
  overlayRef.current = overlayKind
  useLayoutEffect(() => {
    noteDisplayed(screenLoc.pathname, !!overlay)
  })
  // phones hide the tab bar on film and show pages (scale.css, AUDIT-PLAN E2)
  useLayoutEffect(() => {
    document.documentElement.dataset.screen = screen
  }, [screen])
  useEffect(() => setOverlayCheck(() => overlayRef.current !== null), [])

  /* ---- the overlay API ---- */
  const opener = useRef<Element | null>(null)
  const loc = useRef(location)
  loc.current = location
  const screenRef = useRef(screenLoc)
  screenRef.current = screenLoc
  const openOverlay = useCallback(
    (path: string) => {
      const cur = loc.current
      if (!parseOverlay(cur.pathname)) opener.current = document.activeElement
      closeMenu(false, { instant: true })
      if (cur.pathname + cur.search === path) return
      if (parseOverlay(cur.pathname)) navigate(path, { replace: true, state: cur.state, viewTransition: false })
      else navigate(path, { state: { bg: pickLoc(cur) } satisfies OverlayState, viewTransition: false })
    },
    [navigate],
  )
  const api = useMemo<OverlayApi>(
    () => ({
      current: overlayKind,
      openSearch: (q = '') => openOverlay(overlayPath({ kind: 'search', q })),
      openLog: (t: LogTarget = {}) => openOverlay(overlayPath({ kind: 'log', ...t })),
      close: () => {
        const cur = loc.current
        if (!parseOverlay(cur.pathname)) return
        const hasBg = !!(cur.state as OverlayState | null)?.bg
        const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
        if (hasBg && idx > 0) navigate(-1)
        else {
          const s = screenRef.current
          navigate(s.pathname + s.search + s.hash, { replace: true, viewTransition: false })
        }
      },
      setSearchQuery: (q: string) => {
        const cur = loc.current
        if (parseOverlay(cur.pathname)?.kind !== 'search') return
        navigate(overlayPath({ kind: 'search', q }), { replace: true, state: cur.state, viewTransition: false })
      },
    }),
    [overlayKind, openOverlay, navigate],
  )

  // focus goes back to whatever opened the overlay once it closes
  const prevOverlay = useRef(overlayKind)
  useEffect(() => {
    if (prevOverlay.current && !overlayKind) {
      const o = opener.current as HTMLElement | null
      opener.current = null
      if (o && o.isConnected && typeof o.focus === 'function') o.focus({ preventScroll: true })
    }
    prevOverlay.current = overlayKind
  }, [overlayKind])

  /* ---- global [data-open-log] / [data-open-search] (mockup markup works without wiring) ---- */
  const apiRef = useRef(api)
  apiRef.current = api
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || !(e.target instanceof Element)) return
      const l = e.target.closest<HTMLElement>('[data-open-log]')
      if (l) {
        e.preventDefault()
        const k = l.dataset.openLog
        apiRef.current.openLog(k ? { mediaKey: k } : {})
        return
      }
      const s = e.target.closest<HTMLElement>('[data-open-search]')
      if (s) {
        e.preventDefault()
        apiRef.current.openSearch(s.dataset.openSearch || '')
      }
    }
    document.addEventListener('click', onClick)
    const off = installPosterMenu(() => ({ navigate: (to) => navigate(to), openLog: (t) => apiRef.current.openLog(t) }))
    return () => {
      document.removeEventListener('click', onClick)
      off()
    }
  }, [navigate])

  useShortcuts(api, (to) => navigate(to))
  usePullToSearch(() => apiRef.current.openSearch())

  /* ---- scroll memory: the .main scroller, per page ---- */
  useEffect(() => {
    const main = document.getElementById('main')
    if (!main) return
    const on = () => {
      if (currentScrollKey) scrolls.set(currentScrollKey, main.scrollTop)
    }
    main.addEventListener('scroll', on, { passive: true })
    return () => main.removeEventListener('scroll', on)
  }, [])

  /* ---- focus memory, per page (A2): the last control focused or pressed, found again on the way back ---- */
  useEffect(() => {
    const view = document.getElementById('view')
    if (!view) return
    const note = (el: Element | null) => {
      if (!currentScrollKey) return
      const sel = el ? focusSelector(factsOf(el)) : null
      if (sel) focusMemo.set(currentScrollKey, sel)
      else focusMemo.delete(currentScrollKey)
    }
    const onFocus = (e: FocusEvent) => {
      // the page title takes focus on every arrival: that is not a place you left from
      if (e.target instanceof Element && !e.target.matches('.giant')) note(e.target)
    }
    // a tap focuses nothing in Safari: remember the control pressed, so a stale keyboard spot isn't restored
    const onPress = (e: PointerEvent) => {
      if (e.target instanceof Element) note(e.target.closest('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'))
    }
    view.addEventListener('focusin', onFocus)
    view.addEventListener('pointerdown', onPress, true)
    return () => {
      view.removeEventListener('focusin', onFocus)
      view.removeEventListener('pointerdown', onPress, true)
    }
  }, [])

  /* ---- the tab you're on: back to the top, or (already there) the title rises again ---- */
  const onActiveTab = useCallback((e: ReactMouseEvent) => {
    e.preventDefault()
    const main = document.getElementById('main')
    if (!main) return
    if (main.scrollTop > 4) main.scrollTo({ top: 0, behavior: animOK() ? 'smooth' : 'auto' })
    else if (animOK()) quickRise(document.querySelector('#view .page .giant'), 600)
    haptic(6)
  }, [])

  // the tab came back: refit and show anything armed that's already on screen
  useEffect(() => {
    const on = () => {
      if (document.hidden) return
      const main = document.getElementById('main')
      const view = document.getElementById('view')
      if (main && view) disarmVisible(main, view)
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  /* ---- ?log=1 (the manifest's "Log a film" shortcut) opens the log sheet, after the welcome on a first run ---- */
  const wantsLog = params.get('log') === '1'
  useEffect(() => {
    if (!wantsLog || gate !== 'ok') return
    const next = new URLSearchParams(params)
    next.delete('log')
    setParams(next, { replace: true })
    navigate('/log', { state: { bg: { pathname: '/', search: '', hash: '', key: 'shortcut', state: null } } satisfies OverlayState, viewTransition: false })
  }, [wantsLog, gate, params, setParams, navigate])

  if (gate === 'show' || gate === 'account') {
    return <Navigate to={gate === 'account' ? `${paths.welcome}?step=5` : paths.welcome} replace state={{ from: location.pathname + location.search + location.hash }} />
  }

  const push = navType === 'PUSH'
  return (
    <OverlayContext.Provider value={api}>
      <a className="skip" href="#main">
        skip to content
      </a>
      <div className="app" id="app" inert={overlayKind !== null}>
        <Rail screen={screen} searchOpen={overlayKind === 'search'} onActiveTab={onActiveTab} />
        <main className="main" id="main" tabIndex={-1}>
          <div className="view" id="view">
            {gate === undefined ? null : (
              <Suspense fallback={null}>
                <Fragment key={screenLoc.pathname}>
                  <Routes location={screenLoc}>
                    <Route index element={<Today />} />
                    <Route path="diary" element={<Diary />} />
                    <Route path="shelf" element={<Shelf />} />
                    <Route path="stats" element={<Stats />} />
                    <Route path="year/:year" element={<YearCard />} />
                    <Route path="film/:tmdbId" element={<FilmDetail />} />
                    <Route path="show/:tmdbId" element={<ShowDetail />} />
                    <Route path="person/:id" element={<Person />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="settings/:section" element={<Settings />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                  <PageMounted loc={screenLoc} push={push} />
                </Fragment>
              </Suspense>
            )}
          </div>
        </main>
        <TabBar screen={screen} searchOpen={overlayKind === 'search'} onActiveTab={onActiveTab} />
      </div>
      <div className="pull" id="pull" aria-hidden="true">
        <span className="pull-in">
          <svg viewBox="0 0 24 24">
            <circle cx="10.5" cy="10.5" r="6.2" fill="none" stroke="currentColor" strokeWidth="2.6" />
            <path d="M15.3 15.3 20 20" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
          </svg>
          <b>pull to search</b>
        </span>
      </div>
      <SearchOverlay open={overlay?.kind === 'search'} query={overlay?.kind === 'search' ? overlay.q : ''} onQueryChange={api.setSearchQuery} onClose={api.close} />
      <LogSheet
        open={overlay?.kind === 'log'}
        mediaKey={overlay?.kind === 'log' ? overlay.mediaKey : undefined}
        entryId={overlay?.kind === 'log' ? overlay.entryId : undefined}
        season={overlay?.kind === 'log' ? overlay.season : undefined}
        episode={overlay?.kind === 'log' ? overlay.episode : undefined}
        onClose={api.close}
      />
      {settings.tone === 'calm' ? <Minibar /> : null}
    </OverlayContext.Provider>
  )
}
