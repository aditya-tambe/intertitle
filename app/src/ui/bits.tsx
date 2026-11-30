/**
 * Small typographic pieces: Marker, ChapterMark, VisuallyHidden, Arch,
 * SectionHeader, LeaderRing, Skeleton, Ledger/LedgerRow, SyncDot.
 */
import type { ReactNode } from 'react'
import type { SyncStatus } from '../lib/syncStatus'

/** The Marker (spec §1): one opaque block behind ONE word or numeral, at most one per screen. */
export function Marker({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`marker ${className}`}>{children}</span>
}

/** A 40×1 ink rule 12px under screen titles and the wordmark. */
export function ChapterMark({ centered, className = '' }: { centered?: boolean; className?: string }) {
  return <hr className={`chapter-mark${centered ? ' is-centered' : ''} ${className}`} aria-hidden="true" />
}

export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="vh">{children}</span>
}

/**
 * The Arch (spec §4.3): a 1px hairline portal — semicircle head, straight legs,
 * no fill, content clipped by the curve. Used for the masthead, Year card,
 * empty states. Pass `atmosphere` for the Cyanotype beam / Magic Hour shadows.
 */
export function Arch({ children, className = '', atmosphere = false, as: Tag = 'div' }: { children?: ReactNode; className?: string; atmosphere?: boolean; as?: 'div' | 'section' | 'figure' }) {
  return (
    <div className="arch-wrap">
      <Tag className={`arch ${className}`}>
        {atmosphere && (
          <div className="arch-clip" aria-hidden="true">
            <div className="atmos-beam" />
            <div className="atmos-shadow" />
          </div>
        )}
        <div className="relative">{children}</div>
      </Tag>
    </div>
  )
}

/** A section head: `LABEL` left, an aside (caption or control) right, a hairline under. */
export function SectionHeader({ label, aside, id, className = '', as: H = 'h2' }: { label: ReactNode; aside?: ReactNode; id?: string; className?: string; as?: 'h2' | 'h3' }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 border-b border-rule pb-2.5 ${className}`}>
      <H id={id} className="type-label text-ink-2">
        {label}
      </H>
      {aside && <div className="type-caption text-muted">{aside}</div>}
    </div>
  )
}

/** The leader ring (spec §4.3): loading spinner (no digit) or the onboarding step counter. */
export function LeaderRing({ size = 24, digit, label = 'Loading' }: { size?: 24 | 48; digit?: number | string; label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <span className={`leader-ring${size === 48 ? ' is-lg' : ''}`} aria-hidden="true">
        {digit != null && <span className="lr-digit">{digit}</span>}
      </span>
      <span className="vh">{label}</span>
    </span>
  )
}

/** Skeletons are 45° hatch fills in cover / row / text shapes. No shimmer. */
export function Skeleton({ shape = 'row', count = 1, className = '' }: { shape?: 'cover' | 'row' | 'text'; count?: number; className?: string }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden="true" className={`skeleton-${shape} ${className}`} />
      ))}
    </>
  )
}

/** Ledger table (detail §12.7, settings): LABEL + value rows on hairlines, label column 112. */
export function Ledger({ children, className = '', label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <dl className={`ledger ${className}`} aria-label={label}>
      {children}
    </dl>
  )
}

export function LedgerRow({ label, children, stack, className = '' }: { label: ReactNode; children: ReactNode; stack?: boolean; className?: string }) {
  return (
    <div className={`ledger-row${stack ? ' is-stack' : ''} ${className}`}>
      <dt className="type-label text-ink-2">{label}</dt>
      <dd className="m-0 min-w-0 type-body text-ink">{children}</dd>
    </div>
  )
}

/** The 6px sync dot (filled = synced, ring = pending/offline, danger = paused). aria-hidden: the words carry the state. */
export function SyncDot({ status, className = '' }: { status: SyncStatus; className?: string }) {
  const kind = status.state === 'error' ? ' is-error' : status.state === 'idle' ? '' : status.state === 'off' ? ' is-ring' : ' is-ring'
  return <span aria-hidden="true" className={`sync-dot${kind} ${className}`} />
}
