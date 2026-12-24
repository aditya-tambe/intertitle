/**
 * Pure stats functions (PLAN.md §5 F5, spec §12.8): totals, histogram,
 * calendar, per-month, top directors / genres / decades / countries, streak,
 * rewatch share, average, the Year card's top films. No DOM, no Dexie:
 * everything takes Entry[] (from useEntries()) and Map<string, Media>
 * (from useAllMedia()). Unit-tested in compute.test.ts.
 *
 * Decisions (noted for the report):
 * - Deleted entries (deletedAt set) are always ignored.
 * - "Logs" = entries (accessions); every watch counts, rewatches included.
 * - Top directors / genres / countries / decades count DISTINCT titles, so
 *   rewatching one film does not inflate a director. Directors are films only
 *   (a show's `directors` are its creators).
 * - Hours: a film = its runtime; an episode = that episode's runtime (else the
 *   show's typical episode runtime); a season = its episode count × runtime;
 *   a whole-show entry = its episode count × runtime. Unknown runtimes add 0.
 * - A 5-star day is a day with at least one entry rated 10.
 * - Letterboxd "watched, no date" imports (tag letterboxd-watched) carry the
 *   day they were MARKED, not watched: a bulk "mark as watched" would read as
 *   hundreds of watches on one day. They count in all-time totals only, and
 *   never in a single year, the calendar, months, years, streaks or days.
 */
import type { Entry, Media } from '../../db/db'
import { addDays, daysBetween, isValidLocalDate, parseLocalDate, today as todayDate, yearOf, type LocalDate, type WeekStart } from '../../lib/dates'
import { averageRating } from '../../lib/rating'

/** A year, or every year. */
export type StatsYear = number | 'all'

/** Live, with a well-formed date (a malformed import row is skipped, never thrown on). */
const isAlive = (e: Entry) => !e.deletedAt && isValidLocalDate(e.watchedOn)

/** The tag Letterboxd import puts on "watched, no date" rows (features/data/letterboxd.ts). */
export const UNDATED_TAG = 'letterboxd-watched'
/** The entry's date is a real watch date (not an undated import's "marked on" day). */
export const isDated = (e: Entry) => !e.tags?.includes(UNDATED_TAG)
/** Alive and really dated: what every date-based stat counts. */
const isAliveDated = (e: Entry) => isAlive(e) && isDated(e)

/** Live entries in a year (dated ones only), or all of them. */
export function entriesIn(entries: Entry[], year: StatsYear): Entry[] {
  return entries.filter((e) => isAlive(e) && (year === 'all' || (isDated(e) && yearOf(e.watchedOn) === year)))
}

/** Years that have entries (newest first), always including the current year. */
export function statYears(entries: Entry[], now: LocalDate = todayDate()): number[] {
  const set = new Set<number>([yearOf(now)])
  for (const e of entries) if (isAliveDated(e)) set.add(yearOf(e.watchedOn))
  return [...set].sort((a, b) => b - a)
}

/** Parse a `?year=` / `:year` param: "all", a 4-digit year, or null when invalid. */
export function parseStatsYear(raw: string | null | undefined): StatsYear | null {
  if (raw == null || raw === '') return null
  if (raw === 'all') return 'all'
  if (!/^\d{4}$/.test(raw)) return null
  const y = Number(raw)
  return y >= 1870 && y <= 9999 ? y : null
}

/* ---------- Runtime ------------------------------------------------------ */

/** Minutes one entry stands for (see the header for the TV rules). */
export function entryMinutes(e: Entry, m: Media | undefined): number {
  if (!m) return 0
  const rt = m.runtime ?? 0
  if (m.type === 'movie') return rt > 0 ? rt : 0
  if (e.season != null) {
    const season = m.seasons?.find((s) => s.number === e.season)
    if (e.episode != null) {
      const ep = season?.episodes?.find((x) => x.number === e.episode)
      const r = ep?.runtime ?? rt
      return r > 0 ? r : 0
    }
    const count = season?.episodes?.length || season?.episodeCount || 0
    if (season?.episodes?.length) {
      const sum = season.episodes.reduce((a, x) => a + (x.runtime ?? rt), 0)
      if (sum > 0) return sum
    }
    return count * rt
  }
  const total = m.numberOfEpisodes ?? m.seasons?.reduce((a, s) => a + (s.episodeCount || 0), 0) ?? 0
  return total * rt
}

/* ---------- Totals ------------------------------------------------------- */

export interface Totals {
  /** Every entry (accession). */
  logs: number
  /** Film entries (watches, rewatches included). */
  filmLogs: number
  /** Distinct films. */
  films: number
  /** Distinct shows with any entry. */
  shows: number
  /** Episode entries. */
  episodes: number
  /** Season entries. */
  seasons: number
  minutes: number
  /** Minutes from films alone (the runtime dial's split when there is no previous year). */
  filmMinutes: number
  /** Rounded hours. */
  hours: number
  rewatches: number
  /** Rewatches / logs, 0–1 (0 when nothing is logged). */
  rewatchShare: number
  /** Average rating on the 1–10 scale (1 decimal), or null. */
  average: number | null
  rated: number
  liked: number
  reviews: number
  /** Distinct film directors. */
  directors: number
  /** Distinct countries across every title. */
  countries: number
  /** Days with at least one entry. */
  activeDays: number
}

export function totals(entries: Entry[], media: Map<string, Media>): Totals {
  const live = entries.filter(isAlive)
  const films = new Set<string>()
  const shows = new Set<string>()
  const directors = new Set<string>()
  const countries = new Set<string>()
  const days = new Set<string>()
  let filmLogs = 0
  let episodes = 0
  let seasons = 0
  let minutes = 0
  let filmMinutes = 0
  let rewatches = 0
  let liked = 0
  let reviews = 0
  for (const e of live) {
    const m = media.get(e.mediaKey)
    const isTv = m ? m.type === 'tv' : e.mediaKey.startsWith('tv:')
    if (isDated(e)) days.add(e.watchedOn)
    if (isTv) {
      shows.add(e.mediaKey)
      if (e.episode != null) episodes++
      else if (e.season != null) seasons++
    } else {
      filmLogs++
      films.add(e.mediaKey)
      for (const d of m?.directors ?? []) directors.add(d)
    }
    for (const c of m?.countries ?? []) countries.add(c)
    const mins = entryMinutes(e, m)
    minutes += mins
    if (!isTv) filmMinutes += mins
    if (e.rewatch) rewatches++
    if (e.liked) liked++
    if (e.review?.trim()) reviews++
  }
  const ratings = live.map((e) => e.rating)
  return {
    logs: live.length,
    filmLogs,
    films: films.size,
    shows: shows.size,
    episodes,
    seasons,
    minutes,
    filmMinutes,
    hours: Math.round(minutes / 60),
    rewatches,
    rewatchShare: live.length ? rewatches / live.length : 0,
    average: averageRating(ratings),
    rated: ratings.filter((r) => r != null).length,
    liked,
    reviews,
    directors: directors.size,
    countries: countries.size,
    activeDays: days.size,
  }
}

/* ---------- Ratings ------------------------------------------------------ */

/** 10 half-star bins: index 0 = ½ (rating 1) … index 9 = 5 (rating 10). */
export function ratingHistogram(entries: Entry[]): number[] {
  const bins = Array.from({ length: 10 }, () => 0)
  for (const e of entries) {
    if (!isAlive(e) || e.rating == null) continue
    const r = Math.round(e.rating)
    if (r >= 1 && r <= 10) bins[r - 1]++
  }
  return bins
}

/* ---------- Calendar ----------------------------------------------------- */

export type DayKind = 'none' | 'watched' | 'rewatch' | 'five'

export interface CalendarDay {
  date: LocalDate
  kind: DayKind
  count: number
  future: boolean
}

export interface YearCalendar {
  year: number
  /** Leading blank cells before 1 January (0–6), per week start. */
  offset: number
  /** Number of week columns (53 or 54). */
  columns: number
  days: CalendarDay[]
  /** Column index where each month starts (12 values). */
  monthColumns: number[]
  watchedDays: number
  fiveStarDays: number
}

/** Weekday index of a date in a week that starts on `start` (0 = first row). */
export function weekdayIndex(d: LocalDate, start: WeekStart = 'sun'): number {
  const w = parseLocalDate(d).getDay()
  return start === 'mon' ? (w + 6) % 7 : w
}

/**
 * The 365-dot "ticket-punch" calendar: one cell per day of `year`, laid out in
 * week columns (rows = weekdays). A day is `five` if any entry that day is
 * rated 10, `watched` if any entry is a first watch, `rewatch` if every entry
 * is a rewatch, else `none`.
 */
export function yearCalendar(entries: Entry[], year: number, opts: { weekStart?: WeekStart; now?: LocalDate } = {}): YearCalendar {
  const now = opts.now ?? todayDate()
  const start = `${year}-01-01`
  const offset = weekdayIndex(start, opts.weekStart ?? 'sun')
  const byDay = new Map<string, Entry[]>()
  for (const e of entries) {
    if (!isAliveDated(e) || yearOf(e.watchedOn) !== year) continue
    const list = byDay.get(e.watchedOn)
    if (list) list.push(e)
    else byDay.set(e.watchedOn, [e])
  }
  const len = daysBetween(start, `${year + 1}-01-01`)
  const days: CalendarDay[] = []
  const monthColumns: number[] = []
  let watchedDays = 0
  let fiveStarDays = 0
  for (let i = 0; i < len; i++) {
    const date = addDays(start, i)
    if (date.endsWith('-01')) monthColumns.push(Math.floor((offset + i) / 7))
    const list = byDay.get(date) ?? []
    let kind: DayKind = 'none'
    if (list.length) {
      watchedDays++
      if (list.some((e) => e.rating === 10)) {
        kind = 'five'
        fiveStarDays++
      } else if (list.every((e) => e.rewatch)) kind = 'rewatch'
      else kind = 'watched'
    }
    days.push({ date, kind, count: list.length, future: date > now })
  }
  return { year, offset, columns: Math.ceil((offset + len) / 7), days, monthColumns, watchedDays, fiveStarDays }
}

/* ---------- Per month / per year ---------------------------------------- */

/** Entries per month of `year` (12 values, January first). */
export function perMonth(entries: Entry[], year: number): number[] {
  const out = Array.from({ length: 12 }, () => 0)
  for (const e of entries) {
    if (!isAliveDated(e) || yearOf(e.watchedOn) !== year) continue
    out[Number(e.watchedOn.slice(5, 7)) - 1]++
  }
  return out
}

/** Entries per year, oldest first, with no gaps between the first and last year. */
export function perYear(entries: Entry[]): { year: number; count: number }[] {
  const counts = new Map<number, number>()
  for (const e of entries) if (isAliveDated(e)) counts.set(yearOf(e.watchedOn), (counts.get(yearOf(e.watchedOn)) ?? 0) + 1)
  if (!counts.size) return []
  const years = [...counts.keys()]
  const lo = Math.min(...years)
  const hi = Math.max(...years)
  const out: { year: number; count: number }[] = []
  for (let y = lo; y <= hi; y++) out.push({ year: y, count: counts.get(y) ?? 0 })
  return out
}

/* ---------- Leaders ------------------------------------------------------ */

export interface Ranked {
  name: string
  count: number
}

function rank(counts: Map<string, Set<string>>, n: number): Ranked[] {
  return [...counts.entries()]
    .map(([name, set]) => ({ name, count: set.size }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, n)
}

function tally(entries: Entry[], media: Map<string, Media>, pick: (m: Media) => string[] | undefined, filmsOnly = false) {
  const counts = new Map<string, Set<string>>()
  for (const e of entries) {
    if (!isAlive(e)) continue
    const m = media.get(e.mediaKey)
    if (!m || (filmsOnly && m.type !== 'movie')) continue
    for (const name of pick(m) ?? []) {
      if (!name) continue
      let set = counts.get(name)
      if (!set) counts.set(name, (set = new Set()))
      set.add(e.mediaKey)
    }
  }
  return counts
}

/** Top film directors by distinct films. */
export const topDirectors = (entries: Entry[], media: Map<string, Media>, n = 10) => rank(tally(entries, media, (m) => m.directors, true), n)
/**
 * TMDB gives shows paired genres ("Action & Adventure") where films get one each. Count a show under the film
 * words instead, or "action & adventure" sits as a third bubble beside "action" and "adventure".
 */
const TV_GENRES: Record<string, string[]> = { 'Action & Adventure': ['Action', 'Adventure'], 'Sci-Fi & Fantasy': ['Science Fiction', 'Fantasy'], 'War & Politics': ['War'] }
export const filmGenres = (genres: string[] | undefined) => [...new Set((genres ?? []).flatMap((g) => TV_GENRES[g] ?? [g]))]
/** Top genres by distinct titles. */
export const topGenres = (entries: Entry[], media: Map<string, Media>, n = 8) => rank(tally(entries, media, (m) => filmGenres(m.genres)), n)
/** Top countries by distinct titles. */
export const topCountries = (entries: Entry[], media: Map<string, Media>, n = 8) => rank(tally(entries, media, (m) => m.countries), n)

/** TMDB codes that aren't ISO 639-1, or that Intl names unhelpfully. 'xx' = no language (silent films, mostly). */
const LANG_FIX: Record<string, string | null> = { cn: 'Cantonese', zh: 'Mandarin', xx: null, sh: 'Serbo-Croatian' }
/** 'hi' → 'Hindi', 'ml' → 'Malayalam' (English names, so the list reads the same on every phone); null when unknown. */
export function languageName(code: string | undefined | null): string | null {
  if (!code) return null
  const c = code.toLowerCase()
  if (c in LANG_FIX) return LANG_FIX[c]
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' }).of(c)
    return name && name.toLowerCase() !== c ? name : null
  } catch {
    return null
  }
}
/**
 * The language a title was made in: its original language (TMDB's code), else the first spoken one. One per title,
 * so a Hindi film with an English song doesn't count twice; for Indian cinema this says more than the country.
 */
export const titleLanguage = (m: Media): string | null => languageName(m.originalLanguage) ?? m.languages?.[0] ?? null
/** Top original languages by distinct titles. */
export const topLanguages = (entries: Entry[], media: Map<string, Media>, n = 8) =>
  rank(tally(entries, media, (m) => { const l = titleLanguage(m); return l ? [l] : undefined }), n)

/* ---------- TV ----------------------------------------------------------- */

export interface ShowTally {
  mediaKey: string
  /** Episode entries (a season or whole-show entry counts its episodes when known). */
  episodes: number
  minutes: number
  /** Every entry for the show. */
  logs: number
}

/** Episodes a TV entry stands for: 1 for an episode, the season's count for a season, the show's for a whole show. */
export function entryEpisodes(e: Entry, m: Media | undefined): number {
  if (e.episode != null) return 1
  if (!m) return 0
  if (e.season != null) {
    const s = m.seasons?.find((x) => x.number === e.season)
    return s?.episodes?.length || s?.episodeCount || 0
  }
  return m.numberOfEpisodes ?? m.seasons?.reduce((a, s) => a + (s.episodeCount || 0), 0) ?? 0
}

/** Shows in the period, most episodes first (then most minutes, then title key). */
export function topShows(entries: Entry[], media: Map<string, Media>, n = 5): ShowTally[] {
  const by = new Map<string, ShowTally>()
  for (const e of entries) {
    if (!isAlive(e)) continue
    const m = media.get(e.mediaKey)
    if (!(m ? m.type === 'tv' : e.mediaKey.startsWith('tv:'))) continue
    const t = by.get(e.mediaKey) ?? { mediaKey: e.mediaKey, episodes: 0, minutes: 0, logs: 0 }
    t.episodes += entryEpisodes(e, m)
    t.minutes += entryMinutes(e, m)
    t.logs++
    by.set(e.mediaKey, t)
  }
  return [...by.values()].sort((a, b) => b.episodes - a.episodes || b.minutes - a.minutes || a.mediaKey.localeCompare(b.mediaKey)).slice(0, n)
}

export interface DecadeCount {
  decade: number
  label: string
  count: number
}

/** "50s" for 1930–2029, otherwise the full "1920s" (so 1920s ≠ 2020s). */
export const decadeLabel = (d: number) => (d >= 1930 && d < 2030 ? `${String(d).slice(2)}s` : `${d}s`)

/** Distinct titles per release decade, oldest first. */
export function decades(entries: Entry[], media: Map<string, Media>): DecadeCount[] {
  const counts = tally(entries, media, (m) => (m.year ? [String(Math.floor(m.year / 10) * 10)] : undefined))
  return [...counts.entries()]
    .map(([d, set]) => ({ decade: Number(d), label: decadeLabel(Number(d)), count: set.size }))
    .sort((a, b) => a.decade - b.decade)
}

/* ---------- Streak ------------------------------------------------------- */

export interface Streak {
  days: number
  start: LocalDate | null
  end: LocalDate | null
}

/** The longest run of consecutive days with at least one entry (latest run wins ties). */
export function longestStreak(entries: Entry[]): Streak {
  const days = [...new Set(entries.filter(isAliveDated).map((e) => e.watchedOn))].sort()
  if (!days.length) return { days: 0, start: null, end: null }
  let best: Streak = { days: 1, start: days[0], end: days[0] }
  let runStart = days[0]
  let run = 1
  for (let i = 1; i < days.length; i++) {
    if (daysBetween(days[i - 1], days[i]) === 1) run++
    else {
      run = 1
      runStart = days[i]
    }
    if (run >= best.days) best = { days: run, start: runStart, end: days[i] }
  }
  return best
}

/* ---------- Top films (Year card) --------------------------------------- */

export interface TopFilm {
  mediaKey: string
  media: Media | undefined
  /** Best rating among the period's entries, or null. */
  rating: number | null
  liked: boolean
  watches: number
  lastWatched: LocalDate
}

/**
 * The period's best titles: films only (TV fills in only when no film was
 * logged), ranked by best rating, then liked, then watch count, then most
 * recently watched.
 */
export function topFilms(entries: Entry[], media: Map<string, Media>, n = 5): TopFilm[] {
  const by = new Map<string, TopFilm>()
  for (const e of entries) {
    if (!isAlive(e)) continue
    const m = media.get(e.mediaKey)
    const t = by.get(e.mediaKey)
    if (!t) by.set(e.mediaKey, { mediaKey: e.mediaKey, media: m, rating: e.rating, liked: e.liked, watches: 1, lastWatched: e.watchedOn })
    else {
      t.watches++
      if (e.rating != null && (t.rating == null || e.rating > t.rating)) t.rating = e.rating
      t.liked ||= e.liked
      if (e.watchedOn > t.lastWatched) t.lastWatched = e.watchedOn
    }
  }
  const all = [...by.values()]
  const isFilm = (t: TopFilm) => (t.media ? t.media.type === 'movie' : t.mediaKey.startsWith('movie:'))
  const films = all.filter(isFilm)
  const pool = films.length ? films : all
  return pool
    .sort(
      (a, b) =>
        (b.rating ?? 0) - (a.rating ?? 0) ||
        Number(b.liked) - Number(a.liked) ||
        b.watches - a.watches ||
        (a.lastWatched < b.lastWatched ? 1 : a.lastWatched > b.lastWatched ? -1 : 0) ||
        (a.media?.title ?? a.mediaKey).localeCompare(b.media?.title ?? b.mediaKey),
    )
    .slice(0, n)
}

/* ---------- Everything --------------------------------------------------- */

export interface StatsSummary {
  year: StatsYear
  totals: Totals
  histogram: number[]
  /** Only for a single year. */
  calendar: YearCalendar | null
  /** 12 months for a year; null for all time. */
  months: number[] | null
  /** Per year for all time; null for a single year. */
  years: { year: number; count: number }[] | null
  directors: Ranked[]
  genres: Ranked[]
  countries: Ranked[]
  /** Original languages, by distinct titles. */
  languages: Ranked[]
  /** Shows, most episodes first. */
  shows: ShowTally[]
  /** TV alone: episodes watched (seasons and whole shows count theirs) and rounded hours. */
  tv: { episodes: number; hours: number }
  decades: DecadeCount[]
  streak: Streak
  /** The previous year's hours (single year only), for the runtime dial. */
  previousHours: number | null
  /**
   * Hours to compare this year's with (single year only): the whole previous year for a past year, and the previous
   * year up to the same date while the year is still running. null when there's nothing to compare with.
   */
  compareHours: number | null
  /** Year of the first entry ever (for "412 in the archive since 2019"). */
  since: number | null
  /** All-time log count. */
  archive: number
}

export function computeStats(entries: Entry[], media: Map<string, Media>, year: StatsYear, opts: { weekStart?: WeekStart; now?: LocalDate } = {}): StatsSummary {
  const live = entries.filter(isAlive)
  const list = entriesIn(live, year)
  const datedLive = live.filter(isDated)
  const first = (datedLive.length ? datedLive : live).reduce<string | null>((a, e) => (a == null || e.watchedOn < a ? e.watchedOn : a), null)
  let previousHours: number | null = null
  let compareHours: number | null = null
  if (year !== 'all') {
    const prev = entriesIn(live, year - 1)
    previousHours = prev.length ? totals(prev, media).hours : null
    const now = opts.now ?? todayDate()
    const running = yearOf(now) === year
    const upTo = `${year - 1}${now.slice(4)}`
    const prevToDate = running ? prev.filter((e) => e.watchedOn <= upTo) : prev
    compareHours = prevToDate.length ? totals(prevToDate, media).hours : null
  }
  const shows = topShows(list, media, 100)
  const tvMinutes = shows.reduce((a, t) => a + t.minutes, 0)
  return {
    year,
    totals: totals(list, media),
    histogram: ratingHistogram(list),
    calendar: year === 'all' ? null : yearCalendar(list, year, opts),
    months: year === 'all' ? null : perMonth(list, year),
    years: year === 'all' ? perYear(list) : null,
    directors: topDirectors(list, media, 10),
    genres: topGenres(list, media, 8),
    countries: topCountries(list, media, 8),
    languages: topLanguages(list, media, 50),
    shows: shows.slice(0, 5),
    tv: { episodes: shows.reduce((a, t) => a + t.episodes, 0), hours: Math.round(tvMinutes / 60) },
    decades: decades(list, media),
    streak: longestStreak(list),
    previousHours,
    compareHours,
    since: first ? yearOf(first) : null,
    archive: live.length,
  }
}

/** Index of the busiest month (ties → earliest), or -1 when empty. */
export function busiestMonth(months: number[]): number {
  let best = -1
  for (let i = 0; i < months.length; i++) if (months[i] > 0 && (best < 0 || months[i] > months[best])) best = i
  return best
}

/** Change in hours on the comparison period as a whole percentage, or null when there's nothing to compare. */
export function hoursChange(hours: number, compare: number | null): number | null {
  if (compare == null || compare <= 0) return null
  return Math.round(((hours - compare) / compare) * 100)
}

/** Rewatch share as a whole percentage. */
export const percent = (x: number) => Math.round(x * 100)
