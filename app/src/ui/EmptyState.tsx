/**
 * Empty state (spec §12.11): a small arch (240) holding the plate (160) and
 * its caption, then a quote line with ONE marker word, then a line-arrow CTA.
 *   <EmptyState plate={1} title="Every archive starts with one film." marker="film"
 *               body="…" action={{ label: 'Log a film', onClick }} />
 * On a tab root, the tab underline drops to ink for that screen (handled here
 * by setting --marker-tab on <html> while mounted).
 */
import { useEffect, type ReactNode } from 'react'
import { Button, LinkButton } from './Button'
import { Plate, type PlateIndex } from './Plate'

export interface EmptyAction {
  label: string
  onClick?: () => void
  to?: string
}

export interface EmptyStateProps {
  title: string
  /** The one word in `title` that carries the marker. */
  marker?: string
  body?: ReactNode
  action?: EmptyAction
  /** A second, quiet action. */
  secondary?: EmptyAction
  plate?: PlateIndex
  className?: string
}

function Title({ title, marker }: { title: string; marker?: string }) {
  if (!marker) return <>{title}</>
  const i = title.indexOf(marker)
  if (i < 0) return <>{title}</>
  return (
    <>
      {title.slice(0, i)}
      <span className="marker">{marker}</span>
      {title.slice(i + marker.length)}
    </>
  )
}

function ActionButton({ a, quiet }: { a: EmptyAction; quiet?: boolean }) {
  const variant = quiet ? 'quiet' : 'cta'
  return a.to ? (
    <LinkButton to={a.to} variant={variant}>
      {a.label}
    </LinkButton>
  ) : (
    <Button variant={variant} onClick={a.onClick}>
      {a.label}
    </Button>
  )
}

export function EmptyState({ title, marker, body, action, secondary, plate, className = '' }: EmptyStateProps) {
  useEffect(() => {
    if (!marker) return
    const root = document.documentElement
    root.style.setProperty('--marker-tab', 'var(--color-ink)')
    return () => {
      root.style.removeProperty('--marker-tab')
    }
  }, [marker])
  return (
    <section className={`empty ${className}`}>
      {plate != null && (
        <div className="arch empty-arch">
          <Plate index={plate} width={160} />
        </div>
      )}
      <p className="type-quote empty-quote text-ink">
        <Title title={title} marker={marker} />
      </p>
      {body && <div className="type-body max-w-[36ch] text-ink-2">{body}</div>}
      {(action || secondary) && (
        <div className="flex flex-col items-center gap-1">
          {action && <ActionButton a={action} />}
          {secondary && <ActionButton a={secondary} quiet />}
        </div>
      )}
    </section>
  )
}
