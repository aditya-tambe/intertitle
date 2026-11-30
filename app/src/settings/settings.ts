/**
 * "Make it yours" settings. They live in localStorage (not IndexedDB) because
 * they must be readable synchronously before the first paint; index.html has a
 * tiny inline script that applies them early so there's no flash of the wrong theme.
 *
 * Every setting becomes a data-* attribute on <html>; tokens.css does the rest.
 * Stored versioned ({ v: 1, … }); every value is validated on load and anything
 * unknown falls back to its default (spec §11.2).
 */
import { useSyncExternalStore } from 'react'
import { customAccentVars, isHex } from '../lib/color'
import { EDITIONS, type Corners, type Display, type RatingMode, type StampStyle, type Theme, type TypePairing } from '../lib/editions'

export interface Settings {
  theme: Theme
  mode: 'light' | 'dark' | 'system'
  /** '1' = the edition default; 'custom' uses customAccent through fitAccent. */
  accent: '1' | '2' | '3' | '4' | 'custom'
  type: TypePairing
  corners: Corners
  density: 'comfortable' | 'compact'
  texture: 'on' | 'off'
  rating: RatingMode
  originals: 'show' | 'hide' | 'different'
  /** Default collection display (Shelf, Watchlist, Search). Also data-display. */
  display: Display
  /** ISO-3166 alpha-2 for watch providers, or 'auto' (from the browser language). */
  region: string
  /** The raw custom pick (#RRGGBB); fitted per edition and mode at apply time. */
  customAccent?: string
  textScale: '100' | '115' | '130'
  weekStart: 'mon' | 'sun'
  /** 'hide' = always draw placeholder covers instead of TMDB posters. */
  posters: 'show' | 'hide'
}

const hasDOM = typeof window !== 'undefined' && typeof document !== 'undefined'

/** Texture defaults off under reduced transparency, Save-Data or ≤ 2GB memory (spec §4.5). */
function defaultTexture(): 'on' | 'off' {
  if (!hasDOM) return 'on'
  try {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
    if (window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches) return 'off'
    if (nav.connection?.saveData) return 'off'
    if (nav.deviceMemory != null && nav.deviceMemory <= 2) return 'off'
  } catch {
    /* ignore */
  }
  return 'on'
}

export const DEFAULTS: Settings = {
  theme: 'cyanotype',
  mode: 'system',
  accent: '1',
  type: 'bookish',
  corners: 'arch',
  density: 'comfortable',
  texture: defaultTexture(),
  rating: 'stars',
  originals: 'different',
  display: 'shelf',
  region: 'auto',
  customAccent: undefined,
  textScale: '100',
  weekStart: 'mon',
  posters: 'show',
}

/** Allowed values per key (validation on load). */
export const ALLOWED: { [K in keyof Settings]?: readonly Settings[K][] } = {
  theme: ['cyanotype', 'matinee', 'magichour', 'screening'],
  mode: ['light', 'dark', 'system'],
  accent: ['1', '2', '3', '4', 'custom'],
  type: ['bookish', 'arthouse', 'bauhaus', 'mincho'],
  corners: ['square', 'ticket', 'arch'],
  density: ['comfortable', 'compact'],
  texture: ['on', 'off'],
  rating: ['stars', 'ten', 'like'],
  originals: ['show', 'hide', 'different'],
  display: ['grid', 'shelf', 'list'],
  textScale: ['100', '115', '130'],
  weekStart: ['mon', 'sun'],
  posters: ['show', 'hide'],
}

export const STORAGE_KEY = 'intertitle-settings'
/** Pre-computed custom accent vars for the pre-paint script in index.html. */
export const UA_STORAGE_KEY = 'intertitle-ua'

/** Validate anything (parsed JSON) into Settings. */
export function validateSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULTS }
  if (!raw || typeof raw !== 'object') return out
  const r = raw as Record<string, unknown>
  for (const k of Object.keys(ALLOWED) as (keyof Settings)[]) {
    const allowed = ALLOWED[k] as readonly unknown[] | undefined
    if (allowed && allowed.includes(r[k])) (out as unknown as Record<string, unknown>)[k] = r[k]
  }
  if (typeof r.region === 'string' && (r.region === 'auto' || /^[A-Z]{2}$/.test(r.region))) out.region = r.region
  if (typeof r.customAccent === 'string' && isHex(r.customAccent)) out.customAccent = r.customAccent.toUpperCase()
  if (out.accent === 'custom' && !out.customAccent) out.accent = '1'
  return out
}

const listeners = new Set<() => void>()
let current: Settings = load()

function load(): Settings {
  if (!hasDOM) return { ...DEFAULTS }
  try {
    return validateSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'))
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* storage blocked */
    }
    return { ...DEFAULTS }
  }
}

const darkQuery = hasDOM ? window.matchMedia('(prefers-color-scheme: dark)') : null

/** The mode actually showing (resolves 'system'). */
export function resolvedMode(s: Settings = current): 'light' | 'dark' {
  return s.mode === 'system' ? (darkQuery?.matches ? 'dark' : 'light') : s.mode
}

/** Hairline or seal stamp, from the edition (spec §11.1). */
export const stampStyle = (s: Settings = current): StampStyle => EDITIONS[s.theme].stamp

/** Only the active type pairing's extra fonts are downloaded (bookish ships in index.html). */
const PAIRING_FONTS: Partial<Record<Settings['type'], string>> = {
  arthouse: 'Bodoni+Moda:ital,opsz,wght@0,6..96,400..900;1,6..96,400..900',
  mincho: 'Shippori+Mincho+B1:wght@400;500;600&family=Zen+Kaku+Gothic+New:wght@400;500',
}
export function loadPairingFonts(type: Settings['type']) {
  if (!hasDOM) return
  const family = PAIRING_FONTS[type]
  if (!family || document.getElementById(`font-${type}`)) return
  const link = Object.assign(document.createElement('link'), {
    id: `font-${type}`,
    rel: 'stylesheet',
    href: `https://fonts.googleapis.com/css2?family=${family}&display=swap`,
  })
  document.head.appendChild(link)
}

const UA_VARS = ['--ua-light', '--ua-light-on', '--ua-dark', '--ua-dark-on'] as const

export function applySettings(s: Settings) {
  if (!hasDOM) return
  loadPairingFonts(s.type)
  const root = document.documentElement
  root.dataset.theme = s.theme
  root.dataset.mode = resolvedMode(s)
  root.dataset.accent = s.accent
  root.dataset.type = s.type
  root.dataset.corners = s.corners
  root.dataset.density = s.density
  root.dataset.texture = s.texture
  root.dataset.rating = s.rating
  root.dataset.originals = s.originals
  root.dataset.display = s.display
  root.dataset.textScale = s.textScale
  root.dataset.posters = s.posters
  if (s.accent === 'custom' && s.customAccent) {
    const vars = customAccentVars(s.customAccent, s.theme)
    for (const k of UA_VARS) root.style.setProperty(k, vars[k])
    try {
      localStorage.setItem(UA_STORAGE_KEY, JSON.stringify(vars))
    } catch {
      /* ignore */
    }
  } else {
    for (const k of UA_VARS) root.style.removeProperty(k)
    try {
      localStorage.removeItem(UA_STORAGE_KEY)
    } catch {
      /* ignore */
    }
  }
  // Keep the phone's status bar colour in step with the paper.
  const bg = getComputedStyle(root).getPropertyValue('--color-bg').trim()
  if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
}

function commit(next: Settings) {
  current = next
  if (hasDOM) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, ...current }))
    } catch {
      /* private mode / storage full: still apply for this session */
    }
  }
  applySettings(current)
  listeners.forEach((l) => l())
}

export function setSettings(patch: Partial<Settings>) {
  commit(validateSettings({ ...current, ...patch }))
}

/** Synchronous read (outside React). */
export const getSettings = (): Settings => current

/** The refinements an edition sets (spec §11.1). */
export function editionDefaults(theme: Theme): Pick<Settings, 'theme' | 'mode' | 'accent' | 'type' | 'corners' | 'density' | 'display' | 'rating' | 'texture' | 'originals'> {
  const d = EDITIONS[theme].defaults
  return { theme, mode: d.mode, accent: '1', type: d.type, corners: d.corners, density: 'comfortable', display: d.display, rating: d.rating, texture: defaultTexture(), originals: 'different' }
}

/**
 * The mode an edition arrives in: its own default, except that a Light or Dark
 * you chose yourself (one that differs from the current edition's own default,
 * so Screening Room's built-in dark doesn't count) is kept by the editions that
 * follow the system anyway. Screening Room is a dark stage by default and keeps it.
 */
export function arrivalMode(theme: Theme, chosen: Settings['mode'], from: Theme): Settings['mode'] {
  const d = EDITIONS[theme].defaults.mode
  const explicit = chosen !== 'system' && chosen !== EDITIONS[from].defaults.mode
  return d === 'system' && explicit ? chosen : d
}

/** Pick an edition (onboarding step 2, top of Settings): applies its tuned defaults. */
export function chooseEdition(theme: Theme) {
  setSettings({ ...editionDefaults(theme), mode: arrivalMode(theme, current.mode, current.theme), customAccent: current.customAccent })
}

/** "Reset to edition": every refinement back to the edition's defaults. Text size, region, week start are kept. */
export function resetToEdition() {
  setSettings(editionDefaults(current.theme))
}

if (darkQuery) darkQuery.addEventListener('change', () => current.mode === 'system' && applySettings(current))
applySettings(current)

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** React hook: const [settings, set] = useSettings() */
export function useSettings() {
  const s = useSyncExternalStore(subscribe, () => current, () => current)
  return [s, setSettings] as const
}

/** React hook for the resolved light/dark mode (follows the OS in 'system'). */
export function useResolvedMode(): 'light' | 'dark' {
  const [s] = useSettings()
  const sysDark = useSyncExternalStore(
    (cb) => {
      darkQuery?.addEventListener('change', cb)
      return () => darkQuery?.removeEventListener('change', cb)
    },
    () => !!darkQuery?.matches,
    () => false,
  )
  return s.mode === 'system' ? (sysDark ? 'dark' : 'light') : s.mode
}
