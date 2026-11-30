import { describe, expect, it } from 'vitest'
import { averageRating, clampRating, formatRating, fromFiveScale, fromStars, ratingAtFraction, ratingLabel, ratingText, starStates, tenAtFraction, toFiveScale, toStars } from './rating'

describe('rating', () => {
  it('formats half stars', () => {
    expect(ratingText(9)).toBe('4½')
    expect(ratingText(10)).toBe('5')
    expect(ratingText(1)).toBe('½')
    expect(ratingText(2)).toBe('1')
  })
  it('converts losslessly between stars and storage', () => {
    for (let r = 1; r <= 10; r++) expect(fromStars(toStars(r))).toBe(r)
    expect(fromFiveScale('4.5')).toBe(9)
    expect(fromFiveScale(0)).toBeNull()
    expect(fromFiveScale('')).toBeNull()
    expect(toFiveScale(9)).toBe(4.5)
  })
  it('clamps', () => {
    expect(clampRating(0)).toBeNull()
    expect(clampRating(12)).toBe(10)
    expect(clampRating(null)).toBeNull()
    expect(clampRating(6.6)).toBe(7)
  })
  it('star states', () => {
    expect(starStates(7)).toEqual(['f', 'f', 'f', 'h', 'e'])
    expect(starStates(null)).toEqual(['e', 'e', 'e', 'e', 'e'])
    expect(starStates(10)).toEqual(['f', 'f', 'f', 'f', 'f'])
  })
  it('formats per rating mode', () => {
    expect(formatRating(9, 'stars')).toBe('4½')
    expect(formatRating(9, 'ten')).toBe('9')
    expect(formatRating(9, 'like', true)).toBe('Liked')
    expect(formatRating(9, 'like', false)).toBe('')
    expect(formatRating(null, 'stars')).toBe('')
    expect(ratingLabel(9, 'stars')).toBe('4½ out of 5')
    expect(ratingLabel(null, 'ten')).toBe('Unrated')
  })
  it('maps pointer fractions to half stars and ticks', () => {
    expect(ratingAtFraction(0)).toBe(1)
    expect(ratingAtFraction(0.05)).toBe(1) // left half of star 1
    expect(ratingAtFraction(0.15)).toBe(2) // right half of star 1
    expect(ratingAtFraction(0.85)).toBe(9)
    expect(ratingAtFraction(1)).toBe(10)
    expect(tenAtFraction(0.04)).toBe(1)
    expect(tenAtFraction(0.5)).toBe(5)
  })
  it('averages rated values only', () => {
    expect(averageRating([8, null, 9])).toBe(8.5)
    expect(averageRating([null])).toBeNull()
  })
})
