import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'
import { readFileSync, rmSync } from 'node:fs'
import { tmdbProxy } from './dev/tmdbProxy.ts'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  // App version for Settings → About (declared in src/vite-env.d.ts).
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // the build day, "7 dec 2026", so a copy can tell which build it is running
    __APP_BUILT__: JSON.stringify(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toLowerCase()),
  },
  plugins: [
    // /api/tmdb and /api/img on the dev server, resolved over DNS-over-HTTPS (works where ISPs block TMDB).
    tmdbProxy(),
    react(),
    // Makes the app installable + work offline. The service worker caches the
    // app shell; your data is already offline because it lives in IndexedDB.
    // ---- PWA (owned by F9; PLAN §5 F9) ---------------------------------------
    // 'prompt': a new service worker waits until the reader says so. The toast
    // "a new print just came in. · reload" lives in src/components/UpdatePrompt.tsx
    // (useRegisterSW), which also registers the worker (no injected script).
    // Icons: `npm run icons` (pwa-assets.config.ts) renders public/logo.svg to PNGs.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: '/',
        name: 'Love, Cinema',
        short_name: 'Love, Cinema',
        description: 'A film journal, printed for one.',
        lang: 'en',
        dir: 'ltr',
        // Matinee (palette 0) paper for the bar. The page updates
        // <meta name="theme-color"> per palette (look/palette.ts, index.html pre-paint).
        theme_color: '#FBE38E',
        // The launch screen is the icon tile on its own paper (iOS: the apple-splash images in index.html), so
        // opening the app looks like the icon opening, whatever pairing is chosen (AUDIT-PLAN D16).
        background_color: '#F2ECDF',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        start_url: '/',
        scope: '/',
        categories: ['entertainment', 'lifestyle'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
        shortcuts: [
          {
            name: 'Log a film',
            short_name: 'Log',
            description: 'Open the Log sheet',
            url: '/?log=1',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Diary',
            short_name: 'Diary',
            description: 'Everything you have watched, by month',
            url: '/diary',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        // The app shell: every built asset, so a reload works with no network.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        // The design mockups ship in public/ for reference only; never precache them.
        globIgnores: ['mockups/**'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // Deep links (/film/603, /diary…) open offline: navigations fall back to the shell.
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          // Google Fonts, so the type works offline too.
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'fonts', expiration: { maxEntries: 30 }, cacheableResponse: { statuses: [0, 200] } },
          },
          // TMDB API GETs through the Worker: '/api/tmdb/…' on this origin (dev proxy,
          // same-origin deploys) or '<VITE_API_URL>/tmdb/…' on the Worker's origin.
          // This function is serialised into sw.js, so it may only use its arguments.
          {
            urlPattern: ({ url, request, sameOrigin }) =>
              request.method === 'GET' && (sameOrigin ? url.pathname.startsWith('/api/tmdb/') : url.pathname.startsWith('/tmdb/')),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'tmdb-api',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          // TMDB images. Poster URLs never change, so CacheFirst (no refetch on every view).
          // Every <img> loads them with crossOrigin="anonymous" (lib/tmdb useImageCors), so
          // they arrive as real 200s. Opaque (no-CORS) responses are never cached: Chrome pads
          // each to several MB of quota, which would push the journal in IndexedDB toward
          // eviction. Any no-CORS request for an image goes straight to the network. A CORS load
          // that hits a stale header-less HTTP-cache copy is healed by a cache:'reload' CORS fetch.
          // TMDB images through our proxy: '/api/img/…' (same origin) or '<VITE_API_URL>/img/…'.
          // Image paths never change, so CacheFirst.
          {
            urlPattern: ({ url, request, sameOrigin }) =>
              request.method === 'GET' && (sameOrigin ? url.pathname.startsWith('/api/img/') : url.pathname.startsWith('/img/')),
            handler: 'CacheFirst',
            options: {
              cacheName: 'tmdb-img-proxy',
              expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url, request }) => url.hostname === 'image.tmdb.org' && request.mode === 'cors',
            handler: 'CacheFirst',
            options: {
              cacheName: 'tmdb-images-cors',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'image.tmdb.org',
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
    // ---- end PWA ------------------------------------------------------------
    // The design mockups (public/mockups) are for the dev server only; keep them out of the build.
    {
      name: 'drop-mockups',
      apply: 'build',
      closeBundle() {
        rmSync(new URL('./dist/mockups', import.meta.url), { recursive: true, force: true })
      },
    },
  ],
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: an app update re-downloads only our own code.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 20 },
            { name: 'data', test: /node_modules[\\/](dexie|dexie-react-hooks|@tanstack)[\\/]/, priority: 15 },
          ],
        },
      },
    },
  },
  server: {
    port: 5174,
    fs: { allow: ['..'] },
    // /api/* is served by the tmdbProxy plugin above (dev/tmdbProxy.ts). To test against the
    // local Worker instead (npm run dev in /worker), start with DEV_USE_WORKER=1. changeOrigin:
    // the Worker then sees Host localhost:8787 even from another device on the network.
    proxy:
      process.env.DEV_USE_WORKER === '1'
        ? { '/api': { target: 'http://localhost:8787', changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') } }
        : undefined,
  },
})
