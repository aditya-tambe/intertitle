import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  // App version for Settings → About (declared in src/vite-env.d.ts).
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    // Makes the app installable + work offline. The service worker caches the
    // app shell; your data is already offline because it lives in IndexedDB.
    // ---- PWA (owned by F9; PLAN §5 F9) ---------------------------------------
    // 'prompt': a new service worker waits until the reader says so. The toast
    // "A new edition is ready · Reload" lives in src/features/onboarding/UpdatePrompt.tsx
    // (useRegisterSW), which also registers the worker (no injected script).
    // Icons: `npm run icons` (pwa-assets.config.ts) renders public/logo.svg to PNGs.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: '/',
        name: 'Intertitle',
        short_name: 'Intertitle',
        description: 'A film journal, printed for one.',
        lang: 'en',
        dir: 'ltr',
        // Cyanotype light paper (spec §3.3); the page updates <meta name="theme-color"> per edition.
        theme_color: '#F2ECDF',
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
  ],
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: an app update re-downloads only our own code.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 20 },
            { name: 'motion', test: /node_modules[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/, priority: 15 },
            { name: 'data', test: /node_modules[\\/](dexie|dexie-react-hooks|@tanstack)[\\/]/, priority: 15 },
          ],
        },
      },
    },
  },
  server: {
    port: 5174,
    // tokens.css is imported from ../design-system (single source of truth).
    fs: { allow: ['..'] },
    // In development, /api/* goes to the local Worker (npm run dev in /worker).
    proxy: { '/api': { target: 'http://localhost:8787', rewrite: (p) => p.replace(/^\/api/, '') } },
  },
})
