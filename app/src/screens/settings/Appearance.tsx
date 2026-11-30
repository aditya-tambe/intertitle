/**
 * "Make it yours" (PLAN F8, spec §11, §12.9 Settings, docs drawer §15):
 * edition cards first (live mini previews, 2-up), then the refinements as
 * ledger rows, then Reset to edition. Every change applies instantly.
 * Desktop: editions in a sticky left column, refinements on the right.
 */
import { Header } from '../../components/Header'
import { paths } from '../../lib/routes'
import { paperName } from '../../lib/editions'
import { useResolvedMode, useSettings } from '../../settings/settings'
import { SectionHeader } from '../../ui/bits'
import { EditionCards } from '../../features/settings/EditionCards'
import { Refinements } from '../../features/settings/Refinements'
import '../../features/settings/settings.css'

export function Appearance() {
  const [s] = useSettings()
  const mode = useResolvedMode()
  return (
    <>
      <Header label="Settings" back={paths.settings} />
      <div className="set-page screen-in">
        <div className="set-intro">
          <h2 className="type-headline text-ink">Make it yours</h2>
          <p className="type-body-serif mt-3 text-ink-2">Pick an edition, then refine it. Every choice is pre-tuned to its paper, so nothing can look broken.</p>
        </div>
        <div className="set-split">
          <section className="set-section set-sticky" aria-labelledby="set-edition">
            <SectionHeader id="set-edition" label="Edition" aside={paperName(s.theme, mode)} />
            <EditionCards />
          </section>
          <div>
            <Refinements />
          </div>
        </div>
      </div>
    </>
  )
}
