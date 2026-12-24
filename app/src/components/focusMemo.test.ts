import { describe, expect, it } from 'vitest'
import { focusSelector } from './focusMemo'

describe('focusSelector', () => {
  it('names a control by id, then link target and label, then label, then data-key', () => {
    expect(focusSelector({ tag: 'H2', id: 'mh-2026-12' })).toBe('[id="mh-2026-12"]')
    expect(focusSelector({ tag: 'A', href: '/film/27205', label: 'Inception, 2010' })).toBe('a[href="/film/27205"][aria-label="Inception, 2010"]')
    expect(focusSelector({ tag: 'A', href: '/film/27205' })).toBe('a[href="/film/27205"]')
    expect(focusSelector({ tag: 'BUTTON', label: 'Actions for The Matrix' })).toBe('button[aria-label="Actions for The Matrix"]')
    expect(focusSelector({ tag: 'DIV', dataKey: 'movie:603' })).toBe('div[data-key="movie:603"]')
  })

  it('returns null for a control nothing names', () => {
    expect(focusSelector({ tag: 'BUTTON' })).toBeNull()
  })

  it('escapes quotes and backslashes in values', () => {
    expect(focusSelector({ tag: 'BUTTON', label: 'More for "Heat" \\ 1995' })).toBe('button[aria-label="More for \\"Heat\\" \\\\ 1995"]')
  })
})
