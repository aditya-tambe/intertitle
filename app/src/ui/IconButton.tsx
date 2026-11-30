/** Icon button (spec §12.1): 44×44 hit, 24px icon (20 in lists), no border. Always labelled. */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon, type IconName } from './Icon'

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Accessible name (required). */
  label: string
  icon: IconName | ReactNode
  size?: 16 | 20 | 24
  /** Render as a router link instead of a button. */
  to?: string
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, size = 24, to, className = '', type = 'button', ...rest },
  ref,
) {
  const glyph = typeof icon === 'string' ? <Icon name={icon as IconName} size={size} /> : icon
  if (to)
    return (
      <Link to={to} aria-label={label} className={`icon-btn ${className}`}>
        {glyph}
      </Link>
    )
  return (
    <button ref={ref} type={type} aria-label={label} className={`icon-btn ${className}`} {...rest}>
      {glyph}
    </button>
  )
})
