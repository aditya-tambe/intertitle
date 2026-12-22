import { describe, expect, it } from 'vitest'
import { DEFAULTS, getSettings, migrateSettings, prefersReducedMotion, setSettings, validateSettings } from './settings'

describe('validateSettings', () => {
  it('fills defaults from nothing (calm, matinee, system motion, grain on, one pair everywhere, haptics)', () => {
    for (const raw of [undefined, null, 'x', 42, {}]) {
      const s = validateSettings(raw)
      expect(s).toEqual(DEFAULTS)
    }
    expect(DEFAULTS.tone).toBe('calm')
    expect(DEFAULTS.palette).toBe(0)
    expect(DEFAULTS.motion).toBe('system')
    expect(DEFAULTS.grain).toBe(true) // no DOM in tests: no save-data / reduced transparency to honour
    expect(DEFAULTS.autoColour).toBe(false)
    expect(DEFAULTS.haptics).toBe(true)
  })

  it('keeps valid v2 values', () => {
    const s = validateSettings({ palette: 3, tone: 'loud', motion: 'reduce', grain: false, autoColour: true, haptics: false })
    expect(s).toMatchObject({ palette: 3, tone: 'loud', motion: 'reduce', grain: false, autoColour: true, haptics: false })
  })

  it('rejects out-of-range or wrong-typed values', () => {
    const s = validateSettings({ palette: 5, tone: 'shouty', motion: 'fast', grain: 'yes', autoColour: 1, haptics: null })
    expect(s.palette).toBe(0)
    expect(s.tone).toBe('calm')
    expect(s.motion).toBe('system')
    expect(s.grain).toBe(DEFAULTS.grain)
    expect(s.autoColour).toBe(false)
    expect(s.haptics).toBe(true)
    for (const p of [-1, 1.5, '2', NaN]) expect(validateSettings({ palette: p }).palette).toBe(0)
    for (const p of [0, 1, 2, 3, 4]) expect(validateSettings({ palette: p }).palette).toBe(p)
  })

  it('keeps the v1 settings that survive (rating, originals, region, text size, week start, posters)', () => {
    const s = validateSettings({ rating: 'ten', originals: 'hide', region: 'GB', textScale: '130', weekStart: 'sun', posters: 'hide' })
    expect(s).toMatchObject({ rating: 'ten', originals: 'hide', region: 'GB', textScale: '130', weekStart: 'sun', posters: 'hide' })
    expect(validateSettings({ region: 'gb' }).region).toBe('auto')
    expect(validateSettings({ textScale: '200' }).textScale).toBe('100')
  })

  it('migrates v1 texture off → grain off, unless grain was already chosen', () => {
    expect(validateSettings({ texture: 'off' }).grain).toBe(false)
    expect(validateSettings({ texture: 'on' }).grain).toBe(true)
    expect(validateSettings({ texture: 'off', grain: true }).grain).toBe(true)
  })

  it('drops the old film-colour default from saves before v3, and keeps the rest and a choice made since', () => {
    const old = validateSettings(migrateSettings({ v: 2, palette: 4, rating: 'ten', autoColour: true }))
    expect(old).toMatchObject({ palette: 4, rating: 'ten', autoColour: false })
    expect(validateSettings(migrateSettings({ v: 3, autoColour: true })).autoColour).toBe(true)
    expect(migrateSettings(null)).toBeNull()
  })

  it('ignores v1 edition fields for the look (they parse, but nothing reads them)', () => {
    const s = validateSettings({ theme: 'screening', mode: 'dark', accent: '3' })
    expect(s.tone).toBe('calm')
    expect(s.palette).toBe(0)
  })
})

describe('motion preference', () => {
  it('reduce is always reduced; full never; system follows the OS (none in Node)', () => {
    expect(prefersReducedMotion({ ...DEFAULTS, motion: 'reduce' })).toBe(true)
    expect(prefersReducedMotion({ ...DEFAULTS, motion: 'full' })).toBe(false)
    expect(prefersReducedMotion({ ...DEFAULTS, motion: 'system' })).toBe(false)
  })
})

describe('setSettings', () => {
  it('patches and validates', () => {
    setSettings({ tone: 'loud', palette: 2 })
    expect(getSettings()).toMatchObject({ tone: 'loud', palette: 2 })
    setSettings({ palette: 9 as never })
    expect(getSettings().palette).toBe(0)
    setSettings({ tone: 'calm' })
  })
})
