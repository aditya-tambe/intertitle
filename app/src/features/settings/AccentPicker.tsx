/**
 * Accent: the edition's four curated swatches plus Custom (spec §3.7).
 * Custom runs the fitAccent guardrail live; the plain-language note under the
 * picker says what was changed and why. The accent never feeds the marker,
 * the stars, the plates or the seal.
 */
import { useMemo } from 'react'
import { fitAccent, isHex } from '../../lib/color'
import { EDITIONS } from '../../lib/editions'
import { setSettings, useResolvedMode, useSettings, type Settings } from '../../settings/settings'
import { Icon } from '../../ui/Icon'

const DEFAULT_NOTE = 'The accent appears at most once per screen. It never touches the marker, the stars or the plates.'

export function AccentPicker({ labelId }: { labelId: string }) {
  const [s] = useSettings()
  const mode = useResolvedMode()
  const E = EDITIONS[s.theme]
  const fit = useMemo(() => (s.accent === 'custom' && s.customAccent ? fitAccent(s.customAccent, s.theme, mode) : null), [s.accent, s.customAccent, s.theme, mode])

  // The picker opens on the custom pick, else on the accent in use.
  const cur = s.accent === 'custom' ? E.accents[0] : E.accents[Number(s.accent) - 1]
  const startHex = mode === 'light' ? cur.light : cur.dark

  // Applied on every input step so the whole app re-themes as you drag.
  const pick = (hex: string) => {
    if (isHex(hex)) setSettings({ accent: 'custom', customAccent: hex.toUpperCase() })
  }

  return (
    <>
      <div className="swatches" role="group" aria-labelledby={labelId}>
        {E.accents.map((a, i) => {
          const v = String(i + 1) as Settings['accent']
          return (
            <button
              key={a.name}
              type="button"
              className="swatch"
              aria-pressed={s.accent === v}
              aria-label={`${a.name}${i === 0 ? ' (edition default)' : ''}`}
              title={a.name}
              onClick={() => setSettings({ accent: v })}
            >
              <i style={{ ['--c' as string]: mode === 'light' ? a.light : a.dark }} />
            </button>
          )
        })}
        <label
          className={`swatch is-custom${fit ? ' has-colour is-on' : ''}`}
          title="Custom colour"
          style={fit ? { ['--c' as string]: fit.fill } : undefined}
        >
          <i aria-hidden="true">
            <Icon name="plus" size={16} />
          </i>
          <input
            type="color"
            value={(s.customAccent ?? startHex).toLowerCase()}
            aria-label={fit ? `Custom accent colour, ${fit.fill}` : 'Custom accent colour'}
            onChange={(e) => pick(e.target.value)}
            onClick={() => {
              // Re-choosing the same colour still switches to Custom.
              if (s.customAccent && s.accent !== 'custom') setSettings({ accent: 'custom' })
            }}
          />
        </label>
      </div>
      <p className="accent-note type-caption" aria-live="polite">
        {fit ? (
          <>
            {fit.note} <span className="tnum">({fit.fill})</span>
          </>
        ) : (
          DEFAULT_NOTE
        )}
      </p>
    </>
  )
}
