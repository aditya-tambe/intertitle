/** Import helpers shared by the data page and onboarding (kept out of component files for fast refresh). */
import { useEffect, useState } from 'react'
import { isRateLimited } from '../../lib/tmdb'
import type { ImportState } from './importState'

export const IMPORT_ACCEPT = '.zip,.csv,application/zip,application/x-zip-compressed,text/csv'

/** True while the shared TMDB gate is closed (a 429 asked us to wait). Polled once a second while `on`. */
export function useRatePause(on: boolean): boolean {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => setPaused(isRateLimited()), 1000)
    return () => clearInterval(t)
  }, [on])
  return on && paused
}

/** The import's headline once it's done: "1,284 films, 212 reviews and 96 maybes. all moved in." */
export function doneLine(st: Extract<ImportState, { s: 'done' }>): string {
  const { summary } = st
  if (!summary.created && !summary.watchlistAdded) return 'nothing new: it was all here already.'
  const n = (v: number, one: string, many = `${one}s`) => `${v.toLocaleString('en-GB')} ${v === 1 ? one : many}`
  const parts: string[] = []
  if (summary.created) parts.push(n(summary.created, 'entry', 'entries'))
  if (summary.reviewsAttached) parts.push(n(summary.reviewsAttached, 'review'))
  if (summary.watchlistAdded) parts.push(n(summary.watchlistAdded, 'maybe'))
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]
  return `${list}. all moved in.`
}
