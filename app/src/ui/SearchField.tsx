/**
 * Search field (spec §12.2): a 20px lens on the left, a ledger line, and a
 * Clear icon button. Keep results in a sibling so typing re-renders only the
 * results, never this input (IME composition survives).
 */
import { forwardRef, useId, type InputHTMLAttributes } from 'react'
import { Icon } from './Icon'

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type'> {
  value: string
  onChange: (value: string) => void
  /** Accessible name (default "Search films and shows"). */
  label?: string
  onClear?: () => void
}

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { value, onChange, label = 'Search films and shows', placeholder = 'Search films and shows', onClear, className = '', id, ...rest },
  ref,
) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <div className={`search-field ${className}`} role="search">
      <Icon name="search" size={20} />
      <label htmlFor={fid} className="vh">
        {label}
      </label>
      <input
        ref={ref}
        id={fid}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        {...rest}
      />
      {value && (
        <button
          type="button"
          className="icon-btn"
          aria-label="Clear search"
          onClick={() => {
            onChange('')
            onClear?.()
          }}
        >
          <Icon name="close" size={20} />
        </button>
      )}
    </div>
  )
})
