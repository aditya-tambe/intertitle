/**
 * Review textarea (spec §12.2): body-serif on sunken, 1px rule frame, ruled
 * lines every 26px aligned to the line height, at least 4 lines.
 */
import { forwardRef, useId, type TextareaHTMLAttributes } from 'react'

export interface ReviewFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> {
  value: string
  onChange: (value: string) => void
  label?: string
  hideLabel?: boolean
}

export const ReviewField = forwardRef<HTMLTextAreaElement, ReviewFieldProps>(function ReviewField(
  { value, onChange, label = 'Review', hideLabel = true, placeholder = 'Write a few words…', rows = 4, className = '', id, ...rest },
  ref,
) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <div className={`field ${className}`}>
      <label htmlFor={fid} className={hideLabel ? 'vh' : 'field-label'}>
        {label}
      </label>
      <textarea ref={ref} id={fid} className="ruled" rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} {...rest} />
    </div>
  )
})
