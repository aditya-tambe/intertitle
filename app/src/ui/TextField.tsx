/**
 * Text field (spec §12.2): 48 tall, no box, a 1px rule-strong ledger line,
 * a label caption 8px above. Focus: 2px focus line + shadow. Error: danger
 * line + caption with the error icon (never colour alone).
 */
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { Icon } from './Icon'

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string | null
  hint?: ReactNode
  /** Hide the visible label (still the accessible name). */
  hideLabel?: boolean
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, value, onChange, error, hint, hideLabel, className = '', id, ...rest },
  ref,
) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <div className={`field${error ? ' is-error' : ''} ${className}`}>
      <label htmlFor={fid} className={hideLabel ? 'vh' : 'field-label'}>
        {label}
      </label>
      <input
        ref={ref}
        id={fid}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fid}-err` : hint ? `${fid}-hint` : undefined}
        {...rest}
      />
      {error ? (
        <p id={`${fid}-err`} className="field-error">
          <Icon name="error" size={16} />
          {error}
        </p>
      ) : hint ? (
        <p id={`${fid}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  )
})
