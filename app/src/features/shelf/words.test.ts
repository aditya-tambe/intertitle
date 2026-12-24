import { describe, expect, it } from 'vitest'
import type { Entry, Media } from '../../db/db'
import { buildShelf } from './model'
import { itemName, listCaption, statusPhrase, takeOffLabel, watchedShort } from './words'

const base = { review: '', spoilers: false, tags: [], createdAt: 1, updatedAt: 1, deletedAt: null }
const entries: Entry[] = [
  { ...base, id: 'a', mediaKey: 'movie:1', watchedOn: '2026-11-29', rating: 9, liked: true, rewatch: false, accession: 1 },
  { ...base, id: 'b', mediaKey: 'movie:1', watchedOn: '2026-11-30', rating: 9, liked: true, rewatch: true, accession: 2 },
  { ...base, id: 'c', mediaKey: 'tv:2', watchedOn: '2024-03-02', rating: null, liked: false, rewatch: false, accession: 3, season: 1, episode: 1 },
]
const media = new Map<string, Media>([
  ['movie:1', { key: 'movie:1', type: 'movie', tmdbId: 1, title: 'Ugetsu', year: 1953, directors: ['Kenji Mizoguchi'], fetchedAt: 1 }],
  ['tv:2', { key: 'tv:2', type: 'tv', tmdbId: 2, title: 'Severance', year: 2022, fetchedAt: 1 }],
])
const [film, show] = buildShelf(entries, media).sort((a, b) => a.key.localeCompare(b.key))

describe('shelf words', () => {
  it('names an item once, with its status', () => {
    expect(itemName(film, true)).toBe('Ugetsu, 1953, 4½ out of 5, rewatched 1 time, on watchlist')
    expect(itemName(show)).toBe('Severance, 2022, series')
    expect(statusPhrase(film, false, 'ten')).toBe('9 out of 10, rewatched 1 time')
    expect(statusPhrase(show)).toBe('')
  })
  it('captions list rows like the prototype', () => {
    expect(listCaption(film)).toBe('Dir. Mizoguchi · 1953')
    expect(listCaption(show)).toBe('Series · 2022 · 1 episode')
  })
  it('prints the last watch short, with the year only when it differs', () => {
    expect(watchedShort(film, '2026-12-01')).toBe('30 Nov')
    expect(watchedShort(show, '2026-12-01')).toBe('2 Mar 2024')
  })
})

describe('takeOffLabel', () => {
  it('names the logs only when there are several', () => {
    expect(takeOffLabel(1)).toBe('take off shelf')
    expect(takeOffLabel(3)).toBe('take off shelf · 3 logs')
  })
})
