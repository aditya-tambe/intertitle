/**
 * Edition cards (spec §11.1, §12.9 Settings, §4.3): four live mini phones,
 * 2-up, portrait (height ≥ 1.25 × width): a status strip (swatches, the Log
 * cell in the edition's corners), the portal arch with 24px side insets and the
 * edition's plate at 55% of its width, standing on a baseline, then the
 * archive count with the marker underline (the Today echo). Each preview is its own nested theme root, so it
 * re-resolves the edition's paper, ink, marker and corners on its own.
 * One tap picks the edition with its tuned defaults (chooseEdition).
 */
import { useEntryCount } from '../../db/entries'
import { EDITIONS, editionLabel, paperName, THEMES, type Theme } from '../../lib/editions'
import { chooseEdition, useResolvedMode, useSettings } from '../../settings/settings'
import { Plate } from '../../ui/Plate'
import type { PlateIndex } from '../../ui/plates'
import { previewMode, useSystemMode } from './preview'
import './settings.css'

const SWATCH_ROLES = ['bg', 'ink', 'marker', 'engraving', 'accent'] as const

export function EditionCards({ wide = false, onPicked }: { wide?: boolean; onPicked?: (t: Theme) => void }) {
  const [s] = useSettings()
  const mode = useResolvedMode()
  const system = useSystemMode()
  const count = useEntryCount()
  return (
    <div className={`ed-cards${wide ? ' is-wide' : ''}`} role="group" aria-label="Edition">
      {THEMES.map((t) => {
        const E = EDITIONS[t]
        const m = previewMode(t, s.theme, mode, system, s.mode)
        const on = s.theme === t
        const d = E.defaults
        return (
          <button
            key={t}
            type="button"
            className="ed-card"
            aria-pressed={on}
            // The name is the edition and its words, never the mini preview's contents.
            aria-label={editionLabel(t, m, on)}
            onClick={() => {
              if (!on) chooseEdition(t)
              onPicked?.(t)
            }}
          >
            {/* The preview is a picture: aria-hidden, the button's text names it. */}
            <span
              className="ec-top"
              aria-hidden="true"
              data-theme={t}
              data-mode={m}
              data-type={on ? s.type : d.type}
              data-corners={on ? s.corners : d.corners}
              {...(on ? {} : { 'data-accent': '1' })}
            >
              <span className="ec-sw">
                {SWATCH_ROLES.map((r) => (
                  <i key={r} style={{ ['--c' as string]: `var(--color-${r})` }} />
                ))}
              </span>
              <span className="ec-log" />
              <span className="arch ec-arch">
                <Plate index={E.plate as PlateIndex} width={120} caption={false} label="" className="ec-plate" />
              </span>
              <span className="ec-count">
                <span className="ec-num">{count ?? 0}</span>
                <span className="ec-unit" />
              </span>
            </span>
            <span className="ec-b" aria-hidden="true" data-theme={t} data-mode={m} {...(on ? {} : { 'data-accent': '1' })}>
              <span className="ec-name">
                {E.name}
                {on && <span className="vh">, in use</span>}
              </span>
              <span className="ec-mood">{E.mood}</span>
              <span className="ec-paper">{paperName(t, m)}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
