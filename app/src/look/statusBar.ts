/**
 * The status bar (theme-color) follows whatever is printed at the top of the screen (AUDIT-PLAN D14): a film page
 * in its own pairing, the dimmed backdrop under a sheet, the blue year card, the small sticky header. Before this
 * it was always the app's paper, so an installed app showed a butter strip over a black film page.
 *
 * It reads the colour under the top edge of the viewport (the layers there, composited, so a translucent scrim over
 * paper gives the dimmed colour), and only writes the meta when it changes. It re-reads after navigation, overlays,
 * palette changes and scrolling. The pre-paint script in index.html sets the first value.
 */
import { subscribeSettings } from '../settings/settings'
import { onPalette } from './palette'

const hasDOM = typeof document !== 'undefined'
type RGBA = [number, number, number, number]

export function parseColour(s: string): RGBA | null {
  const m = s.match(/rgba?\(([^)]+)\)/)
  if (!m) return null
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
  if (p.length < 3 || p.some((v) => Number.isNaN(v))) return null
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]
}

/** Paints the layers (top first) over each other; the first opaque one ends the stack. null if nothing is painted. */
export function composite(layers: RGBA[]): [number, number, number] | null {
  const stack: RGBA[] = []
  for (const c of layers) {
    if (c[3] <= 0.01) continue
    stack.push(c)
    if (c[3] >= 0.99) break
  }
  if (!stack.length || stack[stack.length - 1][3] < 0.99) return null
  let out: [number, number, number] = [stack[stack.length - 1][0], stack[stack.length - 1][1], stack[stack.length - 1][2]]
  for (let i = stack.length - 2; i >= 0; i--) {
    const [r, g, b, a] = stack[i]
    out = [r * a + out[0] * (1 - a), g * a + out[1] * (1 - a), b * a + out[2] * (1 - a)]
  }
  return out
}

export const toHex = (c: [number, number, number]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()

/** The colour printed at the top centre of the screen, or null when it can't tell. */
function topColour(): string | null {
  if (!document.elementsFromPoint) return null
  const els = document.elementsFromPoint(window.innerWidth / 2, 1)
  const layers: RGBA[] = []
  for (const el of els) {
    const c = parseColour(getComputedStyle(el).backgroundColor)
    if (c) layers.push(c)
    if (c && c[3] >= 0.99) break
  }
  const c = composite(layers)
  return c ? toHex(c) : null
}

export function syncStatusBar() {
  if (!hasDOM) return
  const meta = document.querySelector('meta[name="theme-color"]')
  const c = topColour()
  if (!meta || !c || meta.getAttribute('content')?.toUpperCase() === c) return
  meta.setAttribute('content', c)
}

let raf = 0
const timers: number[] = []
/** Read now, next frame, and again once transitions and sheets have settled. */
export function syncStatusBarSoon() {
  if (!hasDOM) return
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(syncStatusBar)
  timers.splice(0).forEach(clearTimeout)
  for (const ms of [180, 480, 900]) timers.push(window.setTimeout(syncStatusBar, ms))
}

let installed = false
export function installStatusBar() {
  if (!hasDOM || installed) return
  installed = true
  let pending = false
  document.addEventListener(
    'scroll',
    () => {
      if (pending) return
      pending = true
      requestAnimationFrame(() => {
        pending = false
        syncStatusBar()
      })
    },
    { capture: true, passive: true },
  )
  onPalette(() => syncStatusBarSoon())
  subscribeSettings(() => syncStatusBarSoon())
  window.addEventListener('resize', syncStatusBarSoon)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncStatusBarSoon())
  syncStatusBarSoon()
}
