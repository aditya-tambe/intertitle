/**
 * The accession stamp (spec §4.3, §10, §12.5): the log confirmation.
 * Hairline: a double box in accent-text, rotated −6°, on four short lines
 * ACCESSIONED / No. 0413 / 29 NOV / UNDO. Seal (Matinée, Screening Room): a
 * 28px seal with the portal monogram beside the same text in ink, −4°.
 * Scales 1.3 → 1 with settle in --dur-stamp (in place under reduced motion).
 * Undo stays live until unmount. The save is announced by the host's own
 * persistent live region (a role=status inserted with its text already in it
 * is often not spoken); pass `live` for a standalone stamp that should be one.
 */
import { useEffect, useRef } from 'react'
import { stampStyle, useSettings } from '../settings/settings'
import { formatStampDate, today, type LocalDate } from '../lib/dates'
import { pad4 } from '../lib/text'
import type { StampStyle } from '../lib/editions'
import { Monogram } from './Monogram'

export interface StampProps {
  accession: number
  /** Watched date shown on the stamp (default today). */
  date?: LocalDate
  /** Show the Undo link inside the stamp. */
  onUndo?: () => void
  /** Called when the stamp-in animation has finished (immediately under reduced motion). */
  onDone?: () => void
  /** Default: the edition's stamp style. */
  variant?: StampStyle
  /** Play the stamp-in animation (default true). */
  animate?: boolean
  /** Add the year to the date line (film detail "last logged"). */
  withYear?: boolean
  /** Make the stamp itself a role=status (default false: the host announces). */
  live?: boolean
  className?: string
}

export function Stamp({ accession, date, onUndo, onDone, variant, animate = true, withYear, live = false, className = '' }: StampProps) {
  const [settings] = useSettings()
  const v = variant ?? stampStyle(settings)
  const d = date ?? today()
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])
  useEffect(() => {
    if (!animate) done.current?.()
  }, [animate])

  const lines = (
    <span className="stamp-lines">
      <span>Accessioned</span>
      <span className="stamp-no">No. {pad4(accession)}</span>
      <span>
        {formatStampDate(d)}
        {withYear ? ` ${d.slice(0, 4)}` : ''}
      </span>
      {onUndo && (
        <button type="button" className="undo" onClick={onUndo} aria-label={`Undo, remove accession number ${accession}`}>
          Undo
        </button>
      )}
    </span>
  )
  return (
    <div role={live ? 'status' : undefined} className={`stamp${v === 'seal' ? ' is-seal' : ''}${animate ? ' is-in' : ''} ${className}`} onAnimationEnd={() => done.current?.()}>
      {v === 'seal' && (
        <span className="seal-mark" aria-hidden="true">
          <Monogram size={22} />
        </span>
      )}
      {lines}
    </div>
  )
}
