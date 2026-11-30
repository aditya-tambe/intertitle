/**
 * Buttons (spec §12.1).
 *  primary   — the ink bar (48, label caps). Never accent.
 *  secondary — the boxed hairline (40). `selected` draws the ink underline.
 *  quiet     — body text with an underline.
 *  cta       — the signature line-arrow CTA: "Log it ———›" (one per hero).
 *  danger    — destructive: danger text label in a hairline box (never a red fill).
 */
import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { LineArrow } from './LineArrow'

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'cta' | 'danger'

interface Common {
  variant?: ButtonVariant
  /** Full width (sheets). */
  block?: boolean
  /** Secondary: selected state (ink border + underline). */
  selected?: boolean
  /** CTA: arrow length (40 inline, 56 default, 96 hero) and the small caps variant. */
  arrow?: 28 | 40 | 56 | 96
  small?: boolean
  /** Leading icon (primary / secondary / quiet). */
  icon?: ReactNode
  children?: ReactNode
}

// oxlint-disable-next-line react/only-export-components -- class helper for links styled as buttons
export function buttonClass({ variant = 'secondary', block, selected, small }: Pick<Common, 'variant' | 'block' | 'selected' | 'small'>, extra = '') {
  const base =
    variant === 'cta' ? `cta${small ? ' is-sm' : ''}` : variant === 'quiet' ? 'btn-quiet' : `btn btn-${variant}${selected ? ' is-selected' : ''}`
  return `${base}${block ? ' btn-block' : ''} ${extra}`.trim()
}

function Inner({ variant, arrow, icon, children }: Common) {
  if (variant === 'cta')
    return (
      <>
        <span>{children}</span>
        <LineArrow length={arrow ?? 56} />
      </>
    )
  return (
    <>
      {icon}
      {children}
    </>
  )
}

export type ButtonProps = Common & ButtonHTMLAttributes<HTMLButtonElement>

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', block, selected, arrow, small, icon, className = '', type = 'button', children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClass({ variant, block, selected, small }, className)}
      aria-pressed={variant === 'secondary' && selected !== undefined ? selected : undefined}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      {...rest}
    >
      <Inner variant={variant} arrow={arrow} icon={icon}>
        {children}
      </Inner>
    </button>
  )
})

export type LinkButtonProps = Common & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string; replace?: boolean; state?: unknown }

/** A router link styled as a button (same variants). */
export function LinkButton({ to, replace, state, variant = 'secondary', block, selected, arrow, small, icon, className = '', children, ...rest }: LinkButtonProps) {
  return (
    <Link to={to} replace={replace} state={state} className={buttonClass({ variant, block, selected, small }, className)} {...rest}>
      <Inner variant={variant} arrow={arrow} icon={icon}>
        {children}
      </Inner>
    </Link>
  )
}
