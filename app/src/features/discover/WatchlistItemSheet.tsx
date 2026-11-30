/**
 * The watchlist item sheet: a note to yourself (saved as you type), Log it,
 * Open details, and Remove (with Undo in a toast). Opened from the "more"
 * button on a watchlist card or row.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { setWatchlistNote } from '../../db/watchlist'
import { useLogSheet } from '../../components/logSheet'
import { formatFullDate, toLocalDate } from '../../lib/dates'
import { detailPathForKey } from '../../lib/routes'
import { Button, LinkButton } from '../../ui/Button'
import { Cover } from '../../ui/Cover'
import { OriginalTitle } from '../../ui/OriginalTitle'
import { Sheet } from '../../ui/Sheet'
import { TextField } from '../../ui/TextField'
import type { WatchlistEntry } from './hooks'
import { metaLine } from './format'
import { macronSafe } from '../../ui/Names'

const NOTE_MAX = 280

function NoteField({ entry }: { entry: WatchlistEntry }) {
  const [value, setValue] = useState(entry.item.note ?? '')
  const [saved, setSaved] = useState(false)
  const pending = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const key = entry.key

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (pending.current == null) return
    const note = pending.current.trim()
    pending.current = null
    setWatchlistNote(key, note).then(
      () => setSaved(true),
      () => undefined,
    )
  }, [key])
  useEffect(() => () => flush(), [flush])

  return (
    <TextField
      label="Note"
      value={value}
      maxLength={NOTE_MAX}
      placeholder="Who recommended it, where it’s streaming…"
      hint={saved ? 'Saved' : 'A few words to yourself. Saved as you type.'}
      onBlur={() => flush()}
      onChange={(v) => {
        setValue(v)
        setSaved(false)
        pending.current = v
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => flush(), 600)
      }}
    />
  )
}

export interface WatchlistItemSheetProps {
  /** The item shown (kept while the sheet animates out). */
  entry: WatchlistEntry | null
  open: boolean
  onClose: () => void
  onRemove: (entry: WatchlistEntry) => void
  onExited?: () => void
}

export function WatchlistItemSheet({ entry, open, onClose, onRemove, onExited }: WatchlistItemSheetProps) {
  const log = useLogSheet()
  const m = entry?.media
  const title = m?.title ?? 'Watchlist item'
  return (
    <Sheet open={open && !!entry} onClose={onClose} title="On your watchlist" onExited={onExited}>
      {entry && (
        <>
          <div className="wl-sheet-head">
            {m ? <Cover media={m} width={64} label={false} /> : <div aria-hidden="true" className="skeleton-cover" />}
            <div className="grid min-w-0 gap-1">
              <p className="type-sheet-head clamp-2 text-ink">{title}</p>
              {m && <OriginalTitle media={m} />}
              {m && <p className="type-caption text-muted">{macronSafe(metaLine(m))}</p>}
              <p className="type-caption text-muted">Added {formatFullDate(toLocalDate(new Date(entry.item.addedAt)))}</p>
            </div>
          </div>
          <div className="wl-sheet-body">
            <NoteField key={entry.key} entry={entry} />
            <div className="wl-sheet-actions">
              <Button
                variant="primary"
                block
                onClick={() => {
                  onClose()
                  requestAnimationFrame(() => log.open({ mediaKey: entry.key }))
                }}
              >
                Log it
              </Button>
              <LinkButton variant="secondary" block to={detailPathForKey(entry.key)}>
                Open details
              </LinkButton>
              <Button
                variant="danger"
                block
                onClick={() => {
                  onClose()
                  onRemove(entry)
                }}
              >
                Remove from watchlist
              </Button>
            </div>
          </div>
        </>
      )}
    </Sheet>
  )
}
