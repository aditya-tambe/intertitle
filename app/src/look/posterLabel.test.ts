import { describe, expect, it } from 'vitest'
import { posterLabel } from './posterLabel'

describe('posterLabel', () => {
  it('names just the title when the card shows nothing else', () => {
    expect(posterLabel({ title: 'The Matrix' })).toBe('The Matrix')
  })

  it('carries every visible fact: flag, stars, marks and the sub line', () => {
    expect(posterLabel({ title: 'The Matrix', year: 1999, stars: 4, liked: true, rewatch: true })).toBe('The Matrix, 1999, rated 4 of 5, loved, rewatch')
    expect(posterLabel({ title: 'Dilwale Dulhania Le Jayenge', year: '1995', flag: 'tonight', sub: 'added today' })).toBe(
      'Dilwale Dulhania Le Jayenge, 1995, tonight, added today',
    )
    expect(posterLabel({ title: 'Severance', isTv: true, stars: 4.5 })).toBe('Severance, series, rated 4.5 of 5')
  })
})
