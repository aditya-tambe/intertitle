/**
 * Your data (PLAN F8): Letterboxd import, Letterboxd export, the JSON
 * backup and the danger zone. Desktop: import on the left, the rest on the right.
 * `/settings/data#import` (or ?import=1) scrolls to the import.
 */
import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { Header } from '../../components/Header'
import { paths } from '../../lib/routes'
import { DangerZone } from '../../features/data/DangerZone'
import { BackupPanel, ExportPanel } from '../../features/data/ExportPanel'
import { ImportPanel } from '../../features/data/ImportPanel'
import '../../features/data/data.css'

export function DataSettings() {
  const location = useLocation()
  useEffect(() => {
    if (location.hash === '#import' || new URLSearchParams(location.search).has('import')) {
      document.getElementById('import')?.scrollIntoView({ block: 'start' })
    }
  }, [location.hash, location.search])
  return (
    <>
      <Header label="Settings" back={paths.settings} />
      <div className="data-page screen-in">
        <div className="data-intro">
          <h2 className="type-headline text-ink">Your data</h2>
          <p className="type-body-serif mt-3 text-ink-2">It lives on this device first. Bring your history in, take it out, keep a copy.</p>
        </div>
        <div className="data-grid">
          <ImportPanel />
          <div>
            <ExportPanel />
            <BackupPanel />
            <DangerZone />
          </div>
        </div>
      </div>
    </>
  )
}
