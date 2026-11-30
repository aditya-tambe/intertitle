/**
 * Writes used by the show page (F3). Everything goes through the entry repo,
 * so the outbox is filled in the same transaction.
 */
import type { Entry, Episode } from '../../db/db'
import { deleteEntry, logEntries, logEntry, restoreEntry } from '../../db/entries'
import { today } from '../../lib/dates'
import { episodeEntries, episodesToMark, indexWatches } from './logic'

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

/**
 * "Mark season watched": logs every aired, not-yet-watched episode of the season
 * as its own entry (no rating, dated today) in one transaction. When the
 * episode list isn't available (offline, never opened), it logs one
 * season-level entry instead, unless the season is already covered.
 * Returns the created entries (for Undo).
 */
export async function markSeasonWatched(mediaKey: string, season: number, entries: Entry[], episodes: Episode[] | null): Promise<Entry[]> {
  const idx = indexWatches(entries)
  if (!episodes || episodes.length === 0) {
    if (idx.show || idx.seasons.has(season)) return []
    return [await logEntry({ mediaKey, season, episode: null, watchedOn: today() })]
  }
  const todo = episodesToMark(idx, season, episodes)
  if (!todo.length) return []
  const day = today()
  return logEntries(todo.map((ep) => ({ mediaKey, season, episode: ep.number, watchedOn: day })))
}

/** Undo for several logged entries (soft delete each). */
export async function undoLogged(ids: string[]): Promise<void> {
  for (const id of ids) await deleteEntry(id)
}

/** Undo for a delete. */
export const undoDelete = (id: string) => restoreEntry(id)
