/**
 * Reading what the person picked: the Letterboxd export .zip (unzipped with
 * fflate) and/or loose CSVs. Pure helpers are split out for tests.
 */
import { strFromU8, unzipSync } from 'fflate'
import { classifyCsv, csvHeader, parseLetterboxdCsv, type LbFiles, type LbKind } from './letterboxd'

export interface CsvSource {
  path: string
  text: string
}

export interface ReadResult {
  files: LbFiles
  /** What was recognised, in Letterboxd order. */
  found: { kind: LbKind; path: string; rows: number }[]
  /** CSVs we skipped (profile, comments, lists, deleted …). */
  ignored: string[]
}

/** Every CSV inside a zip, as text. */
export function csvsFromZip(bytes: Uint8Array): CsvSource[] {
  const out: CsvSource[] = []
  const entries = unzipSync(bytes, { filter: (f) => f.name.toLowerCase().endsWith('.csv') && !f.name.startsWith('__MACOSX/') })
  for (const [path, data] of Object.entries(entries)) out.push({ path, text: strFromU8(data) })
  return out
}

/** Classify and parse CSV sources. A later source of the same kind replaces an earlier one. */
export function collectCsvs(sources: CsvSource[]): ReadResult {
  const files: LbFiles = {}
  const paths: Partial<Record<LbKind, string>> = {}
  const ignored: string[] = []
  for (const s of sources) {
    const kind = classifyCsv(s.path, csvHeader(s.text))
    if (!kind) {
      ignored.push(s.path)
      continue
    }
    files[kind] = parseLetterboxdCsv(s.text)
    paths[kind] = s.path
  }
  const order: LbKind[] = ['diary', 'reviews', 'ratings', 'watched', 'watchlist', 'likes']
  const found = order.filter((k) => files[k]).map((k) => ({ kind: k, path: paths[k]!, rows: files[k]!.length }))
  return { files, found, ignored }
}

const isZip = (f: File) => /\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed'

/** Read picked files (zips and CSVs) into Letterboxd rows. Throws a friendly Error on unreadable input. */
export async function readPickedFiles(picked: File[]): Promise<ReadResult> {
  const sources: CsvSource[] = []
  for (const f of picked) {
    if (isZip(f)) {
      try {
        sources.push(...csvsFromZip(new Uint8Array(await f.arrayBuffer())))
      } catch {
        throw new Error(`${f.name} isn't a zip we can open.`)
      }
    } else if (/\.csv$/i.test(f.name) || f.type === 'text/csv') {
      sources.push({ path: f.name, text: await f.text() })
    } else {
      throw new Error(`${f.name} isn't a .zip or .csv file.`)
    }
  }
  return collectCsvs(sources)
}
