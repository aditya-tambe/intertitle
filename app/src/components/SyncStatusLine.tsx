/**
 * The sync status line (spec §12.9): a label under the header on Today and
 * Settings (and at the foot of the desktop rail), e.g. "ON THIS PHONE · SYNCED 14:02",
 * with a 6px dot. The dot is aria-hidden (words carry the state). Offline is
 * never an error colour.
 * Live: one polite region per screen (`live`), announcing state changes only
 * (useSyncAnnouncement: no clock, no transient "Syncing"), so the 60s cycle is
 * not read out every minute; the visible line carries the time.
 */
import { syncLine, useSyncAnnouncement, useSyncStatus } from '../lib/syncStatus'
import { SyncDot } from '../ui/bits'

export function SyncStatusLine({ className = '', live = true }: { className?: string; live?: boolean }) {
  const status = useSyncStatus()
  const said = useSyncAnnouncement(status)
  return (
    <p className={`flex min-h-5 items-center gap-2 type-label text-ink-2 ${className}`}>
      <SyncDot status={status} />
      <span>{syncLine(status)}</span>
      {live && (
        <span role="status" className="vh">
          {said}
        </span>
      )}
    </p>
  )
}
