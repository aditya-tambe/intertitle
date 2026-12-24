/**
 * What the log sheet remembers outside itself:
 *  - a preset for the next sheet opened on a title (the film page's heart opens it with "loved it" already on;
 *    the deck's "seen it" can open it on "some time ago"), since the overlay URL only carries the title;
 *  - the half-written draft, in sessionStorage, so a reload or a phone killing the tab in the background doesn't
 *    lose a review. It's dropped when you save or discard on purpose.
 */
import type { Draft } from './draft'

/* ---------------- preset ---------------- */

export type LogPreset = Partial<Pick<Draft, 'liked' | 'undated'>>

let preset: { key: string; p: LogPreset; at: number } | null = null

/** Start the next log sheet for `key` with these answers. Call it just before openLog({ mediaKey: key }). */
export function presetLog(key: string, p: LogPreset) {
  preset = { key, p, at: Date.now() }
}

/**
 * The preset for a sheet opening on `key`, if one was set a moment ago. It isn't consumed here (StrictMode runs
 * state initialisers twice); the sheet calls clearPreset once it has mounted.
 */
export function peekPreset(key: string | undefined, now = Date.now()): LogPreset | null {
  return preset && key && preset.key === key && now - preset.at < 10_000 ? preset.p : null
}

export function clearPreset() {
  preset = null
}

/* ---------------- the kept draft ---------------- */

const STORE = 'intertitle-log-draft'
/** A draft older than this is stale: you've moved on. */
const MAX_AGE = 24 * 36e5

interface Kept {
  sig: string
  at: number
  draft: Draft
}

const store = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null // storage blocked
  }
}

/** The kept draft for this sheet (`sig` = what it was opened on), from the stored text. Pure, for tests. */
export function parseKept(raw: string | null, sig: string, now = Date.now()): Draft | null {
  if (!raw) return null
  try {
    const k = JSON.parse(raw) as Partial<Kept>
    const d = k.draft
    if (k.sig !== sig || typeof k.at !== 'number' || now - k.at > MAX_AGE || !d) return null
    if (typeof d.key !== 'string' || typeof d.rating !== 'number' || typeof d.date !== 'string' || typeof d.review !== 'string' || !Array.isArray(d.tags)) return null
    return { ...d, liked: !!d.liked, undated: !!d.undated, spoilers: !!d.spoilers, rewatch: d.rewatch ?? null, unit: d.unit ?? null }
  } catch {
    return null
  }
}

export function keptDraft(sig: string): Draft | null {
  return parseKept(store()?.getItem(STORE) ?? null, sig)
}

export function keepDraft(sig: string, draft: Draft) {
  try {
    store()?.setItem(STORE, JSON.stringify({ sig, at: Date.now(), draft } satisfies Kept))
  } catch {
    /* full or blocked: the back-button guard still stands */
  }
}

/** Forget the kept draft (only this sheet's, unless `sig` is left out). */
export function dropKept(sig?: string) {
  const s = store()
  if (!s) return
  try {
    if (sig != null && (JSON.parse(s.getItem(STORE) ?? 'null') as Kept | null)?.sig !== sig) return
    s.removeItem(STORE)
  } catch {
    s.removeItem(STORE)
  }
}
