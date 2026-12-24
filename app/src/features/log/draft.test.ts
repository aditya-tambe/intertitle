import { describe, expect, it } from 'vitest'
import type { Entry } from '../../db/db'
import { cleanTag, dateWord, dayChips, defaultDate, draftFromEntry, entryFields, freshDraft, isDirty, numText, saveText } from './draft'
import { parseKept } from './keep'
import { UNDATED_TAG } from '../stats/compute'

const at = (s: string) => new Date(s) // local time

describe('defaultDate', () => {
  it('logs last night in the morning and early afternoon', () => {
    expect(defaultDate(at('2026-12-05T09:00'))).toBe('2026-12-04')
    expect(defaultDate(at('2026-12-05T15:59'))).toBe('2026-12-04')
  })
  it('logs today from 4pm', () => {
    expect(defaultDate(at('2026-12-05T16:00'))).toBe('2026-12-05')
    expect(defaultDate(at('2026-12-05T22:30'))).toBe('2026-12-05')
  })
  it('the small hours still belong to the night before', () => {
    expect(defaultDate(at('2026-12-06T01:30'))).toBe('2026-12-05')
  })
})

describe('dayChips + dateWord', () => {
  it('names today / last night / the day before', () => {
    const now = at('2026-12-05T20:00') // a saturday
    expect(dayChips(now)).toEqual([
      ['2026-12-05', 'tonight'],
      ['2026-12-04', 'last night'],
      ['2026-12-03', 'thu 3'],
    ])
    expect(dateWord('2026-12-04', now)).toBe('last night')
    expect(dateWord('2026-11-04', now)).toBe('wed 4 nov')
    expect(dateWord('2025-12-14', now)).toBe('sun 14 dec 2025')
  })
  it('says today before 5pm', () => {
    expect(dayChips(at('2026-12-05T10:00'))[0][1]).toBe('today')
  })
})

describe('numText + saveText', () => {
  it('prints the numeral for each rating style', () => {
    expect(numText(0)).toBe('hm.')
    expect(numText(4.5)).toBe('4½.')
    expect(numText(0.5)).toBe('½.')
    expect(numText(4.5, 'ten')).toBe('9.')
    expect(numText(0, 'like', true)).toBe('♥.')
  })
  it('grows with the answers', () => {
    const now = at('2026-12-05T10:00')
    expect(saveText({ rating: 0, liked: false, date: '2026-12-04' }, { now }).text).toBe('log')
    expect(saveText({ rating: 4, liked: false, date: '2026-12-04' }, { now }).text).toBe('log · ★★★★ · last night')
    expect(saveText({ rating: 4, liked: false, date: '2026-12-04', unit: { kind: 'episode', season: 2, episode: 3 } }, { now, edit: true }).text).toBe('save · ★★★★ · s2 e3 · last night')
    expect(saveText({ rating: 3.5, liked: false, date: '2026-12-04' }, { now, mode: 'ten' }).text).toBe('log · 7/10 · last night')
    expect(saveText({ rating: 4, liked: false, date: '2026-12-04' }, { now }).label).toBe('Log: four stars, last night')
  })
})

describe('drafts', () => {
  const entry: Entry = {
    id: 'e1',
    mediaKey: 'tv:1',
    season: 2,
    episode: 3,
    watchedOn: '2026-12-01',
    rating: 7,
    liked: true,
    rewatch: false,
    review: 'good',
    spoilers: true,
    tags: ['a'],
    accession: 4,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
  }
  it('round-trips an entry', () => {
    const d = draftFromEntry(entry)
    expect(d.rating).toBe(3.5)
    expect(d.unit).toEqual({ kind: 'episode', season: 2, episode: 3 })
    expect(isDirty(d, draftFromEntry(entry))).toBe(false)
    expect(isDirty({ ...d, tags: ['a', 'b'] }, draftFromEntry(entry))).toBe(true)
    expect(entryFields(d, { unit: d.unit!, rewatch: false }, '2026-12-05')).toMatchObject({ rating: 7, season: 2, episode: 3, spoilers: true, watchedOn: '2026-12-01' })
  })
  it('a fresh draft is clean until something is chosen', () => {
    const d = freshDraft('movie:1')
    expect(isDirty(d, null)).toBe(false)
    expect(isDirty({ ...d, rating: 2 }, null)).toBe(true)
  })
  it('never saves a future date or a spoiler flag without a review', () => {
    const d = { ...freshDraft('movie:1'), date: '2027-01-01', spoilers: true }
    expect(entryFields(d, { unit: { kind: 'show' }, rewatch: false }, '2026-12-05')).toMatchObject({ watchedOn: '2026-12-05', spoilers: false, rating: null, season: null, episode: null })
  })
  it('cleans tags', () => {
    expect(cleanTag('  #Cosy, ')).toBe('cosy')
  })
  it('"some time ago" saves with the undated tag, and reads back as the chip, not a tag', () => {
    const d = { ...freshDraft('movie:1'), date: '2026-12-05', undated: true, tags: ['ozu'] }
    const f = entryFields(d, { unit: { kind: 'show' }, rewatch: false }, '2026-12-05')
    expect(f).toMatchObject({ watchedOn: '2026-12-05', tags: ['ozu', UNDATED_TAG] })
    const back = draftFromEntry({ ...entry, ...f, season: null, episode: null })
    expect(back).toMatchObject({ undated: true, tags: ['ozu'] })
    // picking a real day drops the tag
    expect(entryFields({ ...back, undated: false }, { unit: { kind: 'show' }, rewatch: false }, '2026-12-05').tags).toEqual(['ozu'])
    expect(isDirty({ ...back, undated: false }, back)).toBe(true)
    expect(saveText({ rating: 4, liked: false, date: '2026-12-05', undated: true }).text).toBe('log · ★★★★ · some time ago')
  })
})

describe('kept drafts', () => {
  const d = { ...freshDraft('movie:1'), review: 'half a thought' }
  const raw = (sig: string, at: number, draft: unknown = d) => JSON.stringify({ sig, at, draft })
  it('come back for the same sheet only, and not stale', () => {
    const now = 1_000_000_000
    expect(parseKept(raw('movie:1|||', now - 1000), 'movie:1|||', now)).toMatchObject({ key: 'movie:1', review: 'half a thought' })
    expect(parseKept(raw('movie:2|||', now - 1000), 'movie:1|||', now)).toBeNull()
    expect(parseKept(raw('movie:1|||', now - 25 * 36e5), 'movie:1|||', now)).toBeNull()
  })
  it('ignore junk', () => {
    expect(parseKept(null, 'x')).toBeNull()
    expect(parseKept('{nope', 'x')).toBeNull()
    expect(parseKept(raw('x', Date.now(), { key: 1 }), 'x')).toBeNull()
  })
})
