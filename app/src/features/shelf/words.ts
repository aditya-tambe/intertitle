/** Shelf labels and captions (pure). */
import { dayOf, MONTHS, monthOf, today, yearOf } from '../../lib/dates'
import { ratingLabel, type RatingMode } from '../../lib/rating'
import { plural, surname } from '../../lib/text'
import type { ShelfEntry } from './model'

/** Spoken status: "4½ out of 5, rewatched 2 times, on watchlist" (empty when there is none). */
export function statusPhrase(it: ShelfEntry, onWatchlist = false, mode: RatingMode = 'stars'): string {
  const parts: string[] = []
  if (it.rating != null || it.liked) parts.push(ratingLabel(it.rating, mode, it.liked))
  if (it.rewatches > 0) parts.push(`rewatched ${plural(it.rewatches, 'time')}`)
  if (onWatchlist) parts.push('on watchlist')
  return parts.join(', ')
}

/** One accessible name per cover: "Ugetsu, 1953, 4½ out of 5, rewatched 2 times, on watchlist". */
export function itemName(it: ShelfEntry, onWatchlist = false, mode: RatingMode = 'stars'): string {
  const parts = [it.media.title]
  if (it.media.year) parts.push(String(it.media.year))
  if (it.type === 'tv') parts.push('series')
  const status = statusPhrase(it, onWatchlist, mode)
  if (status) parts.push(status)
  return parts.join(', ')
}

/** List-row caption (the prototype's filmCaption): "Dir. Mizoguchi · 1953"; shows: "Series · 2022 · 9 episodes". */
export function listCaption(it: ShelfEntry): string {
  const m = it.media
  const parts: string[] = []
  if (it.type === 'tv') parts.push('Series')
  else if (m.directors?.length) parts.push(`Dir. ${surname(m.directors[0])}`)
  if (m.year) parts.push(String(m.year))
  if (it.type === 'tv' && it.episodes > 0) parts.push(plural(it.episodes, 'episode'))
  return parts.join(' · ')
}

/** When it was last watched, short: "29 Nov" this year, "29 Nov 2024" before. */
export function watchedShort(it: ShelfEntry, now: string = today()): string {
  const s = it.lastWatched
  const base = `${dayOf(s)} ${MONTHS[monthOf(s)].slice(0, 3)}`
  return yearOf(s) === yearOf(now) ? base : `${base} ${yearOf(s)}`
}

/** The poster menu's remove item: it deletes every log of the title, so say how many when it's more than one. */
export const takeOffLabel = (logs: number) => (logs > 1 ? `take off shelf · ${logs} logs` : 'take off shelf')
