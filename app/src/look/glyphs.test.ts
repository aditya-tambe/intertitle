import { describe, expect, it } from 'vitest'
import { glyphs } from './glyphs'

describe('glyphs (giant type pieces, audit A36)', () => {
  it('splits Latin into letters', () => {
    expect(glyphs('diary.')).toEqual(['d', 'i', 'a', 'r', 'y', '.'])
  })

  it('keeps accented letters, flags and emoji with modifiers whole', () => {
    expect(glyphs('amélie')).toEqual(['a', 'm', 'é', 'l', 'i', 'e'])
    expect(glyphs('🇮🇳👍🏽')).toEqual(['🇮🇳', '👍🏽'])
  })

  it('splits Japanese per character', () => {
    expect(glyphs('千と千尋')).toEqual(['千', 'と', '千', '尋'])
  })

  it('keeps joined scripts as whole words so they still shape', () => {
    expect(glyphs('दिल चाहता है')).toEqual(['दिल', ' ', 'चाहता', ' ', 'है'])
    expect(glyphs('விக்ரம்')).toEqual(['விக்ரம்'])
    expect(glyphs('ฉลาดเกมส์โกง')).toEqual(['ฉลาดเกมส์โกง'])
  })
})
