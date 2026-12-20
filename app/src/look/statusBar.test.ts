import { describe, expect, it } from 'vitest'
import { composite, parseColour, toHex } from './statusBar'

describe('status bar colour (D14)', () => {
  it('reads computed colours', () => {
    expect(parseColour('rgb(251, 227, 142)')).toEqual([251, 227, 142, 1])
    expect(parseColour('rgba(0, 0, 0, 0.5)')).toEqual([0, 0, 0, 0.5])
    expect(parseColour('rgba(0, 0, 0, 0)')).toEqual([0, 0, 0, 0])
    expect(parseColour('transparent')).toBeNull()
  })
  it('takes the first opaque layer', () => {
    expect(toHex(composite([[0, 0, 0, 0], [251, 227, 142, 1], [0, 0, 0, 1]])!)).toBe('#FBE38E')
  })
  it('mixes a translucent scrim over the page', () => {
    expect(toHex(composite([[0, 0, 0, 0.5], [255, 255, 255, 1]])!)).toBe('#808080')
  })
  it("gives up when nothing opaque is underneath", () => {
    expect(composite([[0, 0, 0, 0.5]])).toBeNull()
    expect(composite([])).toBeNull()
  })
})
