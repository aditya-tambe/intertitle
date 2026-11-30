/**
 * Today (spec §12.9): the header date, the sync status line, then the arch
 * masthead with the archive count and the tight zone (features/discover).
 * The wordmark lives inside the arch on Today, not in the header.
 * The header right side is only search, settings and the sync dot (§12.9, Plate VI): the
 * watchlist is reached from Tonight's "Watchlist" link (and the desktop rail).
 */
import { Header } from '../components/Header'
import { SyncStatusLine } from '../components/SyncStatusLine'
import { TodayView } from '../features/discover/TodayView'
import { formatShortDate, today } from '../lib/dates'

export function Today() {
  return (
    <>
      <Header label={formatShortDate(today())} liveStatus={false} />
      {/* Desktop shows the line once, at the foot of the rail. */}
      <SyncStatusLine className="dc-status lg:hidden" />
      <TodayView />
    </>
  )
}
