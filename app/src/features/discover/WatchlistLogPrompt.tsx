/**
 * "Logging an item that's on the watchlist asks to remove it" (PLAN §5 F6).
 * Mounted once by components/Layout.tsx. The default answer is yes: after any
 * logEntry() (not bulk imports) the item comes off the watchlist at once and a
 * toast offers Undo, which puts it back with its date added and note.
 * The toast is queued (`queue: true`), so it waits behind a "Logged · Undo"
 * toast from a detail page or Today instead of replacing it. The Log sheet
 * logs with `ownToast`: it folds "off the watchlist" into its own close toast,
 * shown after the sheet (and its focus trap) has gone, so Undo is reachable.
 */
import { useEffect } from 'react'
import { db } from '../../db/db'
import { subscribeEntryLogged } from '../../db/entries'
import { useToast } from '../../ui/Toast'
import { keepOnWatchlist, takeOffWatchlistAfterLog } from './actions'
import { shortTitle } from './format'

export function WatchlistLogPrompt() {
  const toast = useToast()
  useEffect(
    () =>
      subscribeEntryLogged((entry, opts) => {
        void (async () => {
          try {
            if (!(await takeOffWatchlistAfterLog(entry))) return
            // The Log sheet says it in its own close toast, whose Undo undoes both.
            if (opts.ownToast) return
            const m = await db.media.get(entry.mediaKey)
            toast.show({
              text: m ? `${shortTitle(m.title)} · off the watchlist` : 'Off the watchlist',
              duration: 6000,
              queue: true,
              action: {
                label: 'Undo',
                onClick: () => {
                  keepOnWatchlist(entry.mediaKey).catch(() => toast.show({ text: 'Couldn’t put it back.' }))
                },
              },
            })
          } catch {
            // The log itself succeeded; leaving the watchlist untouched is the safe failure.
          }
        })()
      }),
    [toast],
  )
  return null
}
