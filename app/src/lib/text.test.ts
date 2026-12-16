import { describe, expect, it } from 'vitest'
import { mainTitle } from './text'

describe('mainTitle', () => {
  it('keeps short titles whole', () => {
    expect(mainTitle('Avengers: Doomsday')).toBe('Avengers: Doomsday')
    expect(mainTitle('Spider-Man')).toBe('Spider-Man')
  })
  it('drops the subtitle of a long title', () => {
    expect(mainTitle('Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb')).toBe('Dr. Strangelove')
    expect(mainTitle('Mission: Impossible – Dead Reckoning Part One')).toBe('Mission: Impossible')
    expect(mainTitle('The Lord of the Rings: The Fellowship of the Ring')).toBe('The Lord of the Rings')
    expect(mainTitle('Spider-Man: Across the Spider-Verse')).toBe('Spider-Man')
  })
  it('leaves a long title with no subtitle alone', () => {
    expect(mainTitle("Harry Potter and the Philosopher's Stone")).toBe("Harry Potter and the Philosopher's Stone")
  })
})
