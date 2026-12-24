import { describe, expect, it } from 'vitest'
import { fitAccent } from '../../lib/color'
import { autoRegionCap, REGIONS, regionName, regionOptions } from './regions'
import { eraseConfirmed } from '../data/erase'

describe('regions', () => {
  it('are ISO-2 codes, unique, and include the default', () => {
    expect(REGIONS.every((r) => /^[A-Z]{2}$/.test(r))).toBe(true)
    expect(new Set(REGIONS).size).toBe(REGIONS.length)
    expect(REGIONS).toContain('IN')
  })
  it('get readable names and keep an unlisted current value', () => {
    expect(regionName('IN', 'en')).toBe('India')
    const opts = regionOptions('LU', 'en')
    expect(opts.some((o) => o.value === 'LU')).toBe(true)
    const labels = opts.map((o) => o.label)
    expect([...labels].sort((a, b) => a.localeCompare(b))).toEqual(labels)
  })
  it('say what automatic went by', () => {
    expect(autoRegionCap('zone')).toBe('automatic goes by your time zone.')
    expect(autoRegionCap('language')).toMatch(/language/)
    expect(autoRegionCap('default')).toMatch(/india/)
  })
})

describe('custom accent guardrail (as the picker shows it)', () => {
  it('adjusts #FF00AA on every edition and explains it', () => {
    for (const theme of ['cyanotype', 'matinee', 'magichour', 'screening'] as const)
      for (const mode of ['light', 'dark'] as const) {
        const fit = fitAccent('#FF00AA', theme, mode)
        expect(fit.adjusted).toBe(true)
        expect(fit.note.length).toBeGreaterThan(10)
        expect(fit.ratio).toBeGreaterThanOrEqual(4.5)
      }
  })
})

describe('danger zone', () => {
  it('needs the typed word, any case', () => {
    expect(eraseConfirmed('erase')).toBe(true)
    expect(eraseConfirmed('  ERASE ')).toBe(true)
    expect(eraseConfirmed('eras')).toBe(false)
    expect(eraseConfirmed('')).toBe(false)
  })
})
