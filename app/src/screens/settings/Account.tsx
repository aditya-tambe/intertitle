/**
 * Settings → Account and sync (PLAN §5 F7). The view lives in features/sync.
 */
import { Header } from '../../components/Header'
import { paths } from '../../lib/routes'
import { AccountView } from '../../features/sync/AccountView'

export function Account() {
  return (
    <>
      <Header label="Account" back={paths.settings} />
      <AccountView />
    </>
  )
}
