/**
 * Watchlist notes: the one line that says why a title is on the list ("rahul said: watch it with the lights off").
 * editWatchNote(key) opens the small note sheet from anywhere (the want list's menu, a film page's toast); the sheet
 * itself (NoteSheet.tsx) loads on first use. The pure helpers here are tested in note.test.ts.
 */
import { menuSnapshot } from '../../look/menuStore'

/** Plenty for "who said so, where you saw it". */
export const NOTE_MAX = 140

/** What gets stored: one line, spaces squeezed, at most NOTE_MAX characters (never half an emoji). */
export function cleanNote(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim()
  if (s.length > NOTE_MAX) {
    s = s.slice(0, NOTE_MAX)
    // a cut through a surrogate pair would leave a lone half
    if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1)
    s = s.trimEnd()
  }
  return s
}

/** The counter under the field: quiet until it matters. */
export function noteLeft(text: string): string {
  const left = NOTE_MAX - text.length
  return left <= 0 ? 'that’s the lot.' : left <= 20 ? `${left} left` : ''
}

/** What the toast says after a save. */
export function noteToast(before: string, after: string): string {
  if (!after) return before ? 'note cleared.' : 'no note.'
  return before ? 'note changed.' : 'note kept.'
}

/** Open the note editor for a watchlist title. Safe to call from anywhere in the app; does nothing off the DOM. */
export function editWatchNote(mediaKey: string): void {
  if (typeof document === 'undefined') return
  // focus goes back where it came from: a menu item hands over the control that opened the menu
  let opener: Element | null = document.activeElement
  if (opener?.closest('#popmenu')) opener = menuSnapshot()?.opener ?? null
  const back = opener instanceof HTMLElement && opener !== document.body ? opener : null
  void import('./NoteSheet').then((m) => m.openNoteSheet(mediaKey, back))
}
