/** Row furniture for search and pick lists (F1). Not components, so fast refresh stays happy. */
import type { ReactNode } from 'react'
import { surname } from '../../lib/text'
import { macronSafe } from '../../ui/Names'
import './log.css'

/** "1957 · Dir. Kurosawa [FILM]": year, director (or creator), then the boxed type badge. */
export function mediaCaption(m: { type: 'movie' | 'tv'; year?: number; directors?: string[] }, extra?: ReactNode): ReactNode {
  const dir = m.directors?.[0]
  const bits = [m.year ? String(m.year) : null, dir ? (m.type === 'tv' ? surname(dir) : `Dir. ${surname(dir)}`) : null].filter(Boolean).join(' · ')
  return (
    <>
      {macronSafe(bits)}
      {bits ? ' ' : ''}
      <span className="lg-badge">{m.type === 'tv' ? 'Show' : 'Film'}</span>
      {extra}
    </>
  )
}
