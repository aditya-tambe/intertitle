/** Unknown routes (inside the shell) and route errors (outside it). */
import { Link, isRouteErrorResponse, useRouteError } from 'react-router'
import { Topbar } from '../components/Topbar'
import { Giant } from '../look/type'

export function NotFound() {
  return (
    <div className="page">
      <section className="blk light">
        <Topbar back />
        <Giant text="lost|reel." fit={0.96} max={260} />
        <p className="cap rise" style={{ ['--i' as string]: 1 }}>
          this page isn't in the archive. maybe it never was.
        </p>
        <div className="stub-row">
          <Link className="btn primary" to="/">
            back to today
          </Link>
        </div>
      </section>
    </div>
  )
}

/** errorElement for the router: a printed page instead of a white screen. Renders without the app shell. */
export function RouteError() {
  const err = useRouteError()
  const msg = isRouteErrorResponse(err) ? `${err.status} ${err.statusText}` : err instanceof Error ? err.message : 'something went wrong.'
  return (
    <main style={{ height: '100dvh', overflow: 'auto', display: 'grid', alignContent: 'center' }}>
      <section className="blk dark" style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
        <h1 className="disp" style={{ fontSize: 'clamp(48px, 14vw, 120px)', lineHeight: 0.9, margin: 0 }}>
          the projector jammed.
        </h1>
        <p className="cap" style={{ marginTop: 18 }}>
          {msg}
        </p>
        <div className="stub-row">
          <button className="btn popb" type="button" onClick={() => location.reload()}>
            reload
          </button>
        </div>
      </section>
    </main>
  )
}
