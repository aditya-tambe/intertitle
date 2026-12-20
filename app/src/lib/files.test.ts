import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveText } from './files'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'

afterEach(() => vi.unstubAllGlobals())

/** Stands in for the download link; returns the clicks it got. */
function stubLink() {
  const click = vi.fn()
  vi.stubGlobal('document', { createElement: () => ({ click, remove() {} }), body: { appendChild() {} } })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
  vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)
  return click
}

describe('saveText', () => {
  it('opens the share sheet with the file on an iPhone', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { userAgent: IPHONE, canShare: () => true, share })
    expect(await saveText('{}', 'backup.json', 'application/json')).toBe('shared')
    expect(share.mock.calls[0][0].files[0].name).toBe('backup.json')
  })
  it('says so when the sheet is closed, so nobody is told a backup was saved', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error(), { name: 'AbortError' }))
    vi.stubGlobal('navigator', { userAgent: IPHONE, canShare: () => true, share })
    expect(await saveText('{}', 'backup.json', 'application/json')).toBe('cancelled')
  })
  it('downloads everywhere else, and on an iPhone that cannot share the file', async () => {
    const click = stubLink()
    const share = vi.fn()
    vi.stubGlobal('navigator', { userAgent: 'Windows NT 10.0', platform: 'Win32', maxTouchPoints: 10, canShare: () => true, share })
    expect(await saveText('a', 'a.csv', 'text/csv')).toBe('downloaded')
    vi.stubGlobal('navigator', { userAgent: IPHONE, canShare: () => false, share })
    expect(await saveText('a', 'a.csv', 'text/csv')).toBe('downloaded')
    expect(click).toHaveBeenCalledTimes(2)
    expect(share).not.toHaveBeenCalled()
  })
})
