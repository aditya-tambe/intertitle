/**
 * Keyword tags (spec §7): pills in Arch corners (the only pills), boxed in
 * Ticket / Square. As a button it toggles (aria-pressed) — e.g. diary filters.
 */
import type { ReactNode } from 'react'
import { Icon } from './Icon'

export interface TagProps {
  children: ReactNode
  /** Makes it a toggle button. */
  onClick?: () => void
  selected?: boolean
  /** Shows a small × that calls onRemove. */
  onRemove?: () => void
  removeLabel?: string
  className?: string
}

export function Tag({ children, onClick, selected, onRemove, removeLabel, className = '' }: TagProps) {
  if (onClick)
    return (
      <button type="button" className={`tag ${className}`} aria-pressed={selected ?? undefined} onClick={onClick}>
        {children}
      </button>
    )
  return (
    <span className={`tag ${className}`}>
      {children}
      {onRemove && (
        <button type="button" className="tag-x" onClick={onRemove} aria-label={removeLabel ?? `Remove ${typeof children === 'string' ? children : 'tag'}`}>
          <Icon name="close" size={16} />
        </button>
      )}
    </span>
  )
}
