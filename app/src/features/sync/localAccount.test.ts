import { describe, expect, it } from 'vitest'
import { cleanName, dueNudge, nameError } from './localAccount'

const DAY = 24 * 60 * 60 * 1000

describe('local account', () => {
  it('cleans and checks names', () => {
    expect(cleanName('  aditya   t ')).toBe('aditya t')
    expect(nameError('   ')).toMatch(/call you/)
    expect(nameError('x'.repeat(25))).toMatch(/24/)
    expect(nameError('aditya')).toBeNull()
  })

  it('nudges after ten films once, then at most weekly', () => {
    const at = 1_000_000
    expect(dueNudge({ name: 'a', at }, 0, at + 30 * DAY)).toBeNull() // nothing logged: nothing to lose
    expect(dueNudge({ name: 'a', at }, 3, at + DAY)).toBeNull()
    expect(dueNudge({ name: 'a', at }, 3, at + 7 * DAY)).toBe('week')
    expect(dueNudge({ name: 'a', at }, 10, at + DAY)).toBe('10')
    expect(dueNudge({ name: 'a', at, nudged10: true, nudgedAt: at + DAY }, 12, at + 2 * DAY)).toBeNull()
    expect(dueNudge({ name: 'a', at, nudged10: true, nudgedAt: at + DAY }, 12, at + 8 * DAY)).toBe('week')
  })
})
