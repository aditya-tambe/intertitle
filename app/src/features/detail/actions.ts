/**
 * Writes used by the show page (F3). Everything goes through the entry repo,
 * so the outbox is filled in the same transaction.
 */
import type { Entry, Episode } from '../../db/db'
import { deleteEntry, logEntries, logEntry, restoreEntry } from '../../db/entries'
import { today, type LocalDate } from '../../lib/dates'
import { UNDATED_TAG } from '../stats/compute'
import { episodeEntries, indexWatches, seasonMarkPlan } from './logic'

/** Quick-log one episode (no rating), dated today. */
export function logEpisode(mediaKey: string, season: number, episode: number): Promise<Entry> {
  return logEntry({ mediaKey, season, episode, watchedOn: today() })
}

/**
 * Un-log an episode: soft-deletes its most recent own entry (earlier rewatches
 * stay). Returns the deleted entry id for Undo, or null when there was none.
 */
export async function unlogEpisode(entries: Entry[], season: number, episode: number): Promise<string | null> {
  const own = episodeEntries(indexWatches(entries), season, episode)
  const latest = own[0]
  if (!latest) return null
  await deleteEntry(latest.id)
  return latest.id
}

/** When "mark season watched" says you watched it: a day, or "some time ago" (no date, as the log sheet's chip). */
export type SeasonWhen = { on: LocalDate } | { undated: true }

/**
 * "Mark season watched" (no rating), on the day you chose. A season that has finished airing (or whose episode list
 * isn't loaded) is one season-level entry, so catching up on an old season doesn't flood the diary with ten rows; a
 * season still airing logs its aired, not-yet-watched episodes one by one, in one transaction (seasonMarkPlan).
 * Returns the created entries (for Undo); none when the season is already covered.
 */
export async function markSeasonWatched(mediaKey: string, season: number, entries: Entry[], episodes: Episode[] | null, when: SeasonWhen = { on: today() }): Promise<Entry[]> {
  const plan = seasonMarkPlan(indexWatches(entries), season, episodes)
  if (!plan) return []
  const day = 'on' in when && when.on <= today() ? when.on : today()
  const tags = 'undated' in when ? [UNDATED_TAG] : []
  if (plan.kind === 'season') return [await logEntry({ mediaKey, season, episode: null, watchedOn: day, tags })]
  return logEntries(plan.episodes.map((ep) => ({ mediaKey, season, episode: ep.number, watchedOn: day, tags: [...tags] })))
}

/** Undo for several logged entries (soft delete each). */
export async function undoLogged(ids: string[]): Promise<void> {
  for (const id of ids) await deleteEntry(id)
}

/** Undo for a delete. */
export const undoDelete = (id: string) => restoreEntry(id)
