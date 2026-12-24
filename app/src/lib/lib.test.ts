import { describe, expect, it } from 'vitest'
import { addDays, addMonths, daysBetween, formatStampDate, groupByMonth, isFuture, isValidLocalDate, monthCells, watchedPhrase, weekStartOf } from './dates'
import { coverSpec, fitSpineTitle, hash, layoutShelf, nbHyphen, rowSpecs } from './covers'
import { fold, matchesQuery, normTitle, titleSimilarity, unitLabel } from './text'
import { autoRegion, countryFromLocale, countryFromTimeZone } from './region'
import { detailPathForKey } from './routes'
import { fitImageUrl } from './tmdb'

describe('dates', () => {
  it('validates and adds', () => {
    expect(isValidLocalDate('2026-02-30')).toBe(false)
    expect(isValidLocalDate('2026-11-30')).toBe(true)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2026-11-01', '2026-11-30')).toBe(29)
    expect(isFuture('2026-12-01', '2026-11-30')).toBe(true)
    expect(isFuture('2026-11-30', '2026-11-30')).toBe(false)
  })
  it('formats', () => {
    expect(formatStampDate('2026-11-29')).toBe('29 NOV')
    expect(watchedPhrase('2026-11-30', '2026-11-30')).toBe('Watched today')
    expect(watchedPhrase('2026-11-29', '2026-11-30')).toBe('Watched yesterday')
  })
  it('groups by month, newest first', () => {
    const g = groupByMonth(['2026-10-02', '2026-11-30', '2026-11-01'], (d) => d)
    expect(g.map((x) => x.key)).toEqual(['2026-11', '2026-10'])
    expect(g[0].items).toEqual(['2026-11-30', '2026-11-01'])
  })
  it('week starts', () => {
    expect(weekStartOf('2026-11-29', 'mon')).toBe('2026-11-23') // Sunday → Monday before
    expect(weekStartOf('2026-11-29', 'sun')).toBe('2026-11-29')
  })
})

describe('covers', () => {
  const films = Array.from({ length: 30 }, (_, i) => ({ key: `movie:${i + 1}`, title: `Film ${i + 1}`, year: 1950 + i }))
  it('is deterministic', () => {
    expect(coverSpec(films[0], 'cyanotype')).toEqual(coverSpec(films[0], 'cyanotype'))
    expect(hash('abc')).toBe(hash('abc'))
  })
  it('never puts two identical neighbours side by side', () => {
    const specs = rowSpecs(films, 'matinee')
    for (let i = 1; i < specs.length; i++) expect(specs[i].arch === specs[i - 1].arch && specs[i].cloth === specs[i - 1].cloth).toBe(false)
  })
  it('Screening Room never draws Still covers', () => {
    for (const f of films) expect(coverSpec(f, 'screening').arch).not.toBe('still')
  })
  it('lays out every film exactly once on shelf rows within the width', () => {
    const rows = layoutShelf(films, { theme: 'cyanotype', coverHeight: 132, maxWidth: 320 })
    const keys = rows.flat().flatMap((it) => (it.kind === 'cover' || it.kind === 'spine' ? [it.media.key] : []))
    expect(keys).toEqual(films.map((f) => f.key))
    for (const row of rows) expect(row.reduce((w, it) => w + it.width + 5, 0)).toBeLessThanOrEqual(320 + 88 + 5)
  })
  it('fits spine titles or drops them, never ellipsises', () => {
    const fit = fitSpineTitle('Ugetsu', { height: 132, width: 40 })
    expect(fit?.lines).toEqual(['Ugetsu'])
    const none = fitSpineTitle('Portrait of a Lady on Fire and Other Very Long Titles', { height: 132, width: 34 })
    expect(none === null || none.lines.every((l) => !l.includes('…'))).toBe(true)
  })
})

describe('text', () => {
  it('folds diacritics', () => {
    expect(fold('Cléo')).toBe('cleo')
    expect(matchesQuery('Yasujirō Ozu', 'ozu')).toBe(true)
    expect(matchesQuery('Cléo from 5 to 7', 'cleo')).toBe(true)
  })
  it('compares titles', () => {
    expect(normTitle('The Hidden Fortress')).toBe('hidden fortress')
    expect(titleSimilarity('Dodes’ka-den', "Dodes'ka-den")).toBe(1)
    expect(titleSimilarity('Ugetsu', 'Ugetsu Monogatari')).toBeLessThan(1)
  })
  it('labels TV units', () => {
    expect(unitLabel({ season: 1, episode: 3 })).toBe('S1·E3')
    expect(unitLabel({ season: 2, episode: null })).toBe('season 2')
    expect(unitLabel({})).toBe('')
  })
})

describe('region + routes', () => {
  it('reads the country from a locale', () => {
    expect(countryFromLocale('en-IN')).toBe('IN')
    expect(countryFromLocale('ja')).toBeNull()
  })
  it('reads the country from a time zone, old names included', () => {
    expect(countryFromTimeZone('Asia/Kolkata')).toBe('IN')
    expect(countryFromTimeZone('Asia/Calcutta')).toBe('IN')
    expect(countryFromTimeZone('Europe/London')).toBe('GB')
    expect(countryFromTimeZone('America/Sao_Paulo')).toBe('BR')
    expect(countryFromTimeZone('Australia/Lord_Howe')).toBe('AU')
    expect(countryFromTimeZone('UTC')).toBeNull()
    expect(countryFromTimeZone('Etc/GMT+5')).toBeNull()
    expect(countryFromTimeZone(null)).toBeNull()
  })
  it('puts the time zone before the language for automatic', () => {
    // an Indian phone set to English (US)
    expect(autoRegion({ timeZone: 'Asia/Kolkata', languages: ['en-US'] })).toEqual({ country: 'IN', from: 'zone' })
    expect(autoRegion({ timeZone: 'Asia/Calcutta', languages: ['en-GB'] }).country).toBe('IN')
    // a zone that says nothing falls back to the language, then india
    expect(autoRegion({ timeZone: 'UTC', languages: ['en-US'] })).toEqual({ country: 'US', from: 'language' })
    expect(autoRegion({ timeZone: null, languages: ['ja', undefined] })).toEqual({ country: 'IN', from: 'default' })
    expect(autoRegion({ timeZone: 'America/New_York', languages: ['hi-IN'] }).country).toBe('US')
  })
  it('maps media keys to detail paths', () => {
    expect(detailPathForKey('movie:603')).toBe('/film/603')
    expect(detailPathForKey('tv:1396')).toBe('/show/1396')
    expect(detailPathForKey('nope')).toBe('/')
  })
})

describe('nbHyphen', () => {
  it('keeps hyphenated words and number phrases together', () => {
    const NB = String.fromCharCode(0xa0)
    expect(nbHyphen('Cléo from 5 to 7')).toBe(`Cléo from 5${NB}to${NB}7`)
    expect(nbHyphen('2 or 3 Things I Know About Her')).toBe(`2${NB}or${NB}3 Things I Know About Her`)
    expect(nbHyphen('Spider-Man')).toBe('Spider‑Man')
  })
})

describe('calendar maths', () => {
  it('moves by month, landing on the last day of a shorter one', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15')
    expect(addMonths('2026-12-20', 12)).toBe('2027-12-20')
  })
  it('lays a month out under the right weekdays', () => {
    // 1 Dec 2026 is a Tuesday
    const mon = monthCells(2026, 11, 'mon')
    expect(mon.slice(0, 2)).toEqual([null, '2026-12-01'])
    expect(mon.filter(Boolean)).toHaveLength(31)
    expect(monthCells(2026, 11, 'sun').slice(0, 3)).toEqual([null, null, '2026-12-01'])
    expect(monthCells(2026, 1, 'sun')[0]).toBe('2026-02-01')
  })
})

describe('fitImageUrl', () => {
  const p = '/api/img/w342/abc.jpg'
  it('picks the smallest size that is sharp on the screen', () => {
    expect(fitImageUrl(p, 107, 160, 3)).toBe('/api/img/w342/abc.jpg')
    expect(fitImageUrl(p, 107, 160, 1)).toBe('/api/img/w185/abc.jpg')
    expect(fitImageUrl(p, 278, 417, 3)).toBe('/api/img/w780/abc.jpg')
    expect(fitImageUrl(p, 900, 1350, 2)).toBe('/api/img/w1280/abc.jpg')
  })
  it('covers the box: a 16:9 still in a tall arch needs its height', () => {
    expect(fitImageUrl('/api/img/w1280/s.jpg', 100, 100, 3)).toBe('/api/img/w780/s.jpg')
    expect(fitImageUrl('/api/img/w1280/s.jpg', 375, 225, 3)).toBe('/api/img/w1280/s.jpg')
  })
  it('keeps the size when the box is not laid out, or the URL has none', () => {
    expect(fitImageUrl(p, 0, 0, 3)).toBe(p)
    expect(fitImageUrl('/icon.svg', 100, 100, 3)).toBe('/icon.svg')
  })
})
