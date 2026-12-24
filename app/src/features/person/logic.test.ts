import { describe, expect, it } from 'vitest'
import type { Entry } from '../../db/db'
import { buildPerson, cardSub, diaryIndex, groupOrder, headLine, seenSummary, seenWords, shortPlace, sortCredits, type RawPerson } from './logic'

const film = (id: number, title: string, date: string, extra: Record<string, unknown> = {}) => ({ id, media_type: 'movie', title, release_date: date, poster_path: `/p${id}.jpg`, vote_count: 1000, popularity: 10, ...extra })

const NOLAN: RawPerson = {
  id: 525,
  name: 'Christopher Nolan',
  profile_path: '/nolan.jpg',
  known_for_department: 'Directing',
  birthday: '1970-07-30',
  place_of_birth: 'Westminster, London, England, UK',
  combined_credits: {
    cast: [
      film(1, 'Batman Unmasked', '2008-01-01', { character: 'Self' }),
      film(2, 'Inception', '2010-07-15', { character: 'Airline passenger (uncredited)' }),
      film(10, 'The Making of Something', '2023-01-01', { character: '', genre_ids: [99] }),
      { id: 77, media_type: 'tv', name: 'A Talk Show', first_air_date: '2000-01-01', poster_path: '/t.jpg', genre_ids: [10767], character: 'Guest' },
    ],
    crew: [
      film(2, 'Inception', '2010-07-15', { job: 'Director', department: 'Directing', vote_count: 30000 }),
      film(2, 'Inception', '2010-07-15', { job: 'Writer', department: 'Writing' }),
      film(2, 'Inception', '2010-07-15', { job: 'Producer', department: 'Production' }),
      film(3, 'Memento', '2000-10-11', { job: 'Director', department: 'Directing', vote_count: 9000 }),
      film(4, 'The Dark Knight', '2008-07-16', { job: 'Director', department: 'Directing', vote_count: 32000 }),
      film(5, 'Man of Steel', '2013-06-12', { job: 'Story', department: 'Writing' }),
      film(5, 'Man of Steel', '2013-06-12', { job: 'Producer', department: 'Production' }),
      film(6, 'Transcendence', '2014-04-16', { job: 'Executive Producer', department: 'Production' }),
      film(6, 'Transcendence', '2014-04-16', { job: 'Producer', department: 'Production' }),
      film(7, 'Some Film', '2001-01-01', { job: 'Thanks', department: 'Crew' }),
      film(8, 'The Odyssey', '', { job: 'Director', department: 'Directing', poster_path: null }),
      film(9, 'Untitled', '2027-07-17', { job: 'Director', department: 'Directing', vote_count: 0, popularity: 0 }),
    ],
  },
}

describe('buildPerson', () => {
  const p = buildPerson(NOLAN)
  const g = Object.fromEntries(p.groups.map((x) => [x.group, x.credits]))

  it('reads the head', () => {
    expect(p.name).toBe('Christopher Nolan')
    expect(p.knownFor).toBe('directing')
    expect(p.born).toBe(1970)
    expect(p.place).toBe('westminster, london')
  })

  it('puts the known-for group first', () => {
    expect(p.groups.map((x) => x.group)).toEqual(['directed', 'acted', 'wrote', 'crew'])
  })

  it('splits directed / acted / wrote / crew without repeating what they directed', () => {
    expect(g.directed.map((c) => c.title).sort()).toEqual(['Inception', 'Memento', 'The Dark Knight', 'Untitled'])
    expect(g.wrote.map((c) => c.title)).toEqual(['Man of Steel'])
    expect(g.crew.map((c) => c.title)).toEqual(['Transcendence'])
    expect(g.crew[0].roles).toEqual(['executive producer', 'producer'])
  })

  it('leaves out playing yourself, talk shows, thanks and posterless credits', () => {
    expect(g.acted.map((c) => c.title)).toEqual(['Inception'])
    expect(p.groups.flatMap((x) => x.credits).some((c) => c.title === 'Some Film' || c.title === 'The Odyssey' || c.title === 'A Talk Show')).toBe(false)
  })

  it('keeps a posterless credit you have logged', () => {
    const q = buildPerson(NOLAN, (k) => k === 'movie:8')
    expect(q.groups[0].credits.some((c) => c.title === 'The Odyssey')).toBe(true)
  })

  it('merges a show credited many times into one card with its episode count', () => {
    const q = buildPerson({
      id: 1,
      name: 'Peter Dinklage',
      known_for_department: 'Acting',
      combined_credits: {
        cast: [
          { id: 1399, media_type: 'tv', name: 'Game of Thrones', first_air_date: '2011-04-17', poster_path: '/got.jpg', character: 'Tyrion Lannister', episode_count: 67 },
          { id: 1399, media_type: 'tv', name: 'Game of Thrones', first_air_date: '2011-04-17', poster_path: '/got.jpg', character: 'Tyrion', episode_count: 2 },
        ],
      },
    })
    expect(q.groups).toHaveLength(1)
    const c = q.groups[0].credits[0]
    expect(c.roles).toEqual(['tyrion lannister', 'tyrion'])
    expect(cardSub(c, 'acted')).toBe('2011 · 67 eps · tyrion lannister, tyrion')
  })
})

describe('order and words', () => {
  it('groupOrder', () => {
    expect(groupOrder('acting')[0]).toBe('acted')
    expect(groupOrder('writing')[0]).toBe('wrote')
    expect(groupOrder('sound')[0]).toBe('crew')
    expect(groupOrder('')).toEqual(['directed', 'acted', 'wrote', 'crew'])
  })
  it('headLine', () => {
    expect(headLine({ knownFor: 'acting', born: 1931, died: 2012, place: 'kerala' })).toBe('known for acting · 1931–2012 · kerala')
    expect(headLine({ knownFor: '', born: undefined, died: undefined })).toBe('')
    expect(shortPlace('  ')).toBeUndefined()
  })
  it('cardSub', () => {
    const c = { key: 'tv:1', type: 'tv' as const, tmdbId: 1, title: 'x', year: 2019, date: '2019-01-01', posterPath: null, score: 0, roles: ['creator'], episodes: 8 }
    expect(cardSub(c, 'directed')).toBe('2019 · creator')
    expect(cardSub({ ...c, type: 'movie', roles: ['director'] }, 'directed')).toBe('2019')
    expect(cardSub({ ...c, roles: ['director'], episodes: 2 }, 'directed')).toBe('2019 · 2 eps')
  })
})

describe('sortCredits', () => {
  const list = buildPerson(NOLAN).groups[0].credits
  it('popular: most widely seen first', () => {
    expect(sortCredits(list, 'popular').map((c) => c.title)).toEqual(['The Dark Knight', 'Inception', 'Memento', 'Untitled'])
  })
  it('year: newest first, undated on top', () => {
    const l = [...list, { ...list[0], key: 'movie:99', title: 'Announced', date: null, year: undefined }]
    expect(sortCredits(l, 'year').map((c) => c.title)).toEqual(['Announced', 'Untitled', 'Inception', 'The Dark Knight', 'Memento'])
  })
})

const entry = (mediaKey: string, rating: number | null, liked = false, watchedOn = '2026-01-01'): Entry => ({
  id: `${mediaKey}-${watchedOn}`,
  mediaKey,
  watchedOn,
  rating,
  liked,
  rewatch: false,
  review: '',
  spoilers: false,
  tags: [],
  accession: 1,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
})

describe('your diary', () => {
  const mine = diaryIndex([entry('movie:2', null, false, '2026-03-01'), entry('movie:2', 8, true, '2025-01-01'), entry('movie:4', 9), { ...entry('movie:3', 2), deletedAt: 5 }])
  it('diaryIndex: latest rating, any love, log count; deleted entries ignored', () => {
    expect(mine.get('movie:2')).toEqual({ rating: 8, liked: true, logs: 2 })
    expect(mine.has('movie:3')).toBe(false)
  })
  it('seenSummary: distinct titles, average in half stars', () => {
    const s = seenSummary([{ key: 'movie:2' }, { key: 'movie:2' }, { key: 'movie:4' }, { key: 'movie:3' }], mine)
    expect(s).toEqual({ seen: 2, total: 3, avg: 4.5, rated: 2 })
    expect(seenSummary([{ key: 'movie:3' }], mine).avg).toBeNull()
  })
  it('seenWords', () => {
    expect(seenWords({ seen: 7, total: 23 })).toBe('seen 7 of 23')
    expect(seenWords({ seen: 0, total: 23 })).toBe('none seen yet, of 23')
    expect(seenWords({ seen: 4, total: 4 })).toBe('seen all 4')
    expect(seenWords({ seen: 1, total: 1 })).toBe('seen it')
    expect(seenWords({ seen: 0, total: 0 })).toBe('')
  })
})
