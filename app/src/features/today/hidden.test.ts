import { beforeEach, describe, expect, it } from 'vitest'
import { getMeta } from '../../db/meta'
import { resetDb } from '../../test/db'
import { HIDDEN_KEY } from './forYou'
import { hideSuggestion, unhideSuggestion } from './hidden'

beforeEach(resetDb)

describe('not for me, stored', () => {
  it('hides for good, and the undo takes it back', async () => {
    const undo = await hideSuggestion('movie:1')
    await hideSuggestion('movie:2')
    expect(await getMeta(HIDDEN_KEY)).toEqual(['movie:1', 'movie:2'])
    await undo()
    expect(await getMeta(HIDDEN_KEY)).toEqual(['movie:2'])
    await unhideSuggestion('movie:2')
    expect(await getMeta(HIDDEN_KEY)).toEqual([])
  })
  it('two at once both stick', async () => {
    await Promise.all([hideSuggestion('movie:1'), hideSuggestion('tv:2')])
    expect(((await getMeta<string[]>(HIDDEN_KEY)) ?? []).slice().sort()).toEqual(['movie:1', 'tv:2'])
  })
})
