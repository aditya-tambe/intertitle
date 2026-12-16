/**
 * The app icon (spec §4.2), ported from `appIconSVG` in design-system/_source/core.js
 * and corrected to the spec: the mark is the PORTAL, never a dot over a stem.
 *
 *  - tile #F2ECDF (dark / Screening variant #1F1E1C)
 *  - an ink portal: a 2:3 arch 40% of the tile wide and 60% tall (semicircle
 *    head, straight legs), its base at 82% of the height, standing on an ink
 *    baseline that overhangs each leg by 10% of the tile
 *  - the doorway is lit: inside the outline, inset by a hairline gap, the same
 *    arch shape filled with the marker gold (#E3B23C / #C29243)
 *
 * The static files in app/public are this function's output (a unit test keeps
 * them in sync). To regenerate them, from app/ (Node ≥ 23 strips the types):
 *   node --input-type=module -e "import('./src/features/onboarding/appIcon.ts').then(async m => { const fs = await import('node:fs'); fs.writeFileSync('public/logo.svg', m.appIconSVG(m.LOGO_SVG_OPTIONS)); fs.writeFileSync('public/icon.svg', m.appIconSVG(m.FAVICON_SVG_OPTIONS)) })"
 *   npm run icons
 *
 *  - public/logo.svg  the PNG source for `npm run icons` (@vite-pwa/assets-generator,
 *                     pwa-assets.config.ts): a hairline stroke that lands near 2px at 192px
 *  - public/icon.svg  the browser-tab favicon: a heavier stroke that survives 16–32px,
 *                     rounded tile, and a built-in dark variant (prefers-color-scheme)
 */

export type IconVariant = 'light' | 'dark'

export const ICON_COLORS: Record<IconVariant, { tile: string; ink: string; door: string }> = {
  light: { tile: '#F2ECDF', ink: '#221E1A', door: '#E3B23C' },
  dark: { tile: '#1F1E1C', ink: '#ECE8E1', door: '#C29243' },
}

/** Geometry on a 100-unit tile (spec §4.2). */
export const ICON_GEOMETRY = {
  tile: 100,
  /** Arch width: 40% of the tile. */
  archW: 40,
  /** Arch height (apex to base): 60% of the tile, so 2:3. */
  archH: 60,
  /** Base line y: 82% of the tile height. */
  base: 82,
  /** Baseline overhang past each leg: 10% of the tile. */
  overhang: 10,
} as const

export interface AppIconOptions {
  /** Outline stroke in tile units (100 = tile). */
  stroke?: number
  /** Hairline gap between the outline and the lit doorway, in tile units. */
  gap?: number
  variant?: IconVariant
  /** Tile corner radius in tile units (0 = square, what the OS masks). */
  radius?: number
  /** Embed a prefers-color-scheme: dark swap to the dark variant (favicon). */
  adaptive?: boolean
}

/** Trim float noise: 31.875 → "31.88", 42 → "42". */
const n = (v: number) => String(Math.round(v * 100) / 100)

export function iconPaths(stroke = 1.25, gap = 1.25) {
  const G = ICON_GEOMETRY
  const x0 = (G.tile - G.archW) / 2
  const x1 = x0 + G.archW
  const r = G.archW / 2
  const top = G.base - G.archH
  const spring = top + r
  const inset = stroke / 2 + gap
  const ri = r - inset
  return {
    /** The portal outline: legs up from the base, a semicircle head. */
    arch: `M${n(x0)} ${n(G.base)}V${n(spring)}A${n(r)} ${n(r)} 0 0 1 ${n(x1)} ${n(spring)}V${n(G.base)}`,
    /** The baseline, overhanging each leg. */
    ground: `M${n(x0 - G.overhang)} ${n(G.base)}H${n(x1 + G.overhang)}`,
    /** The lit doorway: the same arch, inset by half the stroke plus the gap. */
    door: `M${n(x0 + inset)} ${n(G.base - inset)}V${n(spring)}A${n(ri)} ${n(ri)} 0 0 1 ${n(x1 - inset)} ${n(spring)}V${n(G.base - inset)}Z`,
  }
}

export function appIconSVG({ stroke = 1.25, gap = 1.25, variant = 'light', radius = 0, adaptive = false }: AppIconOptions = {}): string {
  const c = ICON_COLORS[variant]
  const d = ICON_COLORS.dark
  const p = iconPaths(stroke, gap)
  const rx = radius ? ` rx="${n(radius)}"` : ''
  const style = adaptive
    ? `<style>.t{fill:${c.tile}}.d{fill:${c.door}}.i{stroke:${c.ink}}@media (prefers-color-scheme:dark){.t{fill:${d.tile}}.d{fill:${d.door}}.i{stroke:${d.ink}}}</style>`
    : ''
  const tile = adaptive ? `<rect class="t" width="100" height="100"${rx}/>` : `<rect width="100" height="100"${rx} fill="${c.tile}"/>`
  const door = adaptive ? `<path class="d" d="${p.door}"/>` : `<path d="${p.door}" fill="${c.door}"/>`
  const ink = adaptive ? ` class="i"` : ` stroke="${c.ink}"`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
    `<title>Love, Cinema</title>${style}${tile}${door}` +
    `<path${ink} d="${p.arch} ${p.ground}" fill="none" stroke-width="${n(stroke)}"/>` +
    `</svg>\n`
  )
}

/** public/logo.svg: the PNG source (square tile; the OS applies its own mask). */
export const LOGO_SVG_OPTIONS: AppIconOptions = { stroke: 1.25, gap: 1.375 }
/** public/icon.svg: the favicon (heavier stroke, rounded tile, dark-aware). */
export const FAVICON_SVG_OPTIONS: AppIconOptions = { stroke: 3, gap: 2.5, radius: 18, adaptive: true }
