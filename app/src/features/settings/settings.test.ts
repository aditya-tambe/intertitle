import { describe, expect, it } from 'vitest'
import { fitAccent } from '../../lib/color'
import { accentName, previewMode } from './preview'
import { REGIONS, regionName, regionOptions } from './regions'
import { eraseConfirmed } from '../data/erase'

describe('edition card previews', () => {
  it('show the current edition in the current mode', () => {
    expect(previewMode('cyanotype', 'cyanotype', 'dark', 'light')).toBe('dark')
  })
  it('show other editions as they would arrive: their default, or the system mode', () => {
    expect(previewMode('screening', 'cyanotype', 'light', 'light')).toBe('dark')
    expect(previewMode('matinee', 'cyanotype', 'light', 'dark')).toBe('dark')
    expect(previewMode('magichour', 'screening', 'dark', 'light')).toBe('light')
  })
  it('carry an explicit Light or Dark over to the editions that follow the system', () => {
    expect(previewMode('cyanotype', 'magichour', 'light', 'dark', 'light')).toBe('light')
    expect(previewMode('matinee', 'magichour', 'dark', 'light', 'dark')).toBe('dark')
    expect(previewMode('screening', 'magichour', 'light', 'dark', 'light')).toBe('dark')
    // Screening Room's own dark is its default, not a choice: the others still follow the system.
    expect(previewMode('cyanotype', 'screening', 'dark', 'light', 'dark')).toBe('light')
  })
})

describe('accent name', () => {
  it('names the curated swatch, or Custom', () => {
    expect(accentName({ theme: 'cyanotype', accent: '2' })).toBe('Oxblood')
    expect(accentName({ theme: 'screening', accent: 'custom' })).toBe('Custom')
  })
})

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
