import { describe, expect, it } from 'vitest'
import { levelsFromPixels } from './duoLevels'

/** n pixels of grey levels drawn from `vals` (cycled), as RGBA. */
const px = (vals: number[], n = 24 * 36) => {
  const d = new Uint8ClampedArray(n * 4)
  for (let i = 0; i < n; i++) {
    const v = vals[i % vals.length]
    d.set([v, v, v, 255], i * 4)
  }
  return d
}
/** The filter's band for a grey 0–255 after brightness/contrast (DuoFilters.tsx). */
const band = (v: number, l: ReturnType<typeof levelsFromPixels>) => {
  let g = v / 255
  if (l && l !== 'flat') g = Math.min(1, Math.max(0, (l.b * g - 0.5) * l.c + 0.5))
  return Math.min(5, Math.floor(Math.min(1, Math.max(0, 1.45 * g - 0.2)) * 6))
}
const bands = (vals: number[], l: ReturnType<typeof levelsFromPixels>) => new Set(vals.map((v) => band(v, l)))

describe('levelsFromPixels', () => {
  it('leaves a normal poster alone', () => {
    expect(levelsFromPixels(px([20, 60, 100, 140, 180, 220]))).toBeNull()
  })

  it('stretches a dark poster so it prints in more than one band (not a solid block)', () => {
    const dark = [4, 10, 18, 26, 34, 44, 52, 60]
    expect(bands(dark, null).size).toBe(1) // the default print: all deep
    const l = levelsFromPixels(px(dark))
    expect(l).not.toBeNull()
    expect(l).not.toBe('flat')
    expect(bands(dark, l).size).toBeGreaterThanOrEqual(4)
  })

  it('stretches a white poster so it is not a blank card', () => {
    const white = [190, 200, 210, 220, 230, 240, 250, 255]
    expect(bands(white, null).size).toBeLessThanOrEqual(2)
    const l = levelsFromPixels(px(white))
    expect(l && l !== 'flat').toBeTruthy()
    expect(bands(white, l).size).toBeGreaterThanOrEqual(4)
  })

  it('prints a flat one-colour poster plain', () => {
    expect(levelsFromPixels(px([8, 9, 10]))).toBe('flat')
    expect(levelsFromPixels(px([252, 253, 255]))).toBe('flat')
  })

  it('ignores transparent pixels and tiny images', () => {
    expect(levelsFromPixels(new Uint8ClampedArray(8))).toBeNull()
  })
})
