/**
 * /settings/about → "about.": version, the TMDB attribution (logo + the notice TMDB's terms ask for), how the
 * proxy works, and the licences of what the app is built from.
 */
import { useEntryCount } from '../../db/entries'
import { SubHead } from './parts'
import { count as fmt } from './format'

const LICENCES: [string, string][] = [
  ['react, react-dom, react router', 'mit'],
  ['tanstack query', 'mit'],
  ['dexie + dexie-react-hooks', 'apache-2.0'],
  ['supabase-js', 'mit'],
  ['fflate', 'mit'],
  ['papaparse', 'mit'],
  ['vite-plugin-pwa (workbox)', 'mit'],
  ['fraunces, inter tight', 'sil ofl 1.1'],
]

export function AboutPage() {
  const count = useEntryCount()
  // a relative /api is this site's own proxy; a full URL names the host it lives on
  const apiUrl = import.meta.env.VITE_API_URL || ''
  const api = /^https?:\/\//.test(apiUrl) ? `a small proxy at ${new URL(apiUrl).host}` : 'a small proxy on this site'
  return (
    <>
      <SubHead title="about." cap="a film and tv diary, printed for one. no ads, no tracking, no followers." />
      <section className="blk dark about" aria-labelledby="ab-h">
        <h2 className="disp sec-t" id="ab-h">
          this copy.
        </h2>
        <dl className="set-dl">
          <div>
            <dt>version</dt>
            <dd>
              {__APP_VERSION__} · built {__APP_BUILT__}
            </dd>
          </div>
          <div>
            <dt>your diary</dt>
            <dd>{count == null ? '…' : `${fmt(count, 'entry', 'entries')}, on this device`}</dd>
          </div>
          <div>
            <dt>film data via</dt>
            <dd>{api}</dd>
          </div>
        </dl>
      </section>
      <section className="blk light about" aria-labelledby="tm-h">
        <h2 className="disp sec-t" id="tm-h">
          film data.
        </h2>
        <a className="tmdb-mark" href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" aria-label="The Movie Database (TMDB)">
          <b>TMDB</b>
          <i aria-hidden="true" />
        </a>
        <p className="set-p">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <p className="set-p">
          titles, posters, cast and where-to-watch come from <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">the movie database</a>. where-to-watch listings are from justwatch, via tmdb.
        </p>
        <h3 className="disp h4 set-k">how the proxy works</h3>
        <p className="set-p">your browser never talks to tmdb directly: searches and posters go through a tiny proxy this copy runs, which holds the api key and caches images, so it works on networks that block tmdb.</p>
      </section>
      <section className="blk dark about" aria-labelledby="li-h">
        <h2 className="disp sec-t" id="li-h">
          licences.
        </h2>
        <p className="set-p">built with these, under their own licences:</p>
        <ul className="lic">
          {LICENCES.map(([name, lic]) => (
            <li key={name}>
              <span>{name}</span>
              <b>{lic}</b>
            </li>
          ))}
        </ul>
        <p className="cap set-note">your diary is yours: it lives on this device, and in your own supabase project if you switch sync on.</p>
      </section>
    </>
  )
}
