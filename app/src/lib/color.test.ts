import { describe, expect, it } from 'vitest'
import { contrast, fitAccent, gamutMap, hexToOklch, isHex, oklabDistance, oklchToHex, parseColor, toHex } from './color'
import { EDITIONS, THEMES, type Mode } from './editions'

describe('contrast', () => {
  it('is 21:1 for black on white and symmetric', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21, 5)
  })
  it('is 1 for identical colours', () => {
    expect(contrast('#2F4C8F', '#2F4C8F')).toBeCloseTo(1, 5)
  })
  it('matches known token ratios (Cyanotype ink on bg ≈ 14.1)', () => {
    expect(contrast('#221E1A', '#F2ECDF')).toBeGreaterThan(13.5)
    expect(contrast('#221E1A', '#F2ECDF')).toBeLessThan(14.6)
  })
  it('blends alpha foregrounds over the background', () => {
    const half = contrast('rgba(0,0,0,0.5)', '#FFFFFF')
    expect(half).toBeGreaterThan(1)
    expect(half).toBeLessThan(21)
  })
})

describe('colour parsing + OKLCH', () => {
  it('parses short and long hex', () => {
    expect(parseColor('#fff').slice(0, 3)).toEqual([255, 255, 255])
    expect(toHex([47, 76, 143])).toBe('#2F4C8F')
    expect(isHex('#12345')).toBe(false)
  })
  it('round-trips through OKLCH', () => {
    for (const hex of ['#2F4C8F', '#E3B23C', '#221E1A', '#7A2620']) {
      const [L, C, H] = hexToOklch(hex)
      expect(oklabDistance(oklchToHex(L, C, H), hex)).toBeLessThan(0.01)
    }
  })
  it('gamut-maps by lowering chroma, never clipping', () => {
    const { hex, C } = gamutMap(0.45, 0.4, 0)
    expect(C).toBeLessThan(0.4)
    const [r, g, b] = parseColor(hex)
    for (const v of [r, g, b]) expect(v).toBeGreaterThanOrEqual(0)
  })
})

describe('fitAccent', () => {
  const picks = ['#FF00AA', '#000000', '#1A1A1A', '#808080', '#FFFFFF', '#FFFF00', '#FFFFE0', '#E3B23C', '#F0E68C', '#FFEEDD', '#00C060', '#2F4C8F']
  for (const theme of THEMES)
    for (const mode of ['light', 'dark'] as Mode[])
      it(`always passes the contrast gates on ${theme} ${mode}`, () => {
        const pal = EDITIONS[theme].pal[mode]
        for (const p of picks) {
          const r = fitAccent(p, theme, mode)
          expect(contrast(r.text, pal.textCheckBg), `${p} text`).toBeGreaterThanOrEqual(4.5)
          expect(contrast(r.text, pal.bg), `${p} bg`).toBeGreaterThanOrEqual(4.5)
          expect(contrast(r.on, r.fill), `${p} on-accent`).toBeGreaterThanOrEqual(4.5)
          expect(r.note.length).toBeGreaterThan(0)
        }
      })

  it('adjusts #FF00AA on Cyanotype with an explanation (acceptance #9)', () => {
    const r = fitAccent('#FF00AA', 'cyanotype', 'light')
    expect(r.adjusted).toBe(true)
    expect(r.fill).not.toBe('#FF00AA')
    expect(r.note).toMatch(/readable|calmed|Calmed/)
    // chroma capped at 0.12
    expect(hexToOklch(r.fill)[1]).toBeLessThanOrEqual(0.121)
  })

  it('leaves a curated swatch essentially as is', () => {
    const r = fitAccent('#2F4C8F', 'cyanotype', 'light')
    expect(oklabDistance(r.fill, '#2F4C8F')).toBeLessThan(0.03)
  })

  it('maps neutral picks to the ink accent on Matinée', () => {
    const r = fitAccent('#808080', 'matinee', 'light')
    expect(r.fill).toBe('#111111')
    expect(r.note).toMatch(/ink accent/)
  })

  it('never lands on app green', () => {
    for (const theme of THEMES) {
      const r = fitAccent('#00C060', theme, 'light')
      const [, C, H] = hexToOklch(r.fill)
      if (C > 0.02) expect(H < 125 || H > 165).toBe(true)
    }
  })

  it('keeps clear of a chromatic marker', () => {
    const r = fitAccent('#E3B23C', 'cyanotype', 'light')
    expect(oklabDistance(r.fill, EDITIONS.cyanotype.pal.light.marker)).toBeGreaterThanOrEqual(0.12)
  })
})
