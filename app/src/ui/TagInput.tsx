/**
 * Chip input with autocomplete (log sheet extras, entry editor).
 * Enter or comma adds; Backspace on an empty field removes the last tag;
 * suggestions (existing tags, e.g. from useAllTags()) filter as you type.
 * Tags are trimmed, lower-cased and de-duplicated.
 */
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { fold } from '../lib/text'
import { Tag } from './Tag'

export interface TagInputProps {
  value: string[]
  onChange: (tags: string[]) => void
  suggestions?: string[]
  label?: string
  placeholder?: string
  className?: string
}

// oxlint-disable-next-line react/only-export-components -- the tag rule lives next to its input
export const normaliseTag = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase()

export function TagInput({ value, onChange, suggestions = [], label = 'Tags', placeholder = 'Add a tag', className = '' }: TagInputProps) {
  const [text, setText] = useState('')
  const [active, setActive] = useState(-1)
  const id = useId()
  const matches = useMemo(() => {
    const q = fold(text)
    if (!q) return []
    return suggestions.filter((s) => !value.includes(s) && fold(s).includes(q)).slice(0, 6)
  }, [text, suggestions, value])

  const add = (raw: string) => {
    const t = normaliseTag(raw)
    if (t && !value.includes(t)) onChange([...value, t])
    setText('')
    setActive(-1)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      if (!text.trim() && e.key === 'Enter') return
      e.preventDefault()
      add(active >= 0 && matches[active] ? matches[active] : text)
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1))
    } else if (e.key === 'ArrowDown' && matches.length) {
      e.preventDefault()
      setActive((a) => (a + 1) % matches.length)
    } else if (e.key === 'ArrowUp' && matches.length) {
      e.preventDefault()
      setActive((a) => (a <= 0 ? matches.length - 1 : a - 1))
    } else if (e.key === 'Escape' && matches.length) {
      e.preventDefault()
      setText('')
    }
  }

  return (
    <div className={`field ${className}`}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={`${label} added`}>
          {value.map((t) => (
            <li key={t}>
              <Tag onRemove={() => onChange(value.filter((x) => x !== t))}>{t}</Tag>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <input
          id={id}
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value.replace(/,/g, ''))
            setActive(-1)
          }}
          onKeyDown={onKeyDown}
          onBlur={() => text.trim() && add(text)}
          role="combobox"
          aria-expanded={matches.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined}
          autoComplete="off"
          enterKeyHint="done"
        />
        {matches.length > 0 && (
          <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-10 border border-rule-strong bg-surface">
            {matches.map((m, i) => (
              <li
                key={m}
                id={`${id}-o${i}`}
                role="option"
                aria-selected={i === active}
                className={`flex min-h-hit cursor-pointer items-center px-3 type-body ${i === active ? 'bg-sunken' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault()
                  add(m)
                }}
              >
                {m}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
