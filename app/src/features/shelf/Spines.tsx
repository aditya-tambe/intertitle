/**
 * Spines on planks (mockup shelf.js spinesHTML): width from runtime, height from rating, fills cycling through the
 * pair; a bookend on the first plank and the last spine of a long final plank leans. Links to the film page; the
 * screen's own long-press / right-click menu finds them by .spine[data-key].
 */
import { Link } from 'react-router'
import { detailPathForKey } from '../../lib/routes'
import type { ShelfEntry } from './model'

const FILLS = ['ink', 'pop', 'deep', 'paper', 'ink', 'deep', 'pop'] as const

export function Spines({ items, width }: { items: ShelfEntry[]; width: number }) {
  const avail = Math.max(260, width)
  // a phone packs the shelf tighter: narrower, shorter spines, and the bookend (scale.css) takes less room (E8)
  const small = width < 600
  const rows: [ShelfEntry, number][][] = []
  let row: [ShelfEntry, number][] = []
  let w = 0
  for (const s of items) {
    const rt = s.type === 'tv' ? 150 : s.media.runtime || 110
    const sw = small ? Math.round(Math.max(32, Math.min(48, rt / 3.4))) : Math.round(Math.max(34, Math.min(60, rt / 3.1)))
    if (w + sw + 4 > avail - (small ? (rows.length ? 20 : 48) : rows.length ? 70 : 120) && row.length) {
      rows.push(row)
      row = []
      w = 0
    }
    row.push([s, sw])
    w += sw + 4
  }
  if (row.length) rows.push(row)
  return (
    <>
      {rows.map((rw, ri) => (
        <div className="plank" role="list" key={ri}>
          {rw.map(([s, sw], i) => {
            const stars = s.rating != null ? s.rating / 2 : 0
            const h = small ? Math.round(130 + (stars || 2.5) * 13) : Math.round(150 + (stars || 2.5) * 16)
            const fill = FILLS[(s.media.tmdbId + i) % FILLS.length]
            const lean = i === rw.length - 1 && ri === rows.length - 1 && rw.length > 3
            const y = s.year ? `’${String(s.year).slice(2)}` : ''
            return (
              <Link
                role="listitem"
                className={`spine sp-${fill}${lean ? ' lean' : ''}`}
                to={detailPathForKey(s.key)}
                data-key={s.key}
                key={s.key}
                style={{ ['--sw' as string]: `${sw}px`, ['--sh' as string]: `${h}px`, ['--k' as string]: i }}
                aria-label={`${s.media.title}${s.year ? `, ${s.year}` : ''}${stars ? `, rated ${stars}` : ''}${s.liked ? ', loved' : ''}`}
              >
                <span className="sp-t">{s.media.title}</span>
                <span className="sp-y">{y}</span>
                {s.liked ? <span className="sp-dot" aria-hidden="true" /> : null}
              </Link>
            )
          })}
          {ri === 0 ? <span className="bookend" aria-hidden="true" /> : null}
        </div>
      ))}
    </>
  )
}
