/**
 * App entry: providers, the router (every route in PLAN §3.2), sync bootstrap.
 * Route `handle` flags (RouteHandle in lib/routes.ts): pushed = no phone tab bar.
 * The service worker is registered by vite-plugin-pwa; F9's UpdatePrompt
 * (mounted in Root) handles update toasts.
 */
import { StrictMode, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Outlet, RouterProvider, type RouteObject } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import './settings/settings' // applies saved theme settings immediately
import { ToastProvider } from './ui/Toast'
import { ConfirmProvider } from './ui/Confirm'
import { LogSheetHost } from './components/LogSheetHost'
import { Layout } from './components/Layout'
import { startSync } from './features/sync'
import { db } from './db/db'
import { subscribeEntryLogged } from './db/entries'
import { initStorage, requestPersistence, useStorageGuard } from './lib/storage'
import { UpdatePrompt } from './features/onboarding/UpdatePrompt'
import type { RouteHandle } from './lib/routes'
import { Today } from './screens/Today'
import { NotFound, RouteError } from './screens/NotFound'

// TanStack Query caches TMDB responses (server data). Our own data lives in Dexie.
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 1000 * 60 * 60, retry: 1, refetchOnWindowFocus: false } },
})

/** Providers that need the router (the Log sheet links to detail pages). */
// oxlint-disable-next-line react/only-export-components -- the entry module exports nothing
function Root() {
  useStorageGuard()
  return (
    <LogSheetHost>
      <Outlet />
      <UpdatePrompt />
    </LogSheetHost>
  )
}

const pushed: RouteHandle = { pushed: true }
const bare: RouteHandle = { bare: true }

/**
 * Route modules load on demand (one chunk per screen), so the first paint only
 * pays for the chrome and Today. The service worker precaches every chunk, so
 * offline navigation still works. A route's `lazy` resolves before it renders,
 * so there is no loading flash between screens.
 */
const screen = <T extends Record<string, unknown>>(load: () => Promise<T>, name: keyof T) => async () => ({ Component: (await load())[name] as ComponentType })

const routes: RouteObject[] = [
  {
    element: <Root />,
    errorElement: <RouteError />,
    HydrateFallback: () => null,
    children: [
      { path: 'welcome', lazy: screen(() => import('./screens/Welcome'), 'Welcome'), handle: bare },
      {
        element: <Layout />,
        children: [
          { index: true, element: <Today /> },
          { path: 'shelf', lazy: screen(() => import('./screens/Shelf'), 'Shelf') },
          { path: 'diary', lazy: screen(() => import('./screens/Diary'), 'Diary') },
          { path: 'stats', lazy: screen(() => import('./screens/Stats'), 'Stats') },
          { path: 'search', lazy: screen(() => import('./screens/Search'), 'Search') },
          { path: 'watchlist', lazy: screen(() => import('./screens/Watchlist'), 'Watchlist') },
          { path: 'film/:tmdbId', lazy: screen(() => import('./screens/FilmDetail'), 'FilmDetail'), handle: pushed },
          { path: 'show/:tmdbId', lazy: screen(() => import('./screens/ShowDetail'), 'ShowDetail'), handle: pushed },
          { path: 'entry/:id', lazy: screen(() => import('./screens/EntryEditor'), 'EntryEditor'), handle: pushed },
          { path: 'year/:year', lazy: screen(() => import('./screens/YearCard'), 'YearCard'), handle: pushed },
          { path: 'settings', lazy: screen(() => import('./screens/settings/Index'), 'SettingsIndex') },
          { path: 'settings/appearance', lazy: screen(() => import('./screens/settings/Appearance'), 'Appearance') },
          { path: 'settings/account', lazy: screen(() => import('./screens/settings/Account'), 'Account') },
          { path: 'settings/data', lazy: screen(() => import('./screens/settings/Data'), 'DataSettings') },
          { path: 'settings/about', lazy: screen(() => import('./screens/settings/About'), 'About') },
          { path: '*', element: <NotFound />, handle: pushed },
        ],
      },
    ],
  },
]

const router = createBrowserRouter(routes)

startSync()
// The journal lives only in IndexedDB until sync is set up: ask the browser not to evict it.
void initStorage(async () => (await db.entries.count()) > 0 || (await db.watchlist.count()) > 0)
subscribeEntryLogged(() => void requestPersistence())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
