import { describe, expect, it } from 'vitest'
import { neighbourOf } from './rowFocus'

describe('neighbourOf', () => {
  it('lands on the next row, else the previous, else nowhere', () => {
    expect(neighbourOf(['a', 'b', 'c'], 'b')).toBe('c')
    expect(neighbourOf(['a', 'b', 'c'], 'c')).toBe('b')
    expect(neighbourOf(['a'], 'a')).toBeNull()
    expect(neighbourOf(['a', 'b'], 'x')).toBeNull()
  })
})
