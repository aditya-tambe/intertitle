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

/**
 * The import's headline once it's done: "1,284 entries, 212 reviews and 96 maybes. all moved in." Films that
 * weren't matched (and haven't been picked or skipped by hand since) are owned up to: "… 3 films still need a hand."
 */
export function doneLine(st: Pick<Extract<ImportState, { s: 'done' }>, 'summary' | 'resolved'>): string {
  const { summary } = st
  const n = (v: number, one: string, many = `${one}s`) => `${v.toLocaleString('en-GB')} ${v === 1 ? one : many}`
  const left = summary.unmatched.filter((f) => !st.resolved[f.key]).length
  const skipped = summary.unmatched.some((f) => st.resolved[f.key] === 'skipped')
  const tail = left ? `${n(left, 'film')} still need${left === 1 ? 's' : ''} a hand.` : skipped ? 'everything else moved in.' : 'all moved in.'
  if (!summary.created && !summary.watchlistAdded) return left ? `nothing new moved in. ${tail}` : 'nothing new: it was all here already.'
  const parts: string[] = []
  if (summary.created) parts.push(n(summary.created, 'entry', 'entries'))
  if (summary.reviewsAttached) parts.push(n(summary.reviewsAttached, 'review'))
  if (summary.watchlistAdded) parts.push(n(summary.watchlistAdded, 'maybe'))
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]
  return `${list}. ${tail}`
}
