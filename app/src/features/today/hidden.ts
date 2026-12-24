/**
 * "Not for me" (F3): suggestions you turned down on the deck stay turned down. Kept on this device in db.meta
 * (HIDDEN_KEY, forYou.ts); useToday leaves them out of the suggestions. Each change is one transaction, so two quick
 * swipes can't drop each other's key.
 */
import { useMemo } from 'react'
import { db } from '../../db/db'
import { useMeta } from '../../db/meta'
import { HIDDEN_KEY, hiddenList, withHidden, withoutHidden } from './forYou'

async function change(fn: (list: string[]) => string[]): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const row = await db.meta.get(HIDDEN_KEY)
    await db.meta.put({ key: HIDDEN_KEY, value: fn(hiddenList(row?.value)) })
  })
}

/** Turn a suggestion down for good. Returns the undo. */
export async function hideSuggestion(key: string): Promise<() => Promise<void>> {
  await change((l) => withHidden(l, key))
  return () => unhideSuggestion(key)
}

export function unhideSuggestion(key: string): Promise<void> {
  return change((l) => withoutHidden(l, key))
}

/** Live: the turned-down keys (undefined while loading). */
export function useHidden(): string[] | undefined {
  const v = useMeta<unknown>(HIDDEN_KEY, [])
  return useMemo(() => (v === undefined ? undefined : hiddenList(v)), [v])
}
