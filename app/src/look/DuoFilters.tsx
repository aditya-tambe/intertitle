/**
 * Screen-print filters, rendered once by the app shell. #duo is the live pair (palette.ts rewrites its map on every
 * reprint); #duo-0…4 are fixed pairs for film pages and year cards printed in their own colours.
 * img.duo { filter: url(#duo) } (base.css) and .film[data-pal="n"] img.duo { filter: url(#duo-n) } use them.
 */
import { memo, useLayoutEffect } from 'react'
import { getSettings } from '../settings/settings'
import { PALETTES } from './palettes'
import { bootPalette, duoTables } from './palette'
import { installDuoLevels } from './duoLevels'

function Filter({ id, pal, tables }: { id: string; pal: string; tables: [string, string, string] }) {
  return (
    <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feColorMatrix type="matrix" values=".30 .55 .15 0 0  .30 .55 .15 0 0  .30 .55 .15 0 0  0 0 0 1 0" />
      <feComponentTransfer>
        <feFuncR type="linear" slope="1.45" intercept="-.2" />
        <feFuncG type="linear" slope="1.45" intercept="-.2" />
        <feFuncB type="linear" slope="1.45" intercept="-.2" />
      </feComponentTransfer>
      <feComponentTransfer className="duo-map" data-pal={pal}>
        <feFuncR type="discrete" tableValues={tables[0]} />
        <feFuncG type="discrete" tableValues={tables[1]} />
        <feFuncB type="discrete" tableValues={tables[2]} />
      </feComponentTransfer>
    </filter>
  )
}

export const DuoFilters = memo(function DuoFilters() {
  // rendered once with the saved pair; afterwards palette.ts owns the live map's attributes
  const n = getSettings().palette
  const p = PALETTES[n]
  useLayoutEffect(() => {
    bootPalette()
    installDuoLevels()
  }, [])
  return (
    <svg className="defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs id="filter-defs">
        <Filter id="duo" pal="live" tables={duoTables(n)} />
        <filter id="flat-paper" colorInterpolationFilters="sRGB">
          <feFlood className="flood" data-k="paper" floodColor={p.paper} />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
        <filter id="flat-ink" colorInterpolationFilters="sRGB">
          <feFlood className="flood" data-k="ink" floodColor={p.ink} />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
        {PALETTES.map((_, i) => (
          <Filter id={`duo-${i}`} pal={String(i)} tables={duoTables(i)} key={i} />
        ))}
      </defs>
    </svg>
  )
})
