/**
 * Phone tab bar: today / diary / [log] / shelf / year, with the sliding pill (AUDIT-PLAN D6–D8). Docked to the bottom
 * edge, paper all the way into the home-indicator area. Search lives in the top bar (and pull-down), not here: it
 * used to be in both. The log button is a plain pop button in the bar; its ring of "log it" text only shows for
 * the moment after a save (.burst). Hidden at ≥1000px by base.css (the rail takes over). Log is opened by the
 * Layout's global [data-open-log] click handling.
 */
import { useEffect, useLayoutEffect, useRef, type MouseEvent as ReactMouseEvent } from 'react'
import { Link } from 'react-router'
import { useLogTargetValue } from '../look/logTarget'
import { PILLS_EVENT, placePill } from '../look/pills'
import type { ScreenName } from '../look/nav'

export interface ChromeProps {
  /** The screen showing (under any overlay). */
  screen: ScreenName
  /** Search overlay open (the rail's search reads pressed). */
  searchOpen: boolean
  /** Tapping the tab you're on: back to the top, or the title rises again. */
  onActiveTab: (e: ReactMouseEvent) => void
}

export function TabBar({ screen, onActiveTab }: ChromeProps) {
  const ref = useRef<HTMLElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const target = useLogTargetValue()
  const cur = (name: ScreenName) => (screen === name ? ('page' as const) : undefined)
  const place = () => placePill(pill.current, ref.current?.querySelector<HTMLElement>('.tab[aria-current="page"]') ?? null)
  // film pages hide the bar (E2); when it comes back, the pill and label are just there, no grow or colour fade (E18)
  const prev = useRef(screen)
  useLayoutEffect(() => {
    const bar = ref.current
    const back = prev.current === 'film' && screen !== 'film'
    prev.current = screen
    if (!back || !bar) return place()
    bar.classList.add('snap')
    place()
    void bar.offsetWidth
    const t = setTimeout(() => bar.classList.remove('snap'), 60)
    return () => clearTimeout(t)
  }, [screen]) // eslint-disable-line react-hooks/exhaustive-deps -- place reads refs
  useEffect(() => {
    const on = () => place()
    document.addEventListener(PILLS_EVENT, on)
    return () => document.removeEventListener(PILLS_EVENT, on)
  }, [])
  const tabClick = (name: ScreenName) => (e: ReactMouseEvent) => {
    if (screen === name && !e.metaKey && !e.ctrlKey && !e.shiftKey) onActiveTab(e)
  }
  const ring = 'logged ✶ logged ✶ logged ✶ '
  return (
    <nav className="tabbar grainy has-pill" id="tabbar" aria-label="Main" ref={ref}>
      <span className="tab-pill" aria-hidden="true" ref={pill} />
      <Link className="tab" to="/" data-tab="today" aria-current={cur('today')} onClick={tabClick('today')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4.6" fill="currentColor" />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span>today</span>
      </Link>
      <Link className="tab" to="/diary" data-tab="diary" aria-current={cur('diary')} onClick={tabClick('diary')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 3.5h11.5A2.5 2.5 0 0 1 19 6v14.5H7.5A2.5 2.5 0 0 1 5 18z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M5 18a2.5 2.5 0 0 1 2.5-2.5H19M9 8h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span>diary</span>
      </Link>
      <button className="logbtn grainy" type="button" data-open-log={target ?? ''} aria-label={target ? 'Log this' : 'Log a film or show'} aria-keyshortcuts="L">
        <svg className="ring" viewBox="0 0 120 120" aria-hidden="true">
          <defs>
            <path id="logring" d="M60 60 m-47 0 a47 47 0 1 1 94 0 a47 47 0 1 1 -94 0" />
          </defs>
          <text>
            <textPath href="#logring" textLength="290">
              {ring}
            </textPath>
          </text>
        </svg>
        <span className="logplus" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
          </svg>
        </span>
      </button>
      <Link className="tab" to="/shelf" data-tab="shelf" aria-current={cur('shelf')} onClick={tabClick('shelf')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="4" width="4" height="15.5" rx="1" fill="none" stroke="currentColor" strokeWidth="2.1" />
          <rect x="10" y="4" width="4" height="15.5" rx="1" fill="currentColor" />
          <path d="m16.6 5.2 3.6-.9 3.2 14.4-3.6.9z" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" transform="translate(-2.4 .4)" />
        </svg>
        <span>shelf</span>
      </Link>
      <Link className="tab" to="/stats" data-tab="stats" aria-current={cur('stats')} onClick={tabClick('stats')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="15" r="2" fill="currentColor" />
        </svg>
        <span>year</span>
      </Link>
    </nav>
  )
}
