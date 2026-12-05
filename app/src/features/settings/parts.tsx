/**
 * Settings building blocks in the mockup's markup (e-app/js/settings.js): a switch row (`.setrow[role=switch]`),
 * a chip radiogroup row (the motion row, generalised), a link row to a sub-page, a sub-page head and a labelled
 * text field. Shared by /settings and its account / data / about pages.
 */
import { useId, useRef, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router'
import { Topbar } from '../../components/Topbar'
import { Giant } from '../../look/type'
import { Icon } from '../../look/Icon'
import { announce, haptic } from '../../look/motion'
import './settings.css'

export function Toggle({ on, label, sub, onChange }: { on: boolean; label: string; sub: string; onChange: (v: boolean) => void }) {
  return (
    <button
      className="setrow"
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => {
        onChange(!on)
        haptic(6)
      }}
    >
      <span className="sr-txt">
        <b className="disp h4">{label}</b>
        <span className="cap">{sub}</span>
      </span>
      <span className="switch" aria-hidden="true">
        <i />
      </span>
    </button>
  )
}

export interface Choice<V extends string> {
  value: V
  label: string
  aria?: string
}

/** A chip radiogroup with roving tabindex: arrows move and select, Home/End jump (settings.js motion row). */
export function RadioChips<V extends string>({ value, options, onChange, labelledBy, speak }: { value: V; options: readonly Choice<V>[]; onChange: (v: V) => void; labelledBy: string; speak?: string }) {
  const group = useRef<HTMLDivElement>(null)
  const pick = (v: V, focus: boolean) => {
    if (v === value) return
    onChange(v)
    haptic(6)
    if (speak) announce(`${speak}: ${options.find((o) => o.value === v)?.label ?? v}`)
    if (focus) requestAnimationFrame(() => group.current?.querySelector<HTMLElement>(`[data-v="${v}"]`)?.focus())
  }
  return (
    <div
      className="chips"
      role="radiogroup"
      aria-labelledby={labelledBy}
      ref={group}
      onKeyDown={(e) => {
        const i = options.findIndex((o) => o.value === value)
        let j: number | null = null
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % options.length
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + options.length) % options.length
        else if (e.key === 'Home') j = 0
        else if (e.key === 'End') j = options.length - 1
        if (j == null) return
        e.preventDefault()
        pick(options[j].value, true)
      }}
    >
      {options.map((o) => (
        <button
          type="button"
          className="chip"
          role="radio"
          key={o.value}
          data-v={o.value}
          aria-checked={o.value === value}
          aria-label={o.aria}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => pick(o.value, false)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** "label / chips / caption" row. `motion` keeps the mockup's own class for the motion row. */
export function ChoiceRow<V extends string>({ label, cap, value, options, onChange, motion = false }: { label: string; cap?: ReactNode; value: V; options: readonly Choice<V>[]; onChange: (v: V) => void; motion?: boolean }) {
  const id = useId()
  return (
    <div className={`setrow ${motion ? 'set-motion' : 'set-choice'}`}>
      <span className="sr-txt">
        <b className="disp h4" id={id}>
          {label}
        </b>
      </span>
      <RadioChips value={value} options={options} onChange={onChange} labelledBy={id} speak={label} />
      {cap ? (
        <p className="cap mo-cap" aria-live="off">
          {cap}
        </p>
      ) : null}
    </div>
  )
}

/** A row that opens a sub-page. */
export function LinkRow({ to, label, sub, id }: { to: string; label: string; sub: ReactNode; id?: string }) {
  return (
    <Link className="setrow set-link" to={to} id={id}>
      <span className="sr-txt">
        <b className="disp h4">{label}</b>
        <span className="cap">{sub}</span>
      </span>
      <span className="arr-b" aria-hidden="true">
        <Icon name="forward" />
      </span>
    </Link>
  )
}

/** The head of a settings sub-page: back · search, the giant, a caption. */
export function SubHead({ title, cap }: { title: string; cap: ReactNode }) {
  return (
    <section className="blk light set-head set-sub">
      <Topbar back palette={false} />
      <Giant text={title} fit={0.98} max={230} className="over" />
      <p className="cap rise" style={{ ['--i' as string]: 1 }}>
        {cap}
      </p>
    </section>
  )
}

/** A labelled pill text field (base.css .field) with a hint or an error under it. */
export function TextField({
  label,
  value,
  onChange,
  hint,
  error,
  inputRef,
  ...rest
}: {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: ReactNode
  error?: string | null
  inputRef?: Ref<HTMLInputElement>
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const id = useId()
  const help = `${id}-h`
  return (
    <label className="set-fl" htmlFor={id} data-bad={error ? '' : undefined}>
      <span>{label}</span>
      <span className="field">
        <input id={id} ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? help : undefined} {...rest} />
      </span>
      {error ? (
        <span className="ferr" id={help}>
          {error}
        </span>
      ) : hint ? (
        <span className="hint" id={help}>
          {hint}
        </span>
      ) : null}
    </label>
  )
}
