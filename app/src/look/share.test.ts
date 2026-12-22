import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shareTitle, titleLine } from './share'

const toast = vi.hoisted(() => vi.fn())
vi.mock('./toastStore', () => ({ toast }))

const URL_603 = 'https://app.test/film/603'
const device = (computer: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: computer }))
const nav = (share: unknown, writeText = vi.fn().mockResolvedValue(undefined)) => {
  vi.stubGlobal('navigator', { share, clipboard: { writeText } })
  return writeText
}

beforeEach(() => {
  toast.mockClear()
  vi.stubGlobal('window', { location: { origin: 'https://app.test' } })
})
afterEach(() => vi.unstubAllGlobals())

describe('titleLine', () => {
  it('adds the year when there is one', () => {
    expect(titleLine({ title: 'The Matrix', year: 1999 })).toBe('The Matrix (1999)')
    expect(titleLine({ title: 'Untitled' })).toBe('Untitled')
  })
})

describe('shareTitle', () => {
  it('opens the share sheet on a phone with a link to the page here', async () => {
    device(false)
    const share = vi.fn().mockResolvedValue(undefined)
    const copy = nav(share)
    expect(await shareTitle('movie:603', 'The Matrix (1999)')).toBe('shared')
    expect(share).toHaveBeenCalledWith({ title: 'The Matrix (1999)', text: 'The Matrix (1999)', url: URL_603 })
    expect(copy).not.toHaveBeenCalled()
  })
  it('says nothing when the sheet is closed', async () => {
    device(false)
    const copy = nav(vi.fn().mockRejectedValue(Object.assign(new Error(), { name: 'AbortError' })))
    expect(await shareTitle('movie:603', 'x')).toBe('cancelled')
    expect(copy).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })
  it('copies the link on a computer, and where there is no sheet', async () => {
    device(true)
    const share = vi.fn()
    let copy = nav(share)
    expect(await shareTitle('tv:1396', 'x')).toBe('copied')
    expect(copy).toHaveBeenCalledWith('https://app.test/show/1396')
    expect(share).not.toHaveBeenCalled()
    device(false)
    copy = nav(undefined)
    expect(await shareTitle('movie:603', 'x')).toBe('copied')
    expect(toast).toHaveBeenCalledWith('link copied.')
  })
  it('owns up when nothing worked', async () => {
    device(true)
    nav(undefined, vi.fn().mockRejectedValue(new Error('blocked')))
    expect(await shareTitle('movie:603', 'x')).toBe('failed')
  })
})
