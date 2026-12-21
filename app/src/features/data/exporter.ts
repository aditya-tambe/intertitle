/**
 * Exports: the Letterboxd CSV (films only) and the full JSON backup.
 * The pure CSV formatting lives in letterboxd.ts; this file reads Dexie and saves files.
 */
import { db } from '../../db/db'
import { exportBackup } from '../../db/backup'
import { getMeta, MetaKeys, setMeta } from '../../db/meta'
import { fileStamp, saveText } from '../../lib/files'
import { IMPORTED_IDS_KEY } from './importer'
import { exportableEntries, toLetterboxdCsv, type ExportOptions } from './letterboxd'

export interface LetterboxdExportChoice {
  /** 'new' = only entries created since the last export (the default). */
  scope: 'new' | 'all'
  /** Leave out entries that came from a Letterboxd import (they're already there). */
  skipImported: boolean
}

async function optionsFor(choice: LetterboxdExportChoice): Promise<ExportOptions> {
  const [last, imported] = await Promise.all([getMeta<number>(MetaKeys.exportLastAt), getMeta<string[]>(IMPORTED_IDS_KEY)])
  return {
    since: choice.scope === 'new' && last ? last : undefined,
    exclude: choice.skipImported && imported?.length ? new Set(imported) : undefined,
  }
}

/** How many rows an export would write right now (for the button caption). */
export async function previewLetterboxdExport(choice: LetterboxdExportChoice): Promise<{ count: number; skippedTv: number; fromLetterboxd: number }> {
  const entries = await db.entries.toArray()
  const opts = await optionsFor(choice)
  const { films, skippedTv } = exportableEntries(entries, opts)
  const fromLetterboxd = opts.exclude ? exportableEntries(entries, { ...opts, exclude: undefined }).films.length - films.length : 0
  return { count: films.length, skippedTv, fromLetterboxd }
}

/** Build and save the CSV; records export.lastAt. Returns the row count (0 = nothing to save), or null when the share sheet was closed. */
export async function downloadLetterboxdCsv(choice: LetterboxdExportChoice): Promise<{ count: number; skippedTv: number } | null> {
  const opts = await optionsFor(choice)
  const entries = await db.entries.toArray()
  const keys = [...new Set(entries.map((e) => e.mediaKey))]
  const media = new Map((await db.media.bulkGet(keys)).filter((m) => !!m).map((m) => [m!.key, m!]))
  const res = toLetterboxdCsv(entries, media, opts)
  if (!res.count) return { count: 0, skippedTv: res.skippedTv }
  if ((await saveText(res.csv, `intertitle-letterboxd-${fileStamp()}.csv`, 'text/csv;charset=utf-8')) === 'cancelled') return null
  await setMeta(MetaKeys.exportLastAt, Date.now())
  return { count: res.count, skippedTv: res.skippedTv }
}

/** Save every table as JSON. null when the share sheet was closed without saving. */
export async function downloadBackup(): Promise<{ entries: number; watchlist: number } | null> {
  const b = await exportBackup()
  if ((await saveText(JSON.stringify(b), `intertitle-backup-${fileStamp()}.json`, 'application/json')) === 'cancelled') return null
  return { entries: b.entries.filter((e) => !e.deletedAt).length, watchlist: b.watchlist.filter((w) => !w.deletedAt).length }
}
