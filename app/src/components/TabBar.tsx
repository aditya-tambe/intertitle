/**
 * TODAY · SHELF · LOG · DIARY · STATS (spec §12.9).
 * Phone: fixed bar at the bottom (hidden on pushed screens).
 * Desktop (lg): a 224px left rail — wordmark, Log button, nav items (plus
 * Watchlist, Search, Settings) and the sync line at the bottom.
 * The LOG cell is ink in every edition; its shape follows the corner setting.
 */
import { NavLink, useLocation } from 'react-router'
import { paths } from '../lib/routes'
import { Icon, type IconName } from '../ui/Icon'
import { useLogSheet } from './logSheet'
import { SyncStatusLine } from './SyncStatusLine'

const main: { to: string; label: string; icon: IconName }[] = [
  { to: paths.today, label: 'Today', icon: 'today' },
  { to: paths.shelf, label: 'Shelf', icon: 'shelf' },
  { to: paths.diary, label: 'Diary', icon: 'diary' },
  { to: paths.stats, label: 'Stats', icon: 'stats' },
]
const extra: { to: string; label: string; icon: IconName }[] = [
  { to: paths.watchlist, label: 'Watchlist', icon: 'watchlist' },
  { to: paths.search, label: 'Search', icon: 'search' },
  { to: paths.settings, label: 'Settings', icon: 'settings' },
]

function Tab({ to, label, icon, railOnly }: { to: string; label: string; icon: IconName; railOnly?: boolean }) {
  return (
    <NavLink
      to={to}
      end={to === paths.today}
      className={({ isActive }) =>
        `tab ${railOnly ? 'hidden lg:flex' : 'flex'} min-h-hit flex-1 flex-col items-center justify-end gap-1 pb-3 type-label no-underline lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:py-3 ${
          isActive ? 'is-active font-semibold text-ink' : 'text-ink-2'
        }`
      }
    >
      <Icon name={icon} size={20} className="tab-icon" />
      <span className="tab-label">{label}</span>
    </NavLink>
  )
}

export function TabBar({ hiddenOnPhone = false }: { hiddenOnPhone?: boolean }) {
  const log = useLogSheet()
  // On Today the wordmark lives inside the arch only (spec §12.9); the rail keeps its space.
  const onToday = useLocation().pathname === paths.today
  return (
    <nav
      aria-label="Main"
      data-tabbar={hiddenOnPhone ? 'off' : 'on'}
      className={`fixed inset-x-0 bottom-0 z-20 h-tabbar items-stretch border-t border-rule bg-bg pb-[var(--safe-bottom)] ${hiddenOnPhone ? 'hidden' : 'flex'}
                 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-56 lg:shrink-0 lg:flex-col lg:gap-1 lg:border-t-0 lg:border-r lg:px-6 lg:pt-8 lg:pb-6`}
    >
      <p className={`type-wordmark mb-8 hidden text-ink lg:order-[-2] lg:block${onToday ? ' lg:invisible' : ''}`} aria-hidden="true">
        Intertitle
      </p>
      <Tab {...main[0]} />
      <Tab {...main[1]} />
      <button
        type="button"
        onClick={() => log.open()}
        aria-label="Log a film"
        className="flex flex-1 flex-col items-center justify-end gap-1 pb-3 type-label text-ink
                   lg:order-[-1] lg:mb-6 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:pb-0"
      >
        <span className="log-cell grid shrink-0 place-items-center">
          <Icon name="plus" size={20} />
        </span>
        <span aria-hidden="true">Log</span>
      </button>
      <Tab {...main[2]} />
      <Tab {...main[3]} />
      <div className="hidden lg:mt-6 lg:block lg:border-t lg:border-rule lg:pt-4" />
      {extra.map((t) => (
        <Tab key={t.to} {...t} railOnly />
      ))}
      {/* The desktop's one live sync region (the header dot is quiet there). */}
      <SyncStatusLine className="mt-auto hidden lg:flex" />
    </nav>
  )
}
