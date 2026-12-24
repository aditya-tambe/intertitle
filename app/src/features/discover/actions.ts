/**
 * Discovery actions (F6) that touch Dexie, always through the repos so the
 * outbox is filled. Tested with fake-indexeddb (actions.test.ts).
 */
import type { Entry } from '../../db/db'
import { logEntry } from '../../db/entries'
import { isOnWatchlist, removeFromWatchlist, restoreWatchlistItem } from '../../db/watchlist'

/**
 * "Logging an item that's on the watchlist asks to remove it" (PLAN §5 F6).
 * The default answer is yes: the item comes off at once and the toast offers
 * Undo. Returns true when something was removed.
 */
export async function takeOffWatchlistAfterLog(entry: Pick<Entry, 'mediaKey' | 'deletedAt'>): Promise<boolean> {
  if (entry.deletedAt) return false
  if (!(await isOnWatchlist(entry.mediaKey))) return false
  await removeFromWatchlist(entry.mediaKey)
  return true
}

/** Undo of the above (and of Remove on the Watchlist screen): keeps addedAt and the note. */
export function keepOnWatchlist(mediaKey: string): Promise<void> {
  return restoreWatchlistItem(mediaKey)
}

/**
 * Continue watching's one-tap log: an unrated entry for one episode. Dated today unless `watchedOn` says otherwise
 * (Today's up next passes the log sheet's default day, so a morning tap counts for last night).
 */
export function logEpisode(mediaKey: string, season: number, episode: number, watchedOn?: string): Promise<Entry> {
  return logEntry(watchedOn ? { mediaKey, season, episode, watchedOn } : { mediaKey, season, episode })
}
