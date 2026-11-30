/**
 * The refinements (spec §11.2): ledger rows of LABEL + segmented control,
 * every one pre-tuned per edition and applied the moment it's tapped.
 * Ends with "Reset to edition" behind a confirm that lists what resets.
 */
import { useId, type ReactNode } from 'react'
import { EDITIONS, TYPE_NAMES } from '../../lib/editions'
import { resetToEdition, setSettings, useSettings, type Settings } from '../../settings/settings'
import { Segmented, type SegmentedOption } from '../../ui/Segmented'
import { Toggle } from '../../ui/Toggle'
import { useConfirm } from '../../ui/Confirm'
import { useToast } from '../../ui/Toast'
import { SectionHeader } from '../../ui/bits'
import { AccentPicker } from './AccentPicker'
import { accentName } from './preview'
import { detectedRegion, regionName, regionOptions } from './regions'
import './settings.css'

type SegKey = 'mode' | 'type' | 'corners' | 'density' | 'display' | 'rating' | 'originals' | 'posters' | 'textScale' | 'weekStart'

const OPTIONS: { [K in SegKey]: SegmentedOption<Settings[K]>[] } = {
  mode: [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'system', label: 'System', ariaLabel: 'Follow system' },
  ],
  type: [
    { value: 'bookish', label: 'Bookish' },
    { value: 'arthouse', label: 'Arthouse' },
    { value: 'bauhaus', label: 'Bauhaus' },
    { value: 'mincho', label: 'Mincho' },
  ],
  corners: [
    { value: 'square', label: 'Square' },
    { value: 'ticket', label: 'Ticket' },
    { value: 'arch', label: 'Arch' },
  ],
  density: [
    { value: 'comfortable', label: 'Comfortable' },
    { value: 'compact', label: 'Compact' },
  ],
  display: [
    { value: 'grid', label: 'Grid' },
    { value: 'shelf', label: 'Shelf' },
    { value: 'list', label: 'List' },
  ],
  rating: [
    { value: 'stars', label: 'Stars', ariaLabel: 'Stars, with halves' },
    { value: 'ten', label: '10-point' },
    { value: 'like', label: 'Like' },
  ],
  originals: [
    { value: 'show', label: 'Show' },
    { value: 'hide', label: 'Hide' },
    { value: 'different', label: 'If different', ariaLabel: 'Only when different' },
  ],
  posters: [
    { value: 'show', label: 'Posters', ariaLabel: 'TMDB posters' },
    { value: 'hide', label: 'Placeholders', ariaLabel: 'Placeholder covers only' },
  ],
  textScale: [
    { value: '100', label: '100%' },
    { value: '115', label: '115%' },
    { value: '130', label: '130%' },
  ],
  weekStart: [
    { value: 'mon', label: 'Monday' },
    { value: 'sun', label: 'Sunday' },
  ],
}

const HINTS: Partial<Record<SegKey, (s: Settings) => string>> = {
  type: (s) => `${TYPE_NAMES[s.type].fonts} · ${TYPE_NAMES[s.type].mood}`,
  density: (s) => (s.density === 'compact' ? 'Tighter rows. Every target stays 44px.' : 'Room to breathe.'),
  display: () => 'How Shelf, Watchlist and Search lay out your films.',
  originals: () => 'Titles in their original script, set small under the English.',
  posters: (s) => (s.posters === 'hide' ? 'Every film wears a printed cover of its own.' : 'Real posters from TMDB, printed covers where there are none.'),
  textScale: () => 'On top of your device text size.',
}

function Row({ label, labelId, hint, children, inline }: { label: string; labelId?: string; hint?: ReactNode; children: ReactNode; inline?: boolean }) {
  return (
    <div className={`set-row${inline ? ' is-inline' : ''}`}>
      <p id={labelId} className="type-label text-ink-2">
        {label}
      </p>
      {children}
      {hint && <p className="set-hint type-caption">{hint}</p>}
    </div>
  )
}

function SegRow<K extends SegKey>({ k, label }: { k: K; label: string }) {
  const [s] = useSettings()
  const hint = HINTS[k]?.(s)
  return (
    <Row label={label} hint={hint}>
      <Segmented<Settings[K]> label={label} value={s[k]} options={OPTIONS[k]} onChange={(v) => setSettings({ [k]: v } as Partial<Settings>)} />
    </Row>
  )
}

/** Mode … texture: the edition-tuned look. */
export function LookRefinements() {
  const [s] = useSettings()
  const accentId = useId()
  return (
    <div className="set-rows">
      <SegRow k="mode" label="Mode" />
      <div className="set-row">
        <p id={accentId} className="type-label text-ink-2">
          Accent · <span className="tracking-[0.08em]">{accentName(s)}</span>
        </p>
        <AccentPicker labelId={accentId} />
      </div>
      <SegRow k="type" label="Type" />
      <SegRow k="corners" label="Corners" />
      <SegRow k="density" label="Density" />
      <SegRow k="display" label="Collections" />
      <SegRow k="rating" label="Rating" />
      <SegRow k="originals" label="Original titles" />
      <Row label="Texture · grain & light" inline>
        <Toggle label="Texture" checked={s.texture === 'on'} onChange={(on) => setSettings({ texture: on ? 'on' : 'off' })} />
      </Row>
    </div>
  )
}

/** Covers, text size, week start, region: kept by Reset (accessibility and locale). */
export function ReadingRefinements() {
  const [s] = useSettings()
  const regionId = useId()
  const auto = detectedRegion()
  return (
    <div className="set-rows">
      <SegRow k="posters" label="Covers" />
      <SegRow k="textScale" label="Text size" />
      <SegRow k="weekStart" label="Week starts" />
      <Row label="Region" labelId={`${regionId}-l`} hint="Where-to-watch listings come from this country.">
        <div className="field">
          <label htmlFor={regionId} className="vh">
            Region
          </label>
          <select id={regionId} value={s.region} onChange={(e) => setSettings({ region: e.target.value })}>
            <option value="auto">Automatic · {regionName(auto)}</option>
            {regionOptions(s.region).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </Row>
    </div>
  )
}

/** The quiet "Reset to edition" button with its confirm (lists what resets and what's kept). */
export function ResetToEdition() {
  const [s] = useSettings()
  const confirm = useConfirm()
  const toast = useToast()
  const name = EDITIONS[s.theme].name
  const onReset = async () => {
    const ok = await confirm({
      title: 'Reset every refinement?',
      body: `Mode, accent, type, corners, density, display, rating, texture and original titles go back to the ${name} defaults. Covers, text size, week start and region stay as they are.`,
      confirmLabel: 'Reset',
      cancelLabel: 'Keep',
    })
    if (!ok) return
    resetToEdition()
    toast.show({ text: `Back to ${name} defaults` })
  }
  return (
    <div className="pt-6">
      <button type="button" className="btn-quiet" onClick={onReset}>
        Reset to {name} defaults
      </button>
    </div>
  )
}

/** Everything on the Appearance screen below the edition cards. */
export function Refinements() {
  return (
    <>
      <section className="set-section" aria-labelledby="set-refine">
        <SectionHeader id="set-refine" label="Refine" aside="Applies as you tap" />
        <LookRefinements />
      </section>
      <section className="set-section" aria-labelledby="set-reading">
        <SectionHeader id="set-reading" label="Reading & region" />
        <ReadingRefinements />
      </section>
      <ResetToEdition />
    </>
  )
}
