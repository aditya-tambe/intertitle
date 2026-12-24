/**
 * Exports: the Letterboxd CSV (films only) and the full JSON backup.
 * The pure CSV formatting lives in letterboxd.ts; this file reads Dexie and saves files.
 * What's "new" and what's "letterboxd's own" is read off the entries (exportedAt, source), which sync, so a second
 * device or a fresh copy after an erase doesn't send the same films to Letterboxd twice. The device-local meta
 * (export.lastAt, import.entryIds) still counts for rows written before those fields existed.
 */
import { db } from '../../db/db'
import { exportBackup } from '../../db/backup'
import { markExported } from '../../db/entries'
import { getMeta, MetaKeys, setMeta } from '../../db/meta'
import { fileStamp, saveText } from '../../lib/files'
import { IMPORTED_IDS_KEY } from './importer'
import { exportableEntries, toLetterboxdCsv, type ExportOptions } from './letterboxd'

export interface LetterboxdExportChoice {
  /** 'new' = only entries not exported yet (the default). */
  scope: 'new' | 'all'
  /** Leave out entries that came from a Letterboxd import (they're already there). */
  skipImported: boolean
}

async function optionsFor(choice: LetterboxdExportChoice): Promise<ExportOptions> {
  const [last, imported] = await Promise.all([getMeta<number>(MetaKeys.exportLastAt), getMeta<string[]>(IMPORTED_IDS_KEY)])
  const fresh = choice.scope === 'new'
  return {
    fresh,
    since: fresh && last ? last : undefined,
    skipLetterboxd: choice.skipImported,
    exclude: choice.skipImported && imported?.length ? new Set(imported) : undefined,
  }
}

/**
 * How many rows an export would write right now (for the button caption), how many of the rest came from Letterboxd
 * (whether or not they're being left out, so the toggle shows), and when anything was last exported, on any device.
 */
export async function previewLetterboxdExport(
  choice: LetterboxdExportChoice,
): Promise<{ count: number; skippedTv: number; fromLetterboxd: number; lastAt: number | null }> {
  const entries = await db.entries.toArray()
  const [all, without] = await Promise.all([optionsFor({ ...choice, skipImported: false }), optionsFor({ ...choice, skipImported: true })])
  const withOwn = exportableEntries(entries, all)
  const withoutOwn = exportableEntries(entries, without)
  const { films, skippedTv } = choice.skipImported ? withoutOwn : withOwn
  const own = withOwn.films.length - withoutOwn.films.length
  const stamped = entries.reduce((m, e) => Math.max(m, e.exportedAt ?? 0), 0)
  const last = (await getMeta<number>(MetaKeys.exportLastAt)) ?? 0
  return { count: films.length, skippedTv, fromLetterboxd: own, lastAt: Math.max(stamped, last) || null }
}

/** Build and save the CSV; stamps the rows exported and records export.lastAt. Returns the row count (0 = nothing to save), or null when the share sheet was closed. */
export async function downloadLetterboxdCsv(choice: LetterboxdExportChoice): Promise<{ count: number; skippedTv: number } | null> {
  const opts = await optionsFor(choice)
  const entries = await db.entries.toArray()
  const keys = [...new Set(entries.map((e) => e.mediaKey))]
  const media = new Map((await db.media.bulkGet(keys)).filter((m) => !!m).map((m) => [m!.key, m!]))
  const res = toLetterboxdCsv(entries, media, opts)
  if (!res.count) return { count: 0, skippedTv: res.skippedTv }
  if ((await saveText(res.csv, `love-cinema-letterboxd-${fileStamp()}.csv`, 'text/csv;charset=utf-8')) === 'cancelled') return null
  const at = Date.now()
  await markExported(exportableEntries(entries, opts).films.map((e) => e.id), at)
  await setMeta(MetaKeys.exportLastAt, at)
  return { count: res.count, skippedTv: res.skippedTv }
}

/** Save every table as JSON, and note when (the backup nudge waits a week after). null when the share sheet was closed without saving. Restore reads the content, not the name, so older intertitle-backup files still load. */
export async function downloadBackup(): Promise<{ entries: number; watchlist: number } | null> {
  const b = await exportBackup()
  if ((await saveText(JSON.stringify(b), `love-cinema-backup-${fileStamp()}.json`, 'application/json')) === 'cancelled') return null
  await setMeta(MetaKeys.backupLastAt, Date.now())
  return { entries: b.entries.filter((e) => !e.deletedAt).length, watchlist: b.watchlist.filter((w) => !w.deletedAt).length }
}
