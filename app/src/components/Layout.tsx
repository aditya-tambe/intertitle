/**
 * The frame every screen (except /welcome) sits in: content + tab bar (rail on
 * desktop). Pushed routes (route handle { pushed: true }) hide the phone tab
 * bar; the desktop rail always stays.
 * Also: first-run onboarding gate, ?log=1 (manifest shortcut) opens the Log
 * sheet, scroll restoration, and the watchlist-after-log prompt (F6).
 * Keyboard and screen readers: a "Skip to content" link first in the tab
 * order, and on every route change focus moves to the new screen's h1 (so the
 * rail and the header aren't tabbed through again, and the screen is named).
 */
import { useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, ScrollRestoration, useLocation, useMatches, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, alive } from '../db/db'
import { MetaKeys } from '../db/meta'
import { paths, type RouteHandle } from '../lib/routes'
import { WatchlistLogPrompt } from '../features/discover/WatchlistLogPrompt'
import { TabBar } from './TabBar'
import { useLogSheet } from './logSheet'

/** 'show' = redirect to onboarding; 'ok' = carry on; undefined = still checking. */
function useOnboardingGate(): 'show' | 'ok' | undefined {
  return useLiveQuery(async () => {
    const done = await db.meta.get(MetaKeys.onboardingDone)
    if (done?.value) return 'ok' as const
    // Existing archives (from before onboarding existed) never get sent back to it.
    const any = await db.entries.filter(alive).first()
    return any ? ('ok' as const) : ('show' as const)
  }, [])
}

export function Layout() {
  const matches = useMatches()
  const pushed = matches.some((m) => (m.handle as RouteHandle | undefined)?.pushed)
  const gate = useOnboardingGate()
  const [params, setParams] = useSearchParams()
  const log = useLogSheet()
  const location = useLocation()

  // Sticky chrome (.bg-page) maps the Magic Hour wash from its own viewport x (see index.css).
  useEffect(() => {
    let raf = 0
    const update = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (getComputedStyle(document.documentElement).getPropertyValue('--atmos-wash').trim() === 'none') return
        document.querySelectorAll<HTMLElement>('.bg-page').forEach((el) => el.style.setProperty('--wash-x', `${Math.round(el.getBoundingClientRect().left)}px`))
      })
    }
    update()
    const main = document.getElementById('main')
    const mo = new MutationObserver(update)
    if (main) mo.observe(main, { childList: true, subtree: true })
    const theme = new MutationObserver(update)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-mode'] })
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(raf)
      mo.disconnect()
      theme.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])

  // Route change → focus the new screen's heading (not on first load: the page starts at the top).
  const firstPath = useRef(location.pathname)
  useEffect(() => {
    if (location.pathname === firstPath.current) return
    firstPath.current = ''
    const raf = requestAnimationFrame(() => {
      const main = document.getElementById('main')
      if (!main) return
      // Don't steal focus from a sheet or dialog that opened with the route.
      if (document.activeElement && document.activeElement !== document.body && !main.contains(document.activeElement) && document.activeElement.closest('[role="dialog"],[role="alertdialog"]')) return
      const h = main.querySelector<HTMLElement>('h1')
      const target = h ?? main
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
      target.classList.add('route-focus')
      target.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(raf)
  }, [location.pathname])

  // ?log=1 (the manifest's "Log a film" shortcut) opens the Log sheet once, then the param is
  // removed. It works on a first run too: that visit goes straight to logging, and onboarding
  // waits for the next one (the redirect stays off for this whole visit, not just while the
  // param is in the URL).
  const wantsLog = params.get('log') === '1'
  const [shortcutVisit] = useState(wantsLog)
  useEffect(() => {
    if (!wantsLog || gate === undefined) return
    log.open()
    const next = new URLSearchParams(params)
    next.delete('log')
    setParams(next, { replace: true })
  }, [wantsLog, gate, log, params, setParams])

  if (gate === 'show' && !wantsLog && !shortcutVisit) return <Navigate to={paths.welcome} replace state={{ from: location.pathname }} />

  return (
    <div className="lg:flex lg:min-h-dvh">
      <a href="#main" className="skip-link type-label">
        Skip to content
      </a>
      <TabBar hiddenOnPhone={pushed} />
      <main id="main" tabIndex={-1} className={`mx-auto w-full min-w-0 max-w-[1120px] lg:pb-16 ${pushed ? 'pb-[calc(32px+var(--safe-bottom))]' : 'pb-[calc(var(--tabbar-h)+16px)]'}`}>
        <div key={location.pathname} className="screen-in">
          {gate === undefined ? null : <Outlet />}
        </div>
      </main>
      <ScrollRestoration />
      <WatchlistLogPrompt />
    </div>
  )
}
