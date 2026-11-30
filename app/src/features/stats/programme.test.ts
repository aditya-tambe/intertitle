import { describe, expect, it } from 'vitest'
import { countPhrase, creditValue, H, programmeFileName, W } from './programme'

describe('programme card', () => {
  it('is 9:16 at 1080 × 1920', () => {
    expect([W, H]).toEqual([1080, 1920])
    expect(W / H).toBeCloseTo(9 / 16)
    expect(programmeFileName(2026)).toBe('intertitle-2026-programme.png')
  })
  it('words the count', () => {
    expect(countPhrase({ logs: 86, filmLogs: 86 })).toBe('86 films')
    expect(countPhrase({ logs: 1, filmLogs: 1 })).toBe('1 film')
    expect(countPhrase({ logs: 104, filmLogs: 86 })).toBe('104 watches')
  })
  it('sets the credits value in the rating style', () => {
    expect(creditValue({ rating: 9, liked: false, year: 1953 }, 'stars')).toBe('4½★')
    expect(creditValue({ rating: 9, liked: false, year: 1953 }, 'ten')).toBe('9/10')
    expect(creditValue({ rating: 9, liked: true, year: 1953 }, 'like')).toBe('Liked')
    expect(creditValue({ rating: null, liked: false, year: 1953 }, 'stars')).toBe('1953')
    expect(creditValue({ rating: null, liked: false }, 'stars')).toBe('')
  })
})
