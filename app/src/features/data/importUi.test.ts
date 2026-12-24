import { describe, expect, it } from 'vitest'
import { doneLine } from './importUi'
import type { ImportSummary } from './importer'
import type { PlanFilm } from './letterboxd'

const film = (key: string) => ({ key }) as PlanFilm
const sum = (over: Partial<ImportSummary>): ImportSummary => ({ created: 0, duplicates: 0, watchlistAdded: 0, reviewsAttached: 0, at: 0, films: 0, matched: 0, unmatched: [], ...over })

describe('doneLine', () => {
  it('says all moved in only when it all did', () => {
    expect(doneLine({ summary: sum({ created: 3, reviewsAttached: 1 }), resolved: {} })).toBe('3 entries and 1 review. all moved in.')
    expect(doneLine({ summary: sum({ created: 3, unmatched: [film('a')] }), resolved: {} })).toBe('3 entries. 1 film still needs a hand.')
    expect(doneLine({ summary: sum({ created: 3, unmatched: [film('a'), film('b')] }), resolved: { a: 'added' } })).toBe('3 entries. 1 film still needs a hand.')
    expect(doneLine({ summary: sum({ created: 3, unmatched: [film('a')] }), resolved: { a: 'added' } })).toBe('3 entries. all moved in.')
    expect(doneLine({ summary: sum({ created: 3, unmatched: [film('a')] }), resolved: { a: 'skipped' } })).toBe('3 entries. everything else moved in.')
  })
  it('nothing new', () => {
    expect(doneLine({ summary: sum({}), resolved: {} })).toBe('nothing new: it was all here already.')
    expect(doneLine({ summary: sum({ unmatched: [film('a'), film('b')] }), resolved: {} })).toBe('nothing new moved in. 2 films still need a hand.')
  })
})
