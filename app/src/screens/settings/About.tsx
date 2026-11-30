/**
 * About (PLAN F8): version, the TMDB attribution its terms require (logo +
 * "not endorsed or certified" notice), the JustWatch credit for
 * where-to-watch data, type credits and links.
 */
import { Header } from '../../components/Header'
import { paths } from '../../lib/routes'
import { Arch, Ledger, LedgerRow, SectionHeader } from '../../ui/bits'
import { Plate } from '../../ui/Plate'
import { Icon } from '../../ui/Icon'
import '../../features/settings/settings.css'

/** TMDB's mark for the attribution, drawn in ink (the app never shows brand colour). */
function TmdbMark() {
  return (
    <svg className="tmdb-mark" viewBox="0 0 120 36" role="img" aria-label="TMDB, The Movie Database">
      <rect x="0.5" y="0.5" width="119" height="35" rx="17.5" fill="none" stroke="currentColor" />
      <text x="60" y="24" textAnchor="middle" fill="currentColor" style={{ font: '600 17px var(--font-ui)', letterSpacing: '0.18em' }}>
        TMDB
      </text>
    </svg>
  )
}

function JustWatchMark() {
  return (
    <svg className="jw-mark" viewBox="0 0 120 36" role="img" aria-label="JustWatch">
      <path d="M8 10l10 8-10 8z" fill="currentColor" />
      <text x="24" y="23" fill="currentColor" style={{ font: '500 14px var(--font-ui)', letterSpacing: '0.06em' }}>
        JustWatch
      </text>
    </svg>
  )
}

function Ext({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn-quiet">
      {children}
      <Icon name="external" size={16} />
      <span className="vh"> (opens in a new tab)</span>
    </a>
  )
}

const FONTS = ['Cormorant Garamond · Christian Thalmann', 'Jost · Owen Earl', 'Newsreader · Production Type', 'Bodoni Moda · Owen Earl', 'Shippori Mincho B1 · FONTDASU', 'Zen Kaku Gothic New · Yoshimichi Ohira']

export function About() {
  return (
    <>
      <Header label="Settings" back={paths.settings} />
      <div className="set-page screen-in max-w-[720px]">
        <section className="about-hero" aria-labelledby="about-h">
          <div className="w-full max-w-[240px]">
            <Arch className="grid justify-items-center px-4 pt-10 pb-2">
              <Plate index={0} width={160} />
            </Arch>
          </div>
          <h2 id="about-h" className="type-wordmark text-ink">
            Intertitle
          </h2>
          <p className="type-quote text-ink">
            A film journal, printed for <span className="marker">one</span>.
          </p>
          <p className="type-body max-w-[40ch] text-ink-2">Local-first: your journal lives on this device and works offline. Sync is optional, and there's no tracking and no ads.</p>
        </section>

        <section className="set-section" aria-labelledby="about-edition">
          <SectionHeader id="about-edition" label="This edition" />
          <Ledger>
            <LedgerRow label="Version">
              <span className="tnum">{__APP_VERSION__}</span>
            </LedgerRow>
            <LedgerRow label="Storage">On this device (IndexedDB)</LedgerRow>
            <LedgerRow label="Design">Intertitle Design Language 1.0</LedgerRow>
          </Ledger>
        </section>

        <section className="set-section" aria-labelledby="about-credits">
          <SectionHeader id="about-credits" label="Credits" />
          <div className="about-credit">
            <TmdbMark />
            <div className="grid gap-2">
              <p className="type-body text-ink">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
              <p className="type-caption text-ink-2">Film and show details, posters and recommendations come from The Movie Database.</p>
              <div className="about-links">
                <Ext href="https://www.themoviedb.org/">themoviedb.org</Ext>
              </div>
            </div>
          </div>
          <div className="about-credit">
            <JustWatchMark />
            <div className="grid gap-2">
              <p className="type-body text-ink">Where-to-watch data is provided by JustWatch, through TMDB.</p>
              <div className="about-links">
                <Ext href="https://www.justwatch.com/">justwatch.com</Ext>
              </div>
            </div>
          </div>
          <div className="grid gap-2 border-b border-rule py-4">
            <p className="type-label text-ink-2">Type</p>
            <p className="about-fonts type-caption">
              {FONTS.map((f) => (
                <span key={f}>{f}</span>
              ))}
            </p>
            <p className="type-caption text-muted">All typefaces SIL Open Font License, served by Google Fonts. Plates drawn in-house.</p>
          </div>
        </section>

        <section className="set-section" aria-labelledby="about-links">
          <SectionHeader id="about-links" label="Links" />
          <div className="about-links pt-2">
            <Ext href="https://letterboxd.com/about/importing-data/">Letterboxd import format</Ext>
            <Ext href="https://www.themoviedb.org/terms-of-use">TMDB terms of use</Ext>
          </div>
        </section>
      </div>
    </>
  )
}
