/**
 * The two flat-colour filters (#flat-paper, #flat-ink), rendered once by the app shell: they print a film's title logo
 * in one ink (the welcome's marquee). palette.ts repaints the floods on every reprint. Film art itself is never filtered.
 */
import { memo, useLayoutEffect } from 'react'
import { getSettings } from '../settings/settings'
import { PALETTES } from './palettes'
import { bootPalette } from './palette'

export const DuoFilters = memo(function DuoFilters() {
  // rendered once with the saved pair; afterwards palette.ts owns the floods
  const n = getSettings().palette
  const p = PALETTES[n]
  useLayoutEffect(() => {
    bootPalette()
  }, [])
  return (
    <svg className="defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs id="filter-defs">
        <filter id="flat-paper" colorInterpolationFilters="sRGB">
          <feFlood className="flood" data-k="paper" floodColor={p.paper} />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
        <filter id="flat-ink" colorInterpolationFilters="sRGB">
          <feFlood className="flood" data-k="ink" floodColor={p.ink} />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
      </defs>
    </svg>
  )
})
