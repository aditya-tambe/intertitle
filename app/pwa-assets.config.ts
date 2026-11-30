/**
 * PWA icons (PLAN §5 F9, spec §4.2). Run `npm run icons` after changing
 * public/logo.svg; the PNGs are committed in public/ and listed in the
 * manifest (vite.config.ts → VitePWA → manifest.icons).
 *
 * public/logo.svg is generated from src/features/onboarding/appIcon.ts (the
 * port of core.js appIconSVG); its unit test fails if the two drift apart.
 *
 * Output (public/):
 *   pwa-64x64.png, pwa-192x192.png, pwa-512x512.png   purpose "any"
 *   maskable-icon-512x512.png                          the same artwork in the central 80% safe zone
 *   apple-touch-icon-180x180.png                       iOS home screen
 *   favicon.ico (48)                                   legacy browsers (modern ones use icon.svg)
 */
import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

const tile = '#F2ECDF' // Cyanotype light bg: the icon tile

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    // The tile is opaque and full-bleed, so no padding: the OS applies its own mask.
    transparent: { sizes: [64, 192, 512], favicons: [[48, 'favicon.ico']], padding: 0 },
    // Maskable: the whole tile scaled to 80% and the margin filled with the same paper,
    // so the portal and its baseline sit inside the 40%-radius safe circle.
    maskable: { sizes: [512], padding: 0.2, resizeOptions: { fit: 'contain', background: tile } },
    apple: { sizes: [180], padding: 0, resizeOptions: { fit: 'contain', background: tile } },
  },
  images: ['public/logo.svg'],
})
