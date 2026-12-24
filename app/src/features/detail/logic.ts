/**
 * Pure helpers for the detail pages and the entry editor (F3). No React, no
 * Dexie: everything here is unit-tested in logic.test.ts.
 */
import type { Entry, Episode, Media, Season } from '../../db/db'
import { averageRating } from '../../lib/rating'
import type { WatchProvider, WatchProviders } from '../../lib/tmdb'
import { isFuture, isValidLocalDate, today, type LocalDate } from '../../lib/dates'
import { mainTitle } from '../../lib/text'

type Unit = Pick<Entry, 'season' | 'episode'>

/** Entry scope for TV: the whole show, a season, or one episode. */
export type EntryScope = 'show' | 'season' | 'episode'

export function scopeOf(e: Partial<Unit>): EntryScope {
  if (e.season != null && e.episode != null) return 'episode'
  if (e.season != null) return 'season'
  return 'show'
}

/** The newest entry (input is any order). */
export function latestEntry(entries: Entry[]): Entry | undefined {
  let best: Entry | undefined
  for (const e of entries) {
    if (!best || e.watchedOn > best.watchedOn || (e.watchedOn === best.watchedOn && e.accession > best.accession)) best = e
  }
  return best
}

/**
 * The entry your verdict (the stars, the hero badge) comes from, given entries newest first. A film: the latest log.
 * A show: the latest log with stars, since most episode logs are quick ones without any, and one of those shouldn't
 * turn the page "unrated."
 */
export function verdictEntry(type: 'movie' | 'tv', entries: Entry[]): Entry | undefined {
  return type === 'tv' ? (entries.find((e) => e.rating) ?? entries[0]) : entries[0]
}

/** Your average rating across rated entries (null when none are rated). */
export function averageFor(entries: Entry[]): number | null {
  return averageRating(entries.map((e) => e.rating))
}

/** Count of entries that have a rating. */
export const ratedCount = (entries: Entry[]) => entries.filter((e) => e.rating != null).length

/**
 * A short excerpt of a review for a history row: whitespace collapsed, cut at a
 * word boundary near `max` characters with an ellipsis.
 */
export function reviewExcerpt(text: string, max = 140): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max + 1)
  const space = cut.lastIndexOf(' ')
  const head = (space > max * 0.6 ? cut.slice(0, space) : t.slice(0, max)).replace(/[\s.,;:!?–—-]+$/, '')
  return `${head}…`
}

/** Spec §12.7: titles of 12 characters or fewer are set in display caps. */
export const isShortTitle = (title: string) => [...title.trim()].length <= 12

const FILLER = new Set(
  'about after again also been before being could does down each even every from have here into just like made make many more most much must never only other over same should some such than that their them then there these they this those through very well were what when where which while will with would your'.split(' '),
)

/**
 * The one marker word allowed in the tagline line (spec §12.7): the longest
 * word of 4+ letters that isn't a filler word or a contraction (the last one
 * on ties, since taglines land on their final word). null when there is none.
 */
export function pickMarkerWord(tagline: string | undefined): string | null {
  if (!tagline) return null
  let best: string | null = null
  for (const raw of tagline.split(/\s+/)) {
    const w = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    if (/['’]/.test(w) || FILLER.has(w.toLowerCase())) continue
    if ([...w].length >= 4 && (!best || [...w].length >= [...best].length)) best = w
  }
  return best
}

/** Split text around the first occurrence of `word`, for rendering a marker. */
export function splitAround(text: string, word: string | null): [string, string, string] | null {
  if (!word) return null
  const i = text.indexOf(word)
  if (i < 0) return null
  return [text.slice(0, i), word, text.slice(i + word.length)]
}

export function formatRuntime(min: number | null | undefined): string {
  if (!min || min <= 0) return ''
  return `${min} min`
}

/** Caption under the detail title: "1957 · 110 min · Akira Kurosawa" / "2022 · 2 seasons · Dan Erickson". */
export function detailCaption(m: Pick<Media, 'type' | 'year' | 'runtime' | 'directors' | 'numberOfSeasons'>): string {
  const parts: string[] = []
  if (m.year) parts.push(String(m.year))
  if (m.type === 'tv') {
    if (m.numberOfSeasons) parts.push(m.numberOfSeasons === 1 ? '1 season' : `${m.numberOfSeasons} seasons`)
  } else if (m.runtime) parts.push(formatRuntime(m.runtime))
  if (m.directors?.length) parts.push(m.directors.slice(0, 2).join(', '))
  return parts.join(' · ')
}

/* ---------- Where to watch ------------------------------------------------------ */

export interface ProviderSection {
  kind: 'stream' | 'rent' | 'buy'
  label: string
  providers: WatchProvider[]
}

/** Stream (subscription + free + with ads, de-duplicated), Rent, Buy; empty sections dropped. */
/**
 * A provider's plain name: TMDB lists plan variants and resellers as their own providers ("Netflix" and "Netflix
 * Standard with Ads", "Hulu" and "Hulu (No Ads)", "Starz Amazon Channel"). Those collapse into the first one listed.
 */
export const providerBase = (name: string): string =>
  name
    .replace(/\s*\((?:no )?ads\)$/i, '')
    .replace(/\s+(?:standard|basic|premium)?\s*with ads$/i, '')
    .replace(/\s+(?:amazon|apple tv|roku premium) channels?$/i, '')
    .trim()
    .toLowerCase()

export function providerSections(wp: WatchProviders | undefined): ProviderSection[] {
  if (!wp) return []
  const uniq = (list: WatchProvider[]) => {
    const seen = new Set<string>()
    return list
      .slice()
      .sort((a, b) => a.priority - b.priority)
      .filter((p) => {
        const k = providerBase(p.name) || String(p.id)
        return seen.has(k) ? false : (seen.add(k), true)
      })
      .map((p) => ({ ...p, name: providerBase(p.name) || p.name }))
  }
  const out: ProviderSection[] = [
    { kind: 'stream', label: 'Stream', providers: uniq([...wp.flatrate, ...wp.free, ...wp.ads]) },
    { kind: 'rent', label: 'Rent', providers: uniq(wp.rent) },
    { kind: 'buy', label: 'Buy', providers: uniq(wp.buy) },
  ]
  return out.filter((s) => s.providers.length > 0)
}

/* ---------- TV progress ------------------------------------------------------------ */

/** Seasons that count (TMDB's "Specials" season 0 is dropped upstream; guard anyway). */
export const realSeasons = (m: Pick<Media, 'seasons'>): Season[] => (m.seasons ?? []).filter((s) => s.number > 0).sort((a, b) => a.number - b.number)

/** How an episode is watched: its own entry, covered by a season / whole-show entry, or not at all. */
export type EpisodeState = 'logged' | 'covered' | 'none'

export interface WatchIndex {
  /** "s:e" → own live episode entries, newest first. */
  episodes: Map<string, Entry[]>
  /** Seasons with a season-level entry. */
  seasons: Set<number>
  /** A whole-show entry exists. */
  show: boolean
}

const epKey = (s: number, e: number) => `${s}:${e}`

/** Index a show's live entries for fast episode lookups. */
export function indexWatches(entries: Entry[]): WatchIndex {
  const idx: WatchIndex = { episodes: new Map(), seasons: new Set(), show: false }
  for (const e of entries) {
    if (e.deletedAt) continue
    const scope = scopeOf(e)
    if (scope === 'show') idx.show = true
    else if (scope === 'season') idx.seasons.add(e.season!)
    else {
      const k = epKey(e.season!, e.episode!)
      const list = idx.episodes.get(k) ?? []
      list.push(e)
      idx.episodes.set(k, list)
    }
  }
  for (const list of idx.episodes.values()) list.sort((a, b) => (a.watchedOn < b.watchedOn ? 1 : a.watchedOn > b.watchedOn ? -1 : b.accession - a.accession))
  return idx
}

export function episodeState(idx: WatchIndex, season: number, episode: number): EpisodeState {
  if (idx.episodes.has(epKey(season, episode))) return 'logged'
  if (idx.seasons.has(season) || idx.show) return 'covered'
  return 'none'
}

/** Own entries for one episode, newest first. */
export const episodeEntries = (idx: WatchIndex, season: number, episode: number): Entry[] => idx.episodes.get(epKey(season, episode)) ?? []

/** Has this episode aired (unknown air dates count as aired)? */
export const hasAired = (ep: Pick<Episode, 'airDate'>, now: LocalDate = today()) => !ep.airDate || !isFuture(ep.airDate, now)

export interface SeasonProgress {
  watched: number
  total: number
  complete: boolean
}

/**
 * Watched episodes out of the season's total. A season or whole-show entry
 * covers every episode. Episode numbers beyond the total still count (TMDB
 * counts can lag), but `watched` is capped at `total`.
 */
export function seasonProgress(idx: WatchIndex, season: Pick<Season, 'number' | 'episodeCount'>): SeasonProgress {
  const total = Math.max(0, season.episodeCount)
  if (idx.show || idx.seasons.has(season.number)) return { watched: total, total, complete: total > 0 }
  let watched = 0
  for (const k of idx.episodes.keys()) if (k.startsWith(`${season.number}:`)) watched++
  watched = Math.min(watched, total)
  return { watched, total, complete: total > 0 && watched >= total }
}

/** Whole-show progress over every real season. */
export function showProgress(idx: WatchIndex, seasons: Season[]): SeasonProgress {
  let watched = 0
  let total = 0
  for (const s of seasons) {
    const p = seasonProgress(idx, s)
    watched += p.watched
    total += p.total
  }
  return { watched, total, complete: total > 0 && watched >= total }
}

/**
 * What "mark season watched" logs. A season that has finished airing is one season-level entry (one diary row, one
 * log in Today and the stats; the episodes read as "watched with the season"). A season still airing can't be
 * covered whole, so its aired, unwatched episodes are logged one by one. null: nothing left to mark.
 */
export function seasonMarkPlan(
  idx: WatchIndex,
  season: number,
  episodes: Episode[] | null,
  now: LocalDate = today(),
): { kind: 'season' } | { kind: 'episodes'; episodes: Episode[] } | null {
  if (idx.show || idx.seasons.has(season)) return null
  if (!episodes || episodes.length === 0) return { kind: 'season' }
  const todo = episodesToMark(idx, season, episodes, now)
  if (!todo.length) return null
  return episodes.every((ep) => hasAired(ep, now)) ? { kind: 'season' } : { kind: 'episodes', episodes: todo }
}

/** "Mark season watched": aired episodes with no own entry and not covered, in order. */
export function episodesToMark(idx: WatchIndex, season: number, episodes: Episode[], now: LocalDate = today()): Episode[] {
  return episodes
    .filter((ep) => hasAired(ep, now) && episodeState(idx, season, ep.number) === 'none')
    .sort((a, b) => a.number - b.number)
}

/**
 * The next episode to watch: in the first season that isn't complete, the
 * first aired episode with no watch. Uses the loaded episode list when there
 * is one, else the lowest unwatched number up to the season's count.
 * null when everything is watched (or nothing is known yet).
 */
export function nextEpisode(idx: WatchIndex, seasons: Season[], now: LocalDate = today()): { season: number; episode: number } | null {
  if (idx.show) return null
  for (const s of seasons) {
    if (s.number <= 0 || seasonProgress(idx, s).complete || idx.seasons.has(s.number)) continue
    if (s.episodes?.length) {
      const ep = s.episodes
        .slice()
        .sort((a, b) => a.number - b.number)
        .find((e) => episodeState(idx, s.number, e.number) === 'none')
      if (!ep) continue
      if (!hasAired(ep, now)) return null
      return { season: s.number, episode: ep.number }
    }
    if (s.airDate && isFuture(s.airDate, now)) return null
    for (let n = 1; n <= s.episodeCount; n++) if (episodeState(idx, s.number, n) === 'none') return { season: s.number, episode: n }
  }
  return null
}

/* ---------- Entry editor ------------------------------------------------------------ */

/** The editable fields of an entry. */
export type EntryDraft = Pick<Entry, 'watchedOn' | 'rating' | 'liked' | 'rewatch' | 'review' | 'spoilers' | 'tags' | 'season' | 'episode'>

export const EDITABLE: (keyof EntryDraft)[] = ['watchedOn', 'rating', 'liked', 'rewatch', 'review', 'spoilers', 'tags', 'season', 'episode']

export function draftOf(e: Entry): EntryDraft {
  return {
    watchedOn: e.watchedOn,
    rating: e.rating,
    liked: e.liked,
    rewatch: e.rewatch,
    review: e.review,
    spoilers: e.spoilers,
    tags: [...e.tags],
    season: e.season ?? null,
    episode: e.episode ?? null,
  }
}

const sameValue = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : (a ?? null) === (b ?? null)

/** Only the fields of `next` that differ from `base` (what updateEntry should receive). */
export function diffDraft(base: EntryDraft, next: EntryDraft): Partial<EntryDraft> {
  const out: Partial<EntryDraft> = {}
  for (const k of EDITABLE) {
    if (!sameValue(base[k], next[k])) (out as Record<string, unknown>)[k] = next[k]
  }
  return out
}

/** Change the TV scope of a draft, keeping sensible season / episode numbers. */
export function withScope(d: EntryDraft, scope: EntryScope, firstSeason = 1): EntryDraft {
  if (scope === 'show') return { ...d, season: null, episode: null }
  const season = d.season ?? firstSeason
  if (scope === 'season') return { ...d, season, episode: null }
  return { ...d, season, episode: d.episode ?? 1 }
}

/** Validate a watched date for the editor (valid, not in the future). */
export function validWatchedOn(s: string, now: LocalDate = today()): boolean {
  // A real calendar day ('2026-02-30' is not: parseLocalDate would throw during render), not in the future.
  return isValidLocalDate(s) && !isFuture(s, now)
}

/* ---------- v2 film page (mockup film.js) ------------------------------------------- */

/**
 * The film page's giant title (mockup film.js wrapTitle): words packed into lines of about ten characters
 * ("|" = line break), at most five lines, ending in a full stop. "The Grand Budapest Hotel" →
 * "the grand|budapest|hotel." (case is the CSS's job).
 */
export function wrapTitle(t: string): string {
  const clean = t.replace(/\s+/g, ' ').trim()
  if (!clean) return '.'
  let lines = packTitle(clean)
  // Too long for five lines: drop the subtitle ("dr. strangelove or: how i learned…" → "dr. strangelove."), and if
  // it still doesn't fit, end on "…" rather than on a full stop that changes the meaning (A9).
  if (lines.length > 5) {
    const short = mainTitle(clean, 40)
    if (short !== clean) lines = packTitle(short)
  }
  if (lines.length > 5) return `${lines.slice(0, 5).join('|').replace(/[.!?,:;]+$/, '')}…`
  return `${lines.join('|').replace(/[.!?]+$/, '')}.`
}

/** Words packed into lines of about ten characters. */
function packTitle(clean: string): string[] {
  const words = clean.split(' ')
  const len = clean.length
  const longest = Math.max(...words.map((w) => w.length))
  const lines = Math.max(1, Math.round(len / 10))
  const target = Math.max(longest, Math.ceil(len / lines))
  const out: string[] = []
  let cur = ''
  for (const w of words) {
    if (cur && `${cur} ${w}`.length > target + 1) {
      out.push(cur)
      cur = w
    } else cur = cur ? `${cur} ${w}` : w
  }
  if (cur) out.push(cur)
  return out
}

/**
 * Synopsis split (mockup film.js splitSyn): the tagline (or the overview's first short sentence) becomes the
 * display quote, lowercased and ending in one full stop; the rest is the body.
 */
export function splitSynopsis(overview: string | undefined, tagline: string | undefined): { quote: string; body: string } {
  const ov = (overview ?? '').trim()
  let quote = ''
  let body = ov
  if (tagline && tagline.trim()) quote = tagline.trim()
  else if (ov) {
    const m = ov.match(/^(.+?[.!?])(\s+|$)/)
    if (m && m[1].length <= 140) {
      quote = m[1]
      body = ov.slice(m[0].length).trim()
    }
  }
  if (quote) quote = `${quote.toLowerCase().replace(/[\s.!?…]+$/, '')}.`
  return { quote, body }
}

export interface VideoLike {
  key: string
  site?: string
  type?: string
  official?: boolean
  published_at?: string
  iso_639_1?: string
}

/** The YouTube trailer to link: official trailers first, then English, then newest; teasers if no trailer. */
export function pickTrailer(videos: VideoLike[] | undefined): string | null {
  const yt = (videos ?? []).filter((v) => v.site === 'YouTube' && v.key && (v.type === 'Trailer' || v.type === 'Teaser'))
  if (!yt.length) return null
  const score = (v: VideoLike) => (v.type === 'Trailer' ? 4 : 0) + (v.official ? 2 : 0) + (!v.iso_639_1 || v.iso_639_1 === 'en' ? 1 : 0)
  yt.sort((a, b) => score(b) - score(a) || (b.published_at ?? '').localeCompare(a.published_at ?? ''))
  return yt[0].key
}

/** "s1 e3" / "season 2" / "" for a film or whole-show entry. */
export function unitLabel(e: Partial<Unit>): string {
  if (e.season != null && e.episode != null) return `s${e.season} e${e.episode}`
  if (e.season != null) return `season ${e.season}`
  return ''
}

/** "1h 49m" (mockup core.js fmtRuntime). */
export function fmtRuntime(m: number | null | undefined): string {
  if (!m) return ''
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`
}

/**
 * The hero's meta line in parts, so the people in it can be links: `lead` "1999 · 2h 16m", `people` (the first two
 * directors, joined " & "; a show's first creator) and `by` ("created by " for a show, else '').
 */
export function metaParts(m: Media): { lead: string; by: string; people: string[] } {
  const tv = m.type === 'tv'
  const n = m.numberOfSeasons ?? m.seasons?.length ?? 0
  const lead = [m.year ? String(m.year) : '', tv ? (n ? `${n} season${n > 1 ? 's' : ''}` : 'series') : fmtRuntime(m.runtime)].filter(Boolean).join(' · ')
  const people = (m.directors ?? []).slice(0, tv ? 1 : 2)
  return { lead, by: tv && people.length ? 'created by ' : '', people }
}

/** year · runtime · director (film) / year · seasons · created by (show) */
export function metaLine(m: Media): string {
  const { lead, by, people } = metaParts(m)
  return [lead, people.length ? `${by}${people.join(' & ')}` : ''].filter(Boolean).join(' · ')
}

/**
 * The person each name in the meta line links to: matched by name among the title's directors / creators from TMDB,
 * null when the name isn't there (the cached Media only stores names).
 */
export function linkPeople<P extends { name: string }>(names: string[], makers: readonly P[] | undefined): { name: string; person: P | null }[] {
  return names.map((name) => ({ name, person: makers?.find((p) => p.name === name) ?? null }))
}

