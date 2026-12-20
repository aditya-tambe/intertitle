/**
 * Local-date helpers. Diary dates are stored as "YYYY-MM-DD" strings in the
 * user's local calendar, never as timestamps, so a time zone can't move a
 * watch to the day before. All maths here works on local dates.
 */

export type LocalDate = string // "YYYY-MM-DD"
export type WeekStart = 'mon' | 'sun'

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

const p2 = (n: number) => String(n).padStart(2, '0')

/** A Date (local) as "YYYY-MM-DD". */
export function toLocalDate(d: Date): LocalDate {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}

/** Today's local date as "YYYY-MM-DD". */
export function today(): LocalDate {
  return toLocalDate(new Date())
}

/** true for a well-formed, real calendar date ("2026-02-30" is false). */
export function isValidLocalDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3])
}

/** "YYYY-MM-DD" → a Date at local midnight. Throws on malformed input. */
export function parseLocalDate(s: LocalDate): Date {
  if (!isValidLocalDate(s)) throw new Error(`Bad local date: ${s}`)
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: LocalDate, n: number): LocalDate {
  const d = parseLocalDate(s)
  d.setDate(d.getDate() + n)
  return toLocalDate(d)
}

/** The same day `n` months on, or that month's last day if it's shorter (31 Jan + 1 → 28 Feb). */
export function addMonths(s: LocalDate, n: number): LocalDate {
  const t = yearOf(s) * 12 + monthOf(s) + n
  const y = Math.floor(t / 12)
  const m = t - y * 12
  return toLocalDate(new Date(y, m, Math.min(dayOf(s), new Date(y, m + 1, 0).getDate())))
}

/** A month's days for a seven-column grid, with a null for each column before the 1st. */
export function monthCells(year: number, month: number, start: WeekStart = 'mon'): (LocalDate | null)[] {
  const dow = new Date(year, month, 1).getDay()
  const lead = start === 'mon' ? (dow + 6) % 7 : dow
  const n = new Date(year, month + 1, 0).getDate()
  return [...Array<null>(lead).fill(null), ...Array.from({ length: n }, (_, i) => toLocalDate(new Date(year, month, i + 1)))]
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  const ms = parseLocalDate(b).getTime() - parseLocalDate(a).getTime()
  return Math.round(ms / 864e5)
}

/** Strictly after today (local). String compare works for ISO dates. */
export const isFuture = (s: LocalDate, now: LocalDate = today()) => s > now

export const yearOf = (s: LocalDate) => Number(s.slice(0, 4))
/** 0-based month. */
export const monthOf = (s: LocalDate) => Number(s.slice(5, 7)) - 1
export const dayOf = (s: LocalDate) => Number(s.slice(8, 10))
/** "YYYY-MM" */
export const monthKey = (s: LocalDate) => s.slice(0, 7)

/** Group items by "YYYY-MM", newest month first, keeping item order inside each group. */
export function groupByMonth<T>(items: T[], getDate: (t: T) => LocalDate): { key: string; year: number; month: number; items: T[] }[] {
  const map = new Map<string, T[]>()
  for (const it of items) {
    const k = monthKey(getDate(it))
    const list = map.get(k)
    if (list) list.push(it)
    else map.set(k, [it])
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .map(([key, list]) => ({ key, year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) - 1, items: list }))
}

/** The first day of the week containing `s`. */
export function weekStartOf(s: LocalDate, start: WeekStart = 'mon'): LocalDate {
  const d = parseLocalDate(s)
  const dow = d.getDay() // 0 = Sun
  const back = start === 'mon' ? (dow + 6) % 7 : dow
  return addDays(s, -back)
}

/** "SUN" */
export const weekdayShort = (s: LocalDate) => WEEKDAYS[parseLocalDate(s).getDay()].slice(0, 3).toUpperCase()
/** "Sun" */
export const weekdayTitle = (s: LocalDate) => WEEKDAYS[parseLocalDate(s).getDay()].slice(0, 3)
/** "29 NOV" (the stamp's date line). */
export const formatStampDate = (s: LocalDate) => `${dayOf(s)} ${MONTHS[monthOf(s)].slice(0, 3).toUpperCase()}`
/** "Sun 29 Nov" */
export const formatShortDate = (s: LocalDate) => `${weekdayTitle(s)} ${dayOf(s)} ${MONTHS[monthOf(s)].slice(0, 3)}`
/** "SUNDAY · 29 NOVEMBER" (Today's date line, set in caps by CSS or as is). */
export const formatLongDate = (s: LocalDate) => `${WEEKDAYS[parseLocalDate(s).getDay()]} · ${dayOf(s)} ${MONTHS[monthOf(s)]}`
/** "29 Nov 2026" */
export const formatFullDate = (s: LocalDate) => `${dayOf(s)} ${MONTHS[monthOf(s)].slice(0, 3)} ${yearOf(s)}`

/** "Watched today" / "Watched yesterday" / "Watched Sun 22 Nov" */
export function watchedPhrase(s: LocalDate, now: LocalDate = today()): string {
  const diff = daysBetween(s, now)
  if (diff === 0) return 'Watched today'
  if (diff === 1) return 'Watched yesterday'
  return `Watched ${formatShortDate(s)}${yearOf(s) !== yearOf(now) ? ` ${yearOf(s)}` : ''}`
}

/** "14:02" from a timestamp (24h, local). */
export const formatClock = (ms: number) => {
  const d = new Date(ms)
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`
}
