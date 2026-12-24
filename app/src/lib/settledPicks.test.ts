import { describe, expect, it } from 'vitest'
import { settledPicks } from './settledPicks'
import type { MediaSummary } from './tmdb'

const t = (key: string, releaseDate: string | null, posterPath: string | null = '/p.jpg'): MediaSummary => {
  const [type, id] = key.split(':')
  return { key, type: type as 'movie' | 'tv', tmdbId: Number(id), title: key, originalTitle: key, posterPath, releaseDate }
}

describe('settledPicks', () => {
  const today = '2026-12-22'
  it('drops films in cinemas or not out yet, keeps shows already airing', () => {
    const trending = [t('movie:1', '2026-12-16'), t('movie:2', '2027-04-28'), t('movie:3', null), t('tv:4', '2026-12-01'), t('movie:5', '2026-03-01')]
    expect(settledPicks(trending, [], today).map((s) => s.key)).toEqual(['tv:4', 'movie:5'])
  })
  it('tops up with the fill list, without repeats, posters only, skipping what is asked', () => {
    const trending = [t('movie:5', '2026-03-01')]
    const loved = [t('movie:5', '2026-03-01'), t('movie:6', '1994-09-23', null), t('movie:7', '1972-03-14'), t('movie:8', '1957-04-10')]
    expect(settledPicks(trending, loved, today, new Set(['movie:8'])).map((s) => s.key)).toEqual(['movie:5', 'movie:7'])
  })
})
