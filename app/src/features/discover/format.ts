/** Small caption formatters for discovery rows (F6). */
import type { Media } from '../../db/db'
import { plural, surname } from '../../lib/text'

/** "1953 · 97 min · Dir. Mizoguchi" (films) / "2022 · 2 seasons · Erickson" (shows). */
export function metaLine(m: Pick<Media, 'type' | 'year' | 'runtime' | 'directors' | 'numberOfSeasons'>): string {
  const parts: string[] = []
  if (m.year) parts.push(String(m.year))
  if (m.type === 'tv') {
    if (m.numberOfSeasons) parts.push(plural(m.numberOfSeasons, 'season'))
    if (m.directors?.[0]) parts.push(surname(m.directors[0]))
  } else {
    if (m.runtime) parts.push(`${m.runtime} min`)
    if (m.directors?.[0]) parts.push(`Dir. ${surname(m.directors[0])}`)
  }
  return parts.join(' · ')
}

/** Shorten a title for a toast line. */
export const shortTitle = (t: string, max = 28) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t)
