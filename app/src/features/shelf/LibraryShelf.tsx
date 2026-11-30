/**
 * The library shelf (spec §12.3, Plate V): a 1px hairline arch whose sides
 * drop straight down as the shelf's side rules. Inside, equal-height rows of
 * face-out covers with 1–2 spines between them (layoutShelf: seeded, every
 * media exactly once, a gap every 9, one lean in 12) on a rule-strong ledge.
 * Covers 132 / 112 (comfortable / compact) on phones, larger on wide screens
 * so 6–8 covers sit on a row. The first row starts below the curve, so no
 * cover corner ever crosses the arch line.
 * Rows mount in steps and skip paint while off-screen, for 1,000+ items.
 */
import { useMemo } from 'react'
import { layoutShelf } from '../../lib/covers'
import { useSettings } from '../../settings/settings'
import { ShelfRow } from '../../ui/ShelfRow'
import { useIncremental, useWidth } from './hooks'
import { archCapHeight, shelfCoverHeight, type ShelfEntry } from './model'

const ROW_PAD = 12 // .shelf-row's 6px padding on each side

export function LibraryShelf({ items, caption, resetKey }: { items: ShelfEntry[]; caption: string; resetKey: string }) {
  const [settings] = useSettings()
  const [ref, inner, outer] = useWidth<HTMLDivElement>()
  const coverH = shelfCoverHeight(inner, settings.density)
  const cap = archCapHeight(outer || 343)
  const media = useMemo(() => items.map((i) => i.media), [items])
  const accessions = useMemo(() => new Map(items.map((i) => [i.key, i.firstAccession])), [items])
  const rows = useMemo(
    () => (inner > 0 ? layoutShelf(media, { theme: settings.theme, coverHeight: coverH, maxWidth: inner - ROW_PAD }) : []),
    [media, settings.theme, coverH, inner],
  )
  const { count, sentinel, done } = useIncremental(rows.length, 12, `${resetKey}|${inner}|${coverH}`)

  return (
    <div className="arch-wrap">
      <section ref={ref} className="arch shelf-arch" style={{ paddingTop: cap }} aria-label={`Library shelf, ${caption}`}>
        <div className="shelf-arch-title" style={{ top: Math.round(cap * 0.36) }} aria-hidden="true">
          <p className="type-wordmark text-ink">Intertitle</p>
          <p className="type-label mt-2 text-ink-2">{caption}</p>
        </div>
        {rows.slice(0, count).map((row, i) => (
          <div key={i} className="shelf-rowbox" style={{ ['--shelf-cover-h' as string]: `${coverH}px` }}>
            <ShelfRow items={row} height={coverH} accessions={accessions} />
          </div>
        ))}
        {!done && <div ref={sentinel} className="shelf-sentinel" aria-hidden="true" />}
      </section>
    </div>
  )
}
