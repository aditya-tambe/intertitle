/** Unknown routes and route errors (Foundation). */
import { isRouteErrorResponse, useRouteError } from 'react-router'
import { Header } from '../components/Header'
import { EmptyState } from '../ui/EmptyState'
import { paths } from '../lib/routes'

export function NotFound() {
  return (
    <>
      <Header label="Lost" back />
      <div className="px-gutter pt-12">
        <EmptyState plate={3} title="Not in the archive." marker="archive" body="This page doesn't exist." action={{ label: 'Back to Today', to: paths.today }} />
      </div>
    </>
  )
}

/** errorElement for the router: a calm page instead of a white screen. */
export function RouteError() {
  const err = useRouteError()
  const msg = isRouteErrorResponse(err) ? `${err.status} ${err.statusText}` : err instanceof Error ? err.message : 'Something went wrong.'
  return (
    <main className="mx-auto grid min-h-dvh max-w-[560px] content-center px-gutter">
      <EmptyState plate={6} title="The projector jammed." marker="jammed" body={msg} action={{ label: 'Reload', onClick: () => location.reload() }} />
    </main>
  )
}
