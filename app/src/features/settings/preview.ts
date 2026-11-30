/** Helpers for the edition previews and the accent row (kept out of component files for fast refresh). */
import { useSyncExternalStore } from 'react'
import { EDITIONS, type Mode, type Theme } from '../../lib/editions'
import { arrivalMode, type Settings } from '../../settings/settings'

const darkQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

/** The OS light/dark preference (what "Follow system" resolves to). */
export function useSystemMode(): Mode {
  const dark = useSyncExternalStore(
    (cb) => {
      darkQuery?.addEventListener('change', cb)
      return () => darkQuery?.removeEventListener('change', cb)
    },
    () => !!darkQuery?.matches,
    () => false,
  )
  return dark ? 'dark' : 'light'
}

/**
 * The mode a card previews: what you'd see right after picking it (the current
 * mode for the current edition). `chosen` is the Mode setting: an explicit
 * Light or Dark carries over to the editions that follow the system
 * (chooseEdition / arrivalMode).
 */
export function previewMode(theme: Theme, current: Theme, currentMode: Mode, systemMode: Mode, chosen: Settings['mode'] = 'system'): Mode {
  if (theme === current) return currentMode
  const d = arrivalMode(theme, chosen, current)
  return d === 'system' ? systemMode : d
}

/** "Oxblood", or "Custom". */
export function accentName(s: Pick<Settings, 'accent' | 'theme'>): string {
  if (s.accent === 'custom') return 'Custom'
  return EDITIONS[s.theme].accents[Number(s.accent) - 1].name
}
