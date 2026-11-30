/**
 * The live inputs for Stats and the Year card: every entry plus every cached
 * media. Titles cached only as search stubs (no runtime / directors) get their
 * details fetched in the background, once per session, so hours and credits
 * fill in; offline it simply uses what is cached.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Entry, type Media } from '../../db/db'
import { alive } from '../../db/entries'
import { ensureMedia, useAllMedia } from '../../db/media'
import { getMeta, setMeta } from '../../db/meta'
import { useOnline } from '../../lib/useOnline'

const asked = new Set<string>()

export interface StatsData {
  entries: Entry[]
  media: Map<string, Media>
}

/**
 * The latest value, but at most once every `ms` while it keeps changing (the
 * first value passes straight through). Background detail fetches after a big
 * import change the media table for minutes; Stats recomputes a few times
 * instead of on every write.
 */
function useThrottled<T>(value: T, ms: number): T {
  const [shown, setShown] = useState(value)
  const last = useRef(0)
  useEffect(() => {
    if (Object.is(value, shown)) return
    const wait = shown === undefined ? 0 : Math.max(0, last.current + ms - Date.now())
    const t = setTimeout(() => {
      last.current = Date.now()
      setShown(value)
    }, wait)
    return () => clearTimeout(t)
  }, [value, shown, ms])
  return shown
}

/** undefined while loading. */
export function useStatsData(): StatsData | undefined {
  const entries = useLiveQuery(() => db.entries.filter(alive).toArray(), [])
  const media = useThrottled(useAllMedia(), 2000)
  const online = useOnline()

  const missing = useMemo(() => {
    if (!entries || !media) return ''
    const keys = new Set<string>()
    for (const e of entries) {
      const m = media.get(e.mediaKey)
      if ((!m || !m.detailed) && !asked.has(e.mediaKey)) keys.add(e.mediaKey)
    }
    return [...keys].sort().join('|')
  }, [entries, media])

  useEffect(() => {
    if (!missing || !online) return
    const keys = missing.split('|')
    for (const k of keys) asked.add(k)
    void ensureMedia(keys)
  }, [missing, online])

  const data = useMemo(() => (entries && media ? { entries, media } : undefined), [entries, media])
  // computeStats runs at low priority, so a refill never blocks input.
  return useDeferredValue(data)
}

/* ---------- Yearly goal (meta `stats.goal.<year>`) ---------------------- */

export const goalKey = (year: number) => `stats.goal.${year}`

export function useGoal(year: number | null): number | null | undefined {
  return useLiveQuery(async () => (year == null ? null : ((await getMeta<number>(goalKey(year))) ?? null)), [year])
}

export async function saveGoal(year: number, goal: number | null): Promise<void> {
  await setMeta(goalKey(year), goal && goal > 0 ? Math.round(goal) : null)
}

/**
 * While mounted (and `active`), the tab underline drops to ink, because the
 * screen spends its one marker elsewhere (spec §3.8, §12.8).
 */
export function useInkTabMarker(active: boolean) {
  useEffect(() => {
    if (!active) return
    const root = document.documentElement
    root.style.setProperty('--marker-tab', 'var(--color-ink)')
    return () => {
      root.style.removeProperty('--marker-tab')
    }
  }, [active])
}
