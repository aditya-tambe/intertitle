import { describe, expect, it, vi } from 'vitest'
import { holdUpdates, onUpdatesReleased, updatesHeld } from './updateHold'

describe('update holds', () => {
  it('stay held until every hold is released, then tell listeners once', () => {
    const fn = vi.fn()
    const off = onUpdatesReleased(fn)
    expect(updatesHeld()).toBe(false)
    const a = holdUpdates()
    const b = holdUpdates()
    expect(updatesHeld()).toBe(true)
    a()
    a() // a second release of the same hold changes nothing
    expect(updatesHeld()).toBe(true)
    expect(fn).not.toHaveBeenCalled()
    b()
    expect(updatesHeld()).toBe(false)
    expect(fn).toHaveBeenCalledTimes(1)
    off()
    holdUpdates()()
    expect(fn).toHaveBeenCalledTimes(1)
  })
})
