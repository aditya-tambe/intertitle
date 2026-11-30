/**
 * Keeps <meta name="theme-color"> on the edition's paper, so the installed
 * PWA's status bar / title bar matches Blueprint Night, Dusk, Screening Room…
 * instead of always showing the manifest's Cyanotype cream.
 */
import { useEffect } from 'react'
import { useResolvedMode, useSettings } from '../../settings/settings'

export function useThemeColorMeta() {
  const [s] = useSettings()
  const mode = useResolvedMode()
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (!meta) return
    // Custom properties compute with var() substituted, so this is the edition's hex.
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()
    if (bg) meta.setAttribute('content', bg)
  }, [s.theme, mode])
}
