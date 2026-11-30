/**
 * Toggles (spec §12.2).
 *  Toggle       — the settings switch: two cells "ON | OFF", the active one inverted (role=switch).
 *  BoxedToggle  — Like / Rewatch: 48 tall boxed hairline, icon + label; ink-filled when on,
 *                 and the label changes ("LIKED", "REWATCH ✓") so state is never colour alone.
 *                 The accessible name stays the unpressed label ("Like"); aria-pressed carries
 *                 the state, so a screen reader says "Like, toggle button, pressed", not
 *                 "Liked, pressed".
 */
import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Accessible name (required). */
  label: string
  className?: string
}

export function Toggle({ checked, onChange, label, className = '' }: ToggleProps) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch ${className}`} onClick={() => onChange(!checked)}>
      <span aria-hidden="true">On</span>
      <span aria-hidden="true">Off</span>
    </button>
  )
}

export interface BoxedToggleProps {
  pressed: boolean
  onChange: (pressed: boolean) => void
  icon?: IconName
  label: ReactNode
  /** Label while pressed (default: label). Visual only: the accessible name stays `name`. */
  pressedLabel?: ReactNode
  /** Stable accessible name (default: `label` when it is a string). */
  name?: string
  className?: string
}

export function BoxedToggle({ pressed, onChange, icon, label, pressedLabel, name, className = '' }: BoxedToggleProps) {
  const accessible = name ?? (typeof label === 'string' ? label : undefined)
  return (
    <button type="button" aria-pressed={pressed} aria-label={accessible} className={`btoggle ${className}`} onClick={() => onChange(!pressed)}>
      {icon && <Icon name={icon} size={20} />}
      <span>{pressed ? (pressedLabel ?? label) : label}</span>
    </button>
  )
}
