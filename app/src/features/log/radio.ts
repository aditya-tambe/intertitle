/** Radiogroups in the log sheet (date chips, season and episode rows): arrow keys and a roving tab stop. */
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'

/** Arrow keys inside a radiogroup: move to the next / previous radio and choose it. */
export function radioKeys(e: ReactKeyboardEvent<HTMLElement>) {
  const next = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key]
  if (!next) return
  const radios = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([hidden])')]
  const i = radios.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  e.preventDefault()
  e.stopPropagation()
  const to = radios[(i + next + radios.length) % radios.length]
  to.focus()
  if (!to.hasAttribute('aria-haspopup')) to.click()
}

/** Roving tabindex: the checked radio is the group's tab stop (the first, when none is). */
export const rove = (checked: boolean, i: number, anyChecked: boolean) => (checked || (!anyChecked && i === 0) ? 0 : -1)
