/**
 * The on-device database (IndexedDB via Dexie). This is the SOURCE OF TRUTH:
 * the app reads and writes here instantly, offline or not. Sync to Supabase
 * happens later in the background by draining the `outbox` table.
 *
 * Rule for every synced table (entries, watchlist): rows are never
 * hard-deleted. Deleting sets `deletedAt`, so the deletion can sync to other
 * devices too. All writes go through the repo modules next to this file
 * (entries.ts, watchlist.ts, media.ts, meta.ts, outbox.ts, backup.ts).
 */
import Dexie, { type EntityTable } from 'dexie'

export type MediaType = 'movie' | 'tv'

/** "movie:603" / "tv:1396" */
export const mediaKey = (type: MediaType, tmdbId: number): string => `${type}:${tmdbId}`

/** Splits "movie:603" into its parts. Returns null for anything malformed. */
export function parseMediaKey(key: string): { type: MediaType; tmdbId: number } | null {
  const m = /^(movie|tv):(\d+)$/.exec(key)
  return m ? { type: m[1] as MediaType, tmdbId: Number(m[2]) } : null
}

export interface CastMember {
  name: string
  character: string
}

/** TV: one episode, loaded lazily per season (see getSeasonEpisodes in media.ts). */
export interface Episode {
  number: number
  name: string
  /** "YYYY-MM-DD" or null when unknown / unaired. */
  airDate: string | null
  /** Minutes, or null. */
  runtime: number | null
}

export interface Season {
  number: number
  name: string
  episodeCount: number
  airDate?: string | null
  posterPath?: string | null
  /** Filled lazily the first time the season is opened. */
  episodes?: Episode[]
}

/** A film or show, cached from TMDB. Key looks like "movie:603" or "tv:1396". */
export interface Media {
  key: string
  type: MediaType
  tmdbId: number
  title: string
  originalTitle?: string
  originalLanguage?: string
  year?: number
  /** "YYYY-MM-DD" release (film) or first air date (show). */
  releaseDate?: string | null
  posterPath?: string | null
  backdropPath?: string | null
  /** Film: minutes. Show: typical episode runtime in minutes. */
  runtime?: number | null
  /** Film: directors. Show: creators. */
  directors?: string[]
  genres?: string[]
  overview?: string
  tagline?: string
  /** Top 8 billed. */
  cast?: CastMember[]
  /** Production / origin countries as English names ("Japan"). */
  countries?: string[]
  /** Spoken / original languages as English names ("Japanese"). */
  languages?: string[]
  voteAverage?: number | null
  /** TMDB status, e.g. "Released", "Returning Series", "Ended". */
  status?: string
  /** TV only. */
  numberOfSeasons?: number
  numberOfEpisodes?: number
  /** TV only: seasons (specials, season 0, are left out). */
  seasons?: Season[]
  /** Optional catalogue short title for covers ("Hidden Fortress"). */
  shortTitle?: string
  /** true once full details were fetched (search results only cache a stub). */
  detailed?: boolean
  fetchedAt: number
}

/** Fields every synced row carries. */
export interface Synced {
  updatedAt: number
  deletedAt: number | null
}

/** One diary entry: "I watched X on this date". */
export interface Entry extends Synced {
  id: string
  mediaKey: string
  /** TV only. Both null = the whole show; season only = a season; both = one episode. */
  season?: number | null
  episode?: number | null
  /** Local date "YYYY-MM-DD" (not a timestamp, so time zones can't shift it). */
  watchedOn: string
  /** Half-stars as an integer 1–10 (7 = 3½★). null = no rating. Integers avoid float bugs. */
  rating: number | null
  liked: boolean
  rewatch: boolean
  review: string
  spoilers: boolean
  tags: string[]
  /** "No. 0413": the running accession number shown on the stamp. */
  accession: number
  createdAt: number
  /**
   * 'letterboxd': written by a Letterboxd import, so it's already there and the export leaves it out. On the row
   * (not in this device's meta) so it syncs and survives an erase or a backup.
   */
  source?: 'letterboxd'
  /** ms: when it last went out in a Letterboxd CSV (synced, so "new since last time" holds on every device). */
  exportedAt?: number
}

export interface WatchlistItem extends Synced {
  mediaKey: string
  addedAt: number
  note?: string
}

export type SyncedTable = 'entries' | 'watchlist'

/** A change waiting to be pushed to the server. rowKey = entry id or watchlist mediaKey. */
export interface OutboxOp {
  id?: number
  table: SyncedTable
  rowKey: string
  at: number
}

/** Key-value store for small app state: sync cursors, flags, recent searches. */
export interface Meta {
  key: string
  value: unknown
}

export class IntertitleDB extends Dexie {
  media!: EntityTable<Media, 'key'>
  entries!: EntityTable<Entry, 'id'>
  watchlist!: EntityTable<WatchlistItem, 'mediaKey'>
  outbox!: EntityTable<OutboxOp, 'id'>
  meta!: EntityTable<Meta, 'key'>

  constructor(name = 'intertitle') {
    super(name)
    // Only indexed fields are listed here; everything else is stored anyway.
    // `*tags` = multi-entry index, so we can query "all entries tagged cinema".
    this.version(1).stores({
      media: 'key, type, tmdbId, title',
      entries: 'id, mediaKey, watchedOn, accession, updatedAt, *tags, [mediaKey+watchedOn]',
      watchlist: 'mediaKey, addedAt, updatedAt',
      outbox: '++id, table, at',
    })
    // v2 adds the meta table. New Media / WatchlistItem fields need no index.
    this.version(2).stores({
      media: 'key, type, tmdbId, title',
      entries: 'id, mediaKey, watchedOn, accession, updatedAt, *tags, [mediaKey+watchedOn]',
      watchlist: 'mediaKey, addedAt, updatedAt',
      outbox: '++id, table, at',
      meta: 'key',
    })
  }
}

export const db = new IntertitleDB()

/** Live-query helper filter: hide soft-deleted rows. */
export const alive = <T extends { deletedAt: number | null }>(r: T) => !r.deletedAt
