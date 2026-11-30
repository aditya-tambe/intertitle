/**
 * Settings (PLAN F8, spec §12.9): the sync status line, the edition cards
 * first (the one hero), then ledger rows into Make it yours, Account and
 * sync, Your data and About.
 */
import { Link } from 'react-router'
import { Header } from '../../components/Header'
import { SyncStatusLine } from '../../components/SyncStatusLine'
import { MetaKeys, useMeta } from '../../db/meta'
import { useEntryCount } from '../../db/entries'
import { formatFullDate, toLocalDate } from '../../lib/dates'
import { EDITIONS, TYPE_NAMES } from '../../lib/editions'
import { paths } from '../../lib/routes'
import { syncLine, useSyncStatus } from '../../lib/syncStatus'
import { plural } from '../../lib/text'
import { useSettings } from '../../settings/settings'
import { LinkButton } from '../../ui/Button'
import { LineArrow } from '../../ui/LineArrow'
import { SectionHeader } from '../../ui/bits'
import { EditionCards } from '../../features/settings/EditionCards'
import '../../features/settings/settings.css'

function LinkRow({ to, title, caption }: { to: string; title: string; caption: string }) {
  return (
    <li>
      <Link to={to} className="set-link">
        <span className="grid min-w-0 gap-0.5">
          <span className="set-link-title type-title-sm text-ink">{title}</span>
          <span className="type-caption text-ink-2">{caption}</span>
        </span>
        <span className="set-link-arrow" aria-hidden="true">
          <LineArrow length={28} />
        </span>
      </Link>
    </li>
  )
}

export function SettingsIndex() {
  const [s] = useSettings()
  const status = useSyncStatus()
  const count = useEntryCount()
  const lastImport = useMeta<{ at: number; created: number }>(MetaKeys.importLastRun)
  const E = EDITIONS[s.theme]
  const dataCaption = lastImport
    ? `Last import ${formatFullDate(toLocalDate(new Date(lastImport.at)))} · ${plural(count ?? 0, 'entry', 'entries')}`
    : `Import from Letterboxd, export, backup · ${plural(count ?? 0, 'entry', 'entries')}`
  return (
    <>
      <Header label="Settings" liveStatus={false} />
      <SyncStatusLine className="px-gutter lg:hidden" />
      <div className="set-page screen-in">
        <section className="set-section" aria-labelledby="set-ed">
          <SectionHeader id="set-ed" label="Edition" aside={`${E.name} · ${TYPE_NAMES[s.type].name}`} />
          <EditionCards wide />
          <div className="mt-4">
            <LinkButton to={paths.appearance} variant="cta" arrow={56}>
              Make it yours
            </LinkButton>
          </div>
        </section>

        <nav className="set-section" aria-label="Settings sections">
          <ul className="set-links">
            <LinkRow to={paths.account} title="Account and sync" caption={syncLine(status)} />
            <LinkRow to={paths.data} title="Your data" caption={dataCaption} />
            <LinkRow to={paths.about} title="About" caption={`Version ${__APP_VERSION__} · TMDB and JustWatch credits`} />
          </ul>
        </nav>
      </div>
    </>
  )
}
