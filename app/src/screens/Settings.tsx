/**
 * /settings ("make it yours.") and its pages /settings/account | data | about. `/settings?import` (and the v1
 * `/settings/appearance`) are deep links: the first goes to the importer, the second back to the look.
 */
import { Navigate, useLocation, useParams } from 'react-router'
import { AboutPage } from '../features/settings/AboutPage'
import { MakeItYours } from '../features/settings/MakeItYours'
import { DataPage } from '../features/data/DataPage'
import { AccountPage } from '../features/sync/AccountPage'
import { paths } from '../lib/routes'

export function Settings() {
  const { section } = useParams()
  const { search } = useLocation()
  if (!section) {
    if (new URLSearchParams(search).has('import')) return <Navigate to={`${paths.data}#import`} replace />
    return (
      <div className="page">
        <MakeItYours />
      </div>
    )
  }
  const body = section === 'account' ? <AccountPage /> : section === 'data' ? <DataPage /> : section === 'about' ? <AboutPage /> : null
  if (!body) return <Navigate to={paths.settings} replace />
  return <div className="page">{body}</div>
}
