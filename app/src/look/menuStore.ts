/**
 * The one pop menu (ui.js openMenu / closeMenu): grows from the press point, items step in, exits in 120ms.
 *   openMenu([{ label: 'log it', icon: 'plus', run: () => … }], { at: buttonEl | { x, y }, title: 'Heat' })
 * Items may include { section: 'sort by' } headings (lib.js sectionMenu). <PopMenuHost/> renders it.
 */
import type { ReactNode } from 'react'
import type { IconName } from './Icon'

export interface MenuAction {
  label: string
  icon?: IconName | ReactNode
  run: () => void
  /** A choice among options (sort, filter): true/false makes it a menuitemradio with a drawn ✓, so the
   *  state is spoken as "checked" instead of a ✓ glued to the label. Leave undefined for plain actions. */
  checked?: boolean
  /** Spoken name when the label is glyphs (star ratings: starWords(n)). */
  ariaLabel?: string
}
export interface MenuSection {
  section: string
}
export type MenuItem = MenuAction | MenuSection
export interface MenuOptions {
  /** Anchor: an element (opens under it) or a point (long-press / right-click position). Default: screen centre. */
  at?: Element | { x: number; y: number } | null
  /** Title line (a film's name). */
  title?: string
}
export interface MenuState {
  n: number
  items: MenuItem[]
  opts: MenuOptions
  opener: Element | null
}

let state: MenuState | null = null
let seq = 0
const listeners = new Set<() => void>()
export const menuSnapshot = () => state
export function subscribeMenu(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export const isMenuAction = (it: MenuItem): it is MenuAction => 'run' in it

let lastOpener: Element | null = null
export function openMenu(items: MenuItem[], opts: MenuOptions = {}) {
  const m = document.getElementById('popmenu')
  const ae = document.activeElement
  const opener = m && ae && m.contains(ae) ? lastOpener : ae
  lastOpener = opener
  state = { n: ++seq, items, opts, opener }
  listeners.forEach((l) => l())
}

type CloseImpl = (refocus: boolean, instant: boolean) => boolean
let closeImpl: CloseImpl | null = null
export const registerMenuClose = (fn: CloseImpl | null) => {
  closeImpl = fn
}
/** Close the menu. Returns true if one was open (Esc uses it: menu first, then log, then search). */
export function closeMenu(refocus = true, { instant = false }: { instant?: boolean } = {}): boolean {
  return closeImpl ? closeImpl(refocus, instant) : false
}
/** True while the menu is showing (and not on its way out). */
export function menuOpen(): boolean {
  const m = document.getElementById('popmenu')
  return !!m && !m.hidden && !m.dataset.closing
}
