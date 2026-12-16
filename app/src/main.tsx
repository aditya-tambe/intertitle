/**
 * App entry: providers, the router, sync bootstrap.
 *
 * Top-level routes are only the frame: /welcome (bare, no chrome), two v1 redirects, and everything else → the
 * app shell (components/Layout.tsx), which matches the screens itself so search and the log sheet can sit over
 * whatever screen they were opened from (see look/overlay.ts). Page moves are view transitions (look/nav.ts).
 * The service worker is registered by vite-plugin-pwa; UpdatePrompt says when a new build is waiting.
 */
import { StrictMode, useEffect, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, type RouteObject } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import './settings/settings' // applies saved settings immediately (tone, grain, motion, palette)
import { Layout } from './components/Layout'
import { UpdatePrompt } from './components/UpdatePrompt'
import { useStorageNotice } from './components/storageNotice'
import { startBackupNudges, startSync } from './features/sync'
import { db } from './db/db'
import { subscribeEntryLogged } from './db/entries'
import { initStorage, requestPersistence } from './lib/storage'
import { DuoFilters } from './look/DuoFilters'
import { PopMenuHost } from './look/PopMenu'
import { ToastHost } from './look/Toast'
import { fitGiants } from './look/fit'
import { syncPills } from './look/pills'
import { installNavTransitions } from './look/nav'
import { installStatusBar, syncStatusBarSoon } from './look/statusBar'
import { installEdgeBack } from './look/edgeBack'
import { RouteError } from './screens/NotFound'

// TanStack Query caches TMDB responses (server data). Our own data lives in Dexie.
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 1000 * 60 * 60, retry: 1, refetchOnWindowFocus: false } },
})

/** Giants are fitted to their box: refit when the box or the fonts change. */
function useRefit() {
  useEffect(() => {
    let raf = 0
    const refit = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        fitGiants(document)
        syncPills()
      })
    }
    let lastW = innerWidth
    const onResize = () => {
      // phones fire resize when the URL bar hides; only a width change moves type
      if (innerWidth === lastW) return
      lastW = innerWidth
      refit()
    }
    const onVisible = () => {
      if (!document.hidden) refit()
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', onVisible)
    document.fonts?.addEventListener?.('loadingdone', refit)
    void document.fonts?.ready.then(refit)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisible)
      document.fonts?.removeEventListener?.('loadingdone', refit)
    }
  }, [])
}

/** Everything that lives once, above every route: filters, the menu, the toast, the live region. */
// oxlint-disable-next-line react/only-export-components -- the entry module exports nothing
function Root() {
  useStorageNotice()
  useRefit()
  return (
    <>
      <DuoFilters />
      <Outlet />
      <PopMenuHost />
      <ToastHost />
      <p className="sr-only" id="live" aria-live="polite" />
      <UpdatePrompt />
    </>
  )
}

const lazyScreen = <T extends Record<string, unknown>>(load: () => Promise<T>, name: keyof T) => async () => ({ Component: (await load())[name] as ComponentType })

const routes: RouteObject[] = [
  {
    element: <Root />,
    errorElement: <RouteError />,
    HydrateFallback: () => null,
    children: [
      { path: 'welcome', lazy: lazyScreen(() => import('./screens/Welcome'), 'Welcome'), handle: { bare: true } },
      { path: 'watchlist', element: <Navigate to="/shelf?want" replace /> },
      { path: 'settings/appearance', element: <Navigate to="/settings" replace /> },
      { path: '*', element: <Layout /> },
    ],
  },
]

const router = createBrowserRouter(routes)
installNavTransitions(router)
installStatusBar()
installEdgeBack()
router.subscribe(() => syncStatusBarSoon())

startSync()
startBackupNudges()
// The journal lives only in IndexedDB until sync is set up: ask the browser not to evict it.
void initStorage(async () => (await db.entries.count()) > 0 || (await db.watchlist.count()) > 0)
subscribeEntryLogged(() => void requestPersistence())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
