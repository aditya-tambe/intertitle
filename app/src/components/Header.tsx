/**
 * 52px header (spec §12.9): label left (`SHELF / 312`), wordmark centre (Today
 * only), and on tab screens: your `actions`, then search + settings icon
 * buttons and the sync dot. Pushed screens pass `back`: a reversed line-arrow
 * back button before the label, and only `actions` on the right.
 */
import type { ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useSyncAnnouncement, useSyncStatus } from '../lib/syncStatus'
import { useIsDesktop } from '../lib/useMedia'
import { paths } from '../lib/routes'
import { IconButton } from '../ui/IconButton'
import { LineArrow } from '../ui/LineArrow'
import { SyncDot } from '../ui/bits'

export interface HeaderProps {
  label: ReactNode
  /** true = navigate back (falls back to Today), or a path to go to. */
  back?: boolean | string
  /** Extra right-hand actions (icon buttons). */
  actions?: ReactNode
  /** Show the INTERTITLE wordmark in the centre. */
  wordmark?: boolean
  /** The label is the page's h1 (default true). */
  asHeading?: boolean
  /**
   * The sync dot's hidden status is the screen's one live sync region (default
   * true). Off where a SyncStatusLine under the header already announces it
   * (Today, Settings); on desktop the rail's line announces instead.
   */
  liveStatus?: boolean
}

export function Header({ label, back, actions, wordmark = false, asHeading = true, liveStatus = true }: HeaderProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const status = useSyncStatus()
  const said = useSyncAnnouncement(status)
  const desktop = useIsDesktop()
  const live = liveStatus && !desktop
  const goBack = () => {
    if (typeof back === 'string') navigate(back)
    else if (location.key !== 'default') navigate(-1)
    else navigate(paths.today)
  }
  const L = asHeading ? 'h1' : 'p'
  return (
    // Three columns only when the wordmark is centred; otherwise the label takes all the room the
    // actions leave (an "ENTRY / NO. 0001" label is never cut to make space for an empty centre).
    <header
      className={`sticky top-0 z-10 grid min-h-header ${wordmark ? 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)_auto]'} items-center gap-x-2 bg-page pt-[var(--safe-top)] pr-2 pl-gutter lg:pl-8`}
    >
      <div className="flex min-w-0 items-center">
        {back && (
          <button type="button" onClick={goBack} aria-label="Back" className="icon-btn -ml-3 mr-1 text-ink">
            <LineArrow length={28} back />
          </button>
        )}
        <L className="type-label truncate text-ink">{label}</L>
      </div>
      {wordmark && <span className="type-wordmark text-ink">Intertitle</span>}
      <div className="flex items-center justify-end">
        {actions}
        {!back && (
          <>
            <IconButton to={paths.search} label="Search" icon="search" size={20} />
            <IconButton to={paths.settings} label="Settings" icon="settings" size={20} />
            <span role={live ? 'status' : undefined} className="mr-2.5 ml-1 flex items-center">
              <SyncDot status={status} />
              <span className="vh">{said}</span>
            </span>
          </>
        )}
      </div>
    </header>
  )
}
