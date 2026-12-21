/**
 * "Make it yours" settings. They live in localStorage (not IndexedDB) because they must be readable
 * synchronously before the first paint; index.html has a tiny inline script that applies the look early
 * (palette vars, tone, grain, reduced motion, theme-color) so there's no flash.
 *
 * Stored versioned ({ v: 3, … }); every value is validated on load and anything unknown falls back to its
 * default. v1 "editions" fields (theme, mode, accent, type, corners, density, texture, display, customAccent)
 * are still read and kept in the type so old saves migrate, but they no longer affect the look.
 *
 * On <html>: data-tone="calm|loud", .grain, .rm (motion), data-rating, data-originals, data-text-scale,
 * data-posters, and the palette's CSS vars (written by look/palette.ts once it has loaded; before that, here).
 */
import { useSyncExternalStore } from 'react'
import { type Corners, type Display, type RatingMode, type Theme, type TypePairing } from '../lib/editions'
import { PALETTES, PALETTE_KEYS, cssVar, isPaletteIndex, type PaletteIndex } from '../look/palettes'

export type Tone = 'calm' | 'loud'
export type MotionPref = 'system' | 'full' | 'reduce'

export interface Settings {
  /* ---- the look (v2) ---- */
  /** The app's two-ink pair, 0..4 (look/palettes.ts). 0 = matinee. */
  palette: PaletteIndex
  /** Volume: calm (f-calm, default) or loud (e-app). */
  tone: Tone
  /** 'system' follows prefers-reduced-motion. */
  motion: MotionPref
  /** Paper grain on blocks and chrome. */
  grain: boolean
  /** Film pages print in the pair nearest their poster's hue, instead of yours. Off unless asked for: one app, one pair. */
  autoColour: boolean
  /** Vibration on taps (only after the first user gesture). */
  haptics: boolean

  /* ---- kept from v1 ---- */
  rating: RatingMode
  originals: 'show' | 'hide' | 'different'
  /** ISO-3166 alpha-2 for watch providers, or 'auto' (from the browser language). */
  region: string
  textScale: '100' | '115' | '130'
  weekStart: 'mon' | 'sun'
  /** 'hide' = always draw placeholder posters instead of TMDB art. */
  posters: 'show' | 'hide'

  /* ---- v1 editions: read for migration only, never applied ---- */
  /** @deprecated v1 edition; ignored by the look. */
  theme: Theme
  /** @deprecated v1 light/dark; ignored. */
  mode: 'light' | 'dark' | 'system'
  /** @deprecated v1 accent; ignored. */
  accent: '1' | '2' | '3' | '4' | 'custom'
  /** @deprecated v1 type pairing; ignored. */
  type: TypePairing
  /** @deprecated v1 corners; ignored. */
  corners: Corners
  /** @deprecated v1 density; ignored. */
  density: 'comfortable' | 'compact'
  /** @deprecated v1 texture; migrated into `grain`. */
  texture: 'on' | 'off'
  /** @deprecated v1 collection display; ignored. */
  display: Display
  /** @deprecated v1 custom accent; ignored. */
  customAccent?: string
}

const hasDOM = typeof window !== 'undefined' && typeof document !== 'undefined'

/** Grain defaults off under reduced transparency or Save-Data. */
export function defaultGrain(): boolean {
  if (!hasDOM) return true
  try {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
    if (window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches) return false
    if (nav.connection?.saveData) return false
  } catch {
    /* ignore */
  }
  return true
}

export const DEFAULTS: Settings = {
  palette: 0,
  tone: 'calm',
  motion: 'system',
  grain: defaultGrain(),
  autoColour: false,
  haptics: true,
  rating: 'stars',
  originals: 'different',
  region: 'auto',
  textScale: '100',
  weekStart: 'mon',
  posters: 'show',
  theme: 'cyanotype',
  mode: 'system',
  accent: '1',
  type: 'bookish',
  corners: 'arch',
  density: 'comfortable',
  texture: 'on',
  display: 'shelf',
  customAccent: undefined,
}

/** Allowed values per enumerated key (validation on load). */
export const ALLOWED: { [K in keyof Settings]?: readonly Settings[K][] } = {
  palette: [0, 1, 2, 3, 4],
  tone: ['calm', 'loud'],
  motion: ['system', 'full', 'reduce'],
  grain: [true, false],
  autoColour: [true, false],
  haptics: [true, false],
  rating: ['stars', 'ten', 'like'],
  originals: ['show', 'hide', 'different'],
  textScale: ['100', '115', '130'],
  weekStart: ['mon', 'sun'],
  posters: ['show', 'hide'],
  theme: ['cyanotype', 'matinee', 'magichour', 'screening'],
  mode: ['light', 'dark', 'system'],
  accent: ['1', '2', '3', '4', 'custom'],
  type: ['bookish', 'arthouse', 'bauhaus', 'mincho'],
  corners: ['square', 'ticket', 'arch'],
  density: ['comfortable', 'compact'],
  texture: ['on', 'off'],
  display: ['grid', 'shelf', 'list'],
}

export const STORAGE_KEY = 'intertitle-settings'
export const STORAGE_VERSION = 3

/**
 * Older saves, brought up to date before they're validated. Before v3 every film page picked its own pair by default,
 * so a saved `true` there was never a choice: drop it, and those readers get one pair everywhere too.
 */
export function migrateSettings(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw
  const { v, ...rest } = raw as Record<string, unknown>
  if (!(typeof v === 'number' && v >= 3)) delete rest.autoColour
  return rest
}

/** Validate anything (parsed JSON) into Settings. */
export function validateSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULTS }
  if (!raw || typeof raw !== 'object') return out
  const r = raw as Record<string, unknown>
  for (const k of Object.keys(ALLOWED) as (keyof Settings)[]) {
    const allowed = ALLOWED[k] as readonly unknown[] | undefined
    if (allowed && allowed.includes(r[k])) (out as unknown as Record<string, unknown>)[k] = r[k]
  }
  if (!isPaletteIndex(out.palette)) out.palette = 0
  if (typeof r.region === 'string' && (r.region === 'auto' || /^[A-Z]{2}$/.test(r.region))) out.region = r.region
  if (typeof r.customAccent === 'string' && /^#[0-9a-f]{6}$/i.test(r.customAccent)) out.customAccent = r.customAccent.toUpperCase()
  // v1 → v2: a reader who switched the paper texture off keeps the grain off
  if (typeof r.grain !== 'boolean' && r.texture === 'off') out.grain = false
  return out
}

const listeners = new Set<() => void>()
let current: Settings = load()

function load(): Settings {
  if (!hasDOM) return { ...DEFAULTS }
  try {
    return validateSettings(migrateSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')))
  } catch {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* storage blocked */
    }
    return { ...DEFAULTS }
  }
}

/* ---------------- motion ---------------- */
const reducedQuery = hasDOM && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null

/** True when motion should be off: the setting says so, or 'system' and the OS asks for less. */
export function prefersReducedMotion(s: Settings = current): boolean {
  return s.motion === 'reduce' || (s.motion === 'system' && !!reducedQuery?.matches)
}

/* ---------------- palette hand-off ---------------- */
/**
 * look/palette.ts registers itself here so a palette change made anywhere (settings screen, another tab)
 * is reprinted by the palette engine (squeegee wipe, shell state). Until it registers, the vars are written
 * straight onto <html>.
 */
type PaletteApplier = (n: PaletteIndex, prev: PaletteIndex | null) => void
let paletteApplier: PaletteApplier | null = null
let appliedPalette: PaletteIndex | null = null
export function registerPaletteApplier(fn: PaletteApplier) {
  paletteApplier = fn
}

function writePaletteVars(n: PaletteIndex) {
  const root = document.documentElement
  const p = PALETTES[n]
  for (const k of PALETTE_KEYS) root.style.setProperty(cssVar(k), p[k])
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', current.tone === 'loud' ? p.deep : p.paper)
}

export function applySettings(s: Settings) {
  if (!hasDOM) return
  const root = document.documentElement
  root.dataset.tone = s.tone
  root.classList.toggle('grain', s.grain)
  root.classList.toggle('rm', prefersReducedMotion(s))
  root.dataset.rating = s.rating
  root.dataset.originals = s.originals
  root.dataset.textScale = s.textScale
  root.dataset.posters = s.posters
  if (s.palette !== appliedPalette) {
    const prev = appliedPalette
    appliedPalette = s.palette
    if (paletteApplier) paletteApplier(s.palette, prev)
    else writePaletteVars(s.palette)
  }
}

function commit(next: Settings) {
  current = next
  if (hasDOM) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: STORAGE_VERSION, ...current }))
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

export const subscribeSettings = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** React hook: const [settings, set] = useSettings() */
export function useSettings() {
  const s = useSyncExternalStore(subscribeSettings, () => current, () => current)
  return [s, setSettings] as const
}

if (reducedQuery) reducedQuery.addEventListener('change', () => applySettings(current))
if (hasDOM) {
  // another tab changed the settings: follow it
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return
    current = load()
    applySettings(current)
    listeners.forEach((l) => l())
  })
}
applySettings(current)
