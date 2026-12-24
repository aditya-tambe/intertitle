/**
 * The log sheet's draft (mockup log.js freshDraft / dayChips / dateWord / numText / syncSave), as pure functions so
 * they can be tested: the smart date default, the three day chips, the giant numeral, the save button's sentence,
 * "is there anything to lose?" and the entry fields a draft saves as.
 */
import type { Entry } from '../../db/db'
import { addDays, isValidLocalDate, MONTHS, parseLocalDate, today, toLocalDate, type LocalDate } from '../../lib/dates'
import type { RatingMode } from '../../lib/rating'
import { starText, starWords } from '../../look/starText'
import { UNDATED_TAG } from '../stats/compute'
import { unitFields, unitFrom, type Unit } from './logic'

export interface Draft {
  /** "movie:603" */
  key: string
  /** 0–5 in halves (0 = no rating). Entries store ×2. */
  rating: number
  liked: boolean
  /** null = automatic: on when this film (or this TV unit) was logged before. */
  rewatch: boolean | null
  date: LocalDate
  /**
   * "some time ago": you saw it, but not on a day you could name (filling in old films). It saves on `date` with the
   * undated tag, the one Letterboxd's undated rows use, so stats, Today and the diary's months leave it out.
   */
  undated: boolean
  review: string
  spoilers: boolean
  tags: string[]
  /** TV: whole show / season / episode. null = automatic (the next episode, once the seasons are known). */
  unit: Unit | null
}

/** The date chip for a watch with no date. */
export const UNDATED_WORD = 'some time ago'

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

/** The film day (rolls over at 04:00, so 01:30 still belongs to last night). Same rule as look/filmDay. */
export const filmDayOf = (now: Date = new Date()): LocalDate => toLocalDate(new Date(now.getTime() - 4 * 36e5))

/** "tonight" from 17:00 to 04:00, else "today". */
export const nightWordOf = (now: Date = new Date()) => {
  const h = now.getHours()
  return h >= 17 || h < 4 ? 'tonight' : 'today'
}

/**
 * When you probably watched it: before 4pm (from 04:00) you're logging last night; from 4pm on, and through the
 * small hours, it's tonight's film.
 */
export function defaultDate(now: Date = new Date()): LocalDate {
  const h = now.getHours()
  const day = filmDayOf(now)
  return h >= 4 && h < 16 ? addDays(day, -1) : day
}

/** The three quick chips: [today|tonight], last night, and the day before by name ("sat 29"). */
export function dayChips(now: Date = new Date()): [LocalDate, string][] {
  const a = filmDayOf(now)
  const b = addDays(a, -1)
  const c = addDays(a, -2)
  const dc = parseLocalDate(c)
  return [
    [a, nightWordOf(now)],
    [b, 'last night'],
    [c, `${DAYS[dc.getDay()]} ${dc.getDate()}`],
  ]
}

/** The date in words: a chip's label, else "tue 4 nov" (with the year when it isn't this one). */
export function dateWord(date: LocalDate, now: Date = new Date()): string {
  const hit = dayChips(now).find(([iso]) => iso === date)
  if (hit) return hit[1]
  if (!isValidLocalDate(date)) return date
  const d = parseLocalDate(date)
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toLowerCase()}${d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`}`
}

/** The giant numeral over the poster: "4½." / "9." (ten) / "♥." (like) / "hm." */
export function numText(rating: number, mode: RatingMode = 'stars', liked = false): string {
  if (mode === 'like') return liked ? '♥.' : 'hm.'
  if (!rating) return 'hm.'
  if (mode === 'ten') return `${Math.round(rating * 2)}.`
  return `${Math.floor(rating) || ''}${rating % 1 ? '½' : ''}.`
}

/** The rating as the save button says it: "★★★★½", "9/10", "♥", or "" when there's nothing to say. */
export function ratingBit(rating: number, mode: RatingMode = 'stars', liked = false): string {
  if (mode === 'like') return liked ? '♥' : ''
  if (!rating) return ''
  return mode === 'ten' ? `${Math.round(rating * 2)}/10` : starText(rating)
}
function ratingSpoken(rating: number, mode: RatingMode, liked: boolean): string {
  if (mode === 'like') return liked ? 'loved' : ''
  if (!rating) return ''
  return mode === 'ten' ? `${Math.round(rating * 2)} out of 10` : starWords(rating)
}

/** TV unit, short: "s2 e3", "s2", "" for the whole show. */
export function unitShort(u: Unit | null | undefined): string {
  if (!u || u.kind === 'show') return ''
  return u.kind === 'season' ? `s${u.season}` : `s${u.season} e${u.episode}`
}

/**
 * The save button says exactly what will happen: "log it · ★★★★½ · last night" (and the TV unit, when there is
 * one). Without a rating it's just the verb, as in the mockup. Returns the visible text and the accessible label.
 */
export function saveText(
  d: Pick<Draft, 'rating' | 'liked' | 'date'> & { unit?: Unit | null; undated?: boolean },
  opts: { edit?: boolean; mode?: RatingMode; now?: Date } = {},
): { text: string; label: string; parts: SavePart[] } {
  const mode = opts.mode ?? 'stars'
  const verb = opts.edit ? 'save' : 'log'
  const bit = ratingBit(d.rating, mode, d.liked)
  const unit = unitShort(d.unit)
  if (!bit) {
    const text = unit ? `${verb} · ${unit}` : verb
    return { text, label: text.replace(/^./, (c) => c.toUpperCase()), parts: [{ t: verb, k: 'verb' }, ...(unit ? [{ t: unit, k: 'unit' } as const] : [])] }
  }
  const when = d.undated ? UNDATED_WORD : dateWord(d.date, opts.now)
  const parts: SavePart[] = [
    { t: verb, k: 'verb' },
    { t: bit, k: 'bit' },
    ...(unit ? [{ t: unit, k: 'unit' } as const] : []),
    ...(when ? [{ t: when, k: 'when' } as const] : []),
  ]
  const text = parts.map((p) => p.t).join(' · ')
  const label = `${opts.edit ? 'Save' : 'Log'}: ${[ratingSpoken(d.rating, mode, d.liked), unit, when].filter(Boolean).join(', ')}`
  return { text, label, parts }
}

/** One piece of the save button's text; a narrow button drops 'when', then 'unit' (CSS, .ls-p). */
export type SavePart = { t: string; k: 'verb' | 'bit' | 'unit' | 'when' }

/** A tag as typed → stored: trimmed, lowercase, no leading #, no commas. */
export const cleanTag = (t: string) => t.trim().toLowerCase().replace(/^#+/, '').replace(/,/g, '').trim()

/** The draft an entry edits from. */
export function draftFromEntry(e: Entry): Draft {
  return {
    key: e.mediaKey,
    rating: (e.rating ?? 0) / 2,
    liked: e.liked,
    rewatch: e.rewatch,
    date: e.watchedOn,
    undated: !!e.tags?.includes(UNDATED_TAG),
    review: e.review ?? '',
    spoilers: !!e.spoilers,
    // the undated marker shows as the date chip, not as a tag you'd edit
    tags: (e.tags ?? []).filter((t) => t !== UNDATED_TAG),
    unit: unitFrom(e.season, e.episode),
  }
}

/** A fresh draft for a title. */
export function freshDraft(key: string, unit?: Unit | null, now: Date = new Date()): Draft {
  return { key, rating: 0, liked: false, rewatch: null, date: defaultDate(now), undated: false, review: '', spoilers: false, tags: [], unit: unit ?? null }
}

/** Is there something to lose? New log: anything typed or chosen beyond the title. Edit: anything changed. */
export function isDirty(d: Draft | null, base: Draft | null): boolean {
  if (!d) return false
  if (!base) return d.rating > 0 || d.liked || !!d.review.trim() || d.tags.length > 0
  const u = (x: Draft) => JSON.stringify(unitFields(x.unit ?? { kind: 'show' }))
  return (
    d.rating !== base.rating ||
    d.liked !== base.liked ||
    (d.rewatch ?? false) !== (base.rewatch ?? false) ||
    d.date !== base.date ||
    !!d.undated !== !!base.undated ||
    d.review.trim() !== base.review.trim() ||
    d.spoilers !== base.spoilers ||
    d.tags.join('|') !== base.tags.join('|') ||
    u(d) !== u(base)
  )
}

/** The entry fields a draft saves as. `unit` and `rewatch` are the resolved values. */
export function entryFields(d: Draft, resolved: { unit: Unit; rewatch: boolean }, now: LocalDate = today()) {
  const review = d.review.trim()
  return {
    watchedOn: isValidLocalDate(d.date) && d.date <= now ? d.date : now,
    rating: d.rating > 0 ? Math.max(1, Math.min(10, Math.round(d.rating * 2))) : null,
    liked: d.liked,
    rewatch: resolved.rewatch,
    review,
    spoilers: review ? d.spoilers : false,
    tags: [...d.tags.filter((t) => t !== UNDATED_TAG), ...(d.undated ? [UNDATED_TAG] : [])],
    ...unitFields(resolved.unit),
  }
}
