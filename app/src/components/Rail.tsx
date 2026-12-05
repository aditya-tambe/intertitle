/**
 * Desktop rail (≥1000px, mockup index.html #rail): today. diary. shelf. year. with the sliding pill, "search anything
 * ⌘K", the log button, the five palette swatches (on a loud film page they print just that film) + the rail note,
 * and "make it yours →".
 */
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { Link } from 'react-router'
import { useLogTargetValue } from '../look/logTarget'
import { PALETTES, onPalette, pickPalette, shellPalette, shownPalette, type PaletteIndex } from '../look/palette'
import { PILLS_EVENT, placePill } from '../look/pills'
import { announce } from '../look/motion'
import { isMac } from '../look/toastStore'
import { getSettings } from '../settings/settings'
import type { ScreenName } from '../look/nav'
import type { ChromeProps } from './TabBar'

export function Rail({ screen, onActiveTab }: ChromeProps) {
  const nav = useRef<HTMLUListElement>(null)
  const pill = useRef<HTMLLIElement>(null)
  const target = useLogTargetValue()
  const [shown, setShown] = useState<PaletteIndex>(() => shownPalette())
  const [shell, setShell] = useState<PaletteIndex | null>(() => shellPalette())
  const [app, setApp] = useState<PaletteIndex>(() => getSettings().palette)
  useEffect(
    () =>
      onPalette((n, info) => {
        setShown(n)
        setShell(info.shell)
        setApp(info.app)
      }),
    [],
  )

  const cur = (name: ScreenName) => (screen === name ? ('page' as const) : undefined)
  const place = () => placePill(pill.current, nav.current?.querySelector<HTMLElement>('a[aria-current="page"]') ?? null, true)
  useLayoutEffect(place, [screen])
  useEffect(() => {
    const on = () => place()
    document.addEventListener(PILLS_EVENT, on)
    return () => document.removeEventListener(PILLS_EVENT, on)
  }, [])
  const tabClick = (name: ScreenName) => (e: ReactMouseEvent) => {
    if (screen === name && !e.metaKey && !e.ctrlKey && !e.shiftKey) onActiveTab(e)
  }

  const item = (name: ScreenName, to: string, word: string, keys: string) => (
    <li>
      <Link to={to} data-tab={name} aria-label={word} aria-keyshortcuts={keys} aria-current={cur(name)} onClick={tabClick(name)}>
        <span className="rn">{word}.</span>
        <kbd aria-hidden="true">{keys}</kbd>
      </Link>
    </li>
  )

  return (
    <nav className="rail grainy" id="rail" aria-label="Main">
      <Link className="rail-mark" to="/" aria-label="Intertitle, today">
        Intertitle
      </Link>
      <ul className="rail-nav has-pill" role="list" ref={nav}>
        {item('today', '/', 'today', 'G T')}
        {item('diary', '/diary', 'diary', 'G D')}
        {item('shelf', '/shelf', 'shelf', 'G S')}
        {item('stats', '/stats', 'year', 'G Y')}
        <li className="rail-pill" aria-hidden="true" role="presentation" ref={pill} />
      </ul>
      <button className="rail-search" type="button" data-open-search="" aria-label="search" aria-keyshortcuts="Control+K Meta+K">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.2" fill="none" stroke="currentColor" strokeWidth="2.4" />
          <path d="M15.3 15.3 20 20" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
        <span className="rs-l">
          <span className="long">search anything</span>
          <span className="short">search</span>
        </span>
        <kbd className="mod-k" aria-hidden="true">
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
      <button className="btn primary wide rail-log" type="button" data-open-log={target ?? ''} aria-label={target ? 'log this' : 'log a film or show'} aria-keyshortcuts="L">
        {target ? 'log this ' : 'log it '}
        <span className="plus" aria-hidden="true">
          +
        </span>
        <kbd aria-hidden="true">L</kbd>
      </button>
      <div className="rail-foot">
        <div className="rail-pals" role="group" aria-label="Colour pairing">
          {PALETTES.map((p, n) => (
            <button
              type="button"
              key={p.name}
              style={{ ['--sp' as string]: p.paper, ['--si' as string]: p.ink }}
              aria-label={`${p.name}: ${p.blurb}`}
              aria-pressed={n === shown}
              data-pal={n}
              onClick={(e) => {
                const rc = e.currentTarget.getBoundingClientRect()
                const where = pickPalette(n, { x: rc.left + rc.width / 2, y: rc.top + rc.height / 2, dir: 'ltr' })
                if (where !== 'film') announce(`${p.name}. everything's reprinted.`)
              }}
            />
          ))}
        </div>
        <p className="rail-pals-note meta" hidden={shell === null}>
          film only · app stays {PALETTES[app].name}
        </p>
        <Link className="rail-you" to="/settings" data-tab="settings" aria-current={cur('settings')}>
          make it yours <span aria-hidden="true">→</span>
        </Link>
      </div>
    </nav>
  )
}
