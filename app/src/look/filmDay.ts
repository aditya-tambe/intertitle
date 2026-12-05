/**
 * The film day (mockup data.js): it rolls over at 04:00, so 01:30 still counts as last night.
 * Plus tonight's pin: the film you marked for tonight (poster quick menu "watch tonight", the Today deck).
 * Stored in db.meta under 'today.tonight' as { key, date, pinned } and only valid for the film day it was set on.
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { deleteMeta, getMeta, setMeta } from '../db/meta'
import { addToWatchlist, isOnWatchlist, removeFromWatchlist } from '../db/watchlist'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "YYYY-MM-DD" of the film day `d` falls in (the day starts at 04:00). */
export const filmDay = (d: Date = new Date()) => iso(new Date(d.getTime() - 4 * 36e5))
/** The film day `n` days before today's. */
export const filmDayShift = (n: number) => {
  const d = parse(filmDay())
  d.setDate(d.getDate() - n)
  return iso(d)
}
/** ms timestamp when the current film day began (04:00). */
export const filmDayStart = () => {
  const d = parse(filmDay())
  d.setHours(4, 0, 0, 0)
  return d.getTime()
}
/** "tonight" from 17:00 to 04:00, else "today". */
export const nightWord = (d: Date = new Date()) => {
  const h = d.getHours()
  return h >= 17 || h < 4 ? 'tonight' : 'today'
}

/* ---------------- tonight's pin ---------------- */
export const TONIGHT_KEY = 'today.tonight'
export interface TonightPin {
  /** media key ("movie:603") */
  key: string
  /** the film day it was pinned for */
  date: string
  /** true when the reader chose it (false = the day's automatic pick, if a screen stores one) */
  pinned: boolean
}

/** The pin for the current film day, or null. */
export async function getTonight(): Promise<TonightPin | null> {
  const s = await getMeta<TonightPin>(TONIGHT_KEY)
  return s && s.key && s.date === filmDay() ? s : null
}

/**
 * Mark `key` for tonight. `add`: also put it on the watchlist if it isn't. Returns an undo function that restores
 * the previous pin (and takes the film back off the watchlist if this call added it).
 */
export async function setTonight(key: string, { add = true, pinned = true }: { add?: boolean; pinned?: boolean } = {}): Promise<() => Promise<void>> {
  const prev = (await getMeta<TonightPin>(TONIGHT_KEY)) ?? null
  let added = false
  if (add && !(await isOnWatchlist(key))) {
    await addToWatchlist(key)
    added = true
  }
  await setMeta(TONIGHT_KEY, { key, date: filmDay(), pinned } satisfies TonightPin)
  return async () => {
    if (added) await removeFromWatchlist(key)
    if (prev) await setMeta(TONIGHT_KEY, prev)
    else await deleteMeta(TONIGHT_KEY)
  }
}

export async function clearTonight(): Promise<void> {
  await deleteMeta(TONIGHT_KEY)
}

/** Live: tonight's pin for the current film day (undefined while loading, then the pin or null). */
export function useTonight(): TonightPin | null | undefined {
  return useLiveQuery(async () => {
    const row = await db.meta.get(TONIGHT_KEY)
    const s = row?.value as TonightPin | undefined
    return s && s.key && s.date === filmDay() ? s : null
  }, [])
}
