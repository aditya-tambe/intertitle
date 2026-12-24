import { describe, expect, it } from 'vitest'
import {
  H,
  PAD,
  W,
  dateLine,
  fitTitle,
  layoutVerdict,
  metaLine,
  ratingFigure,
  ratingShort,
  reviewExcerpt,
  stampText,
  starFills,
  verdictFileName,
  verdictShareText,
  wrapLines,
  type Measure,
} from './card'

/** A fake font: every character is 0.5em wide. */
const half: Measure = (t, size) => t.length * size * 0.5

describe('verdict card words', () => {
  it('keeps a review short, and none with spoilers', () => {
    expect(reviewExcerpt('An opera of a film.', false)).toBe('An opera of a film.')
    expect(reviewExcerpt('An opera of a film.', true)).toBeNull()
    expect(reviewExcerpt('   ', false)).toBeNull()
    expect(reviewExcerpt(undefined, false)).toBeNull()
    expect(reviewExcerpt('one\n\n two   three', false)).toBe('one two three')
    const long = `${'The first sentence runs on for quite a while here. '.repeat(3)}And then it keeps going without end`
    const cut = reviewExcerpt(long, false, 120)!
    expect(cut.length).toBeLessThanOrEqual(120)
    expect(cut.endsWith('.')).toBe(true)
    const words = reviewExcerpt('word '.repeat(80), false, 100)!
    expect(words.endsWith('word…')).toBe(true)
    expect(words.length).toBeLessThanOrEqual(101)
  })

  it('prints the stamp, the date and the meta line', () => {
    expect(stampText(47)).toBe('no. 0047')
    expect(stampText(12345)).toBe('no. 12345')
    expect(dateLine('2026-12-22', true)).toBe('watched tuesday 22 december 2026')
    expect(dateLine('2026-12-22', false)).toBe('watched some time ago')
    expect(metaLine({ mediaKey: 'tv:1399', season: 2, episode: 9, rewatch: false }, 2011)).toBe('2011 · S2·E9')
    expect(metaLine({ mediaKey: 'tv:1399', season: null, episode: null, rewatch: true }, 2011)).toBe('2011 · series · rewatch')
    expect(metaLine({ mediaKey: 'movie:603', rewatch: false }, 1999)).toBe('1999')
    expect(metaLine({ mediaKey: 'movie:603', rewatch: false }, null)).toBe('')
  })

  it('speaks the rating in the chosen style', () => {
    expect(starFills(7)).toEqual([1, 1, 1, 0.5, 0])
    expect(starFills(10)).toEqual([1, 1, 1, 1, 1])
    expect(starFills(null)).toEqual([0, 0, 0, 0, 0])
    expect(ratingFigure(8, 'ten')).toBe('8/10')
    expect(ratingFigure(8, 'stars')).toBeNull()
    expect(ratingFigure(null, 'ten')).toBeNull()
    expect(ratingShort(9, 'stars')).toBe('★★★★½')
    expect(ratingShort(9, 'ten')).toBe('9/10')
    expect(ratingShort(9, 'like')).toBe('')
  })

  it('writes the share text and the file name', () => {
    expect(verdictShareText('the matrix', 1999, 8, 'stars', true, 'https://x.test/film/603')).toBe('the matrix (1999), ★★★★ ♥. https://x.test/film/603')
    expect(verdictShareText('heat', null, null, 'stars', false, 'https://x.test/film/949')).toBe('heat. https://x.test/film/949')
    expect(verdictFileName('Cléo from 5 to 7', 47)).toBe('love-cinema-cleo-from-5-to-7-0047.png')
    expect(verdictFileName('雨月物語', 3)).toBe('love-cinema-verdict-0003.png')
  })
})

describe('verdict card fitting', () => {
  it('wraps to a line limit with an ellipsis', () => {
    expect(wrapLines('aa bb cc', 100, 3, 40, half)).toEqual(['aa bb', 'cc'])
    expect(wrapLines('aa bb cc dd ee ff', 100, 2, 40, half)).toEqual(['aa bb', 'cc d…'])
    expect(wrapLines('anything', 100, 0, 40, half)).toEqual([])
    // one word too long for the line is cut
    expect(wrapLines('supercalifragilistic', 100, 2, 40, half)[0].endsWith('…')).toBe(true)
  })

  it('sets the title as big as fits in two lines', () => {
    const short = fitTitle('heat', W - PAD * 2, half)
    expect(short.size).toBe(168)
    expect(short.lines).toEqual(['heat'])
    const long = fitTitle('the lord of the rings: the return of the king', W - PAD * 2, half)
    expect(long.lines.length).toBeLessThanOrEqual(2)
    expect(long.size).toBeLessThan(168)
    for (const l of long.lines) expect(half(l, long.size)).toBeLessThanOrEqual(W - PAD * 2)
  })

  it('lays it out inside the card, shrinking the poster then the review to keep the foot clear', () => {
    const roomy = layoutVerdict({ titleSize: 168, titleLines: 1, hasMeta: true, hasRating: true, reviewLines: 0 })
    expect(roomy.poster.h).toBe(860)
    expect(roomy.poster.w).toBe(Math.round((860 * 2) / 3))
    const full = layoutVerdict({ titleSize: 120, titleLines: 2, hasMeta: true, hasRating: true, reviewLines: 5 })
    expect(full.poster.h).toBeLessThan(860)
    const last = full.reviewY[full.reviewY.length - 1] ?? full.starsY + full.starSize
    expect(last).toBeLessThan(full.footY - 50)
    expect(full.reviewY.length).toBeGreaterThanOrEqual(2)
    // everything stays on the card and in order
    expect(full.poster.y + full.poster.h).toBeLessThan(full.titleY[0])
    expect(full.titleY[1]).toBeGreaterThan(full.titleY[0])
    expect(full.metaY).toBeGreaterThan(full.titleY[1])
    expect(full.starsY).toBeGreaterThan(full.metaY)
    expect(full.footY).toBeLessThan(H)
    expect(full.stamp.cx + full.stamp.r).toBeLessThanOrEqual(W - PAD)
    expect(full.heart.cx + full.heart.size / 2).toBeLessThanOrEqual(W)
  })
})
