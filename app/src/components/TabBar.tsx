/**
 * Phone tab bar (mockup index.html #tabbar): today / diary / [log ring] / search / shelf, with the sliding pill.
 * Hidden at ≥1000px by base.css (the rail takes over). Search and log are opened by the Layout's global
 * [data-open-search] / [data-open-log] click handling, as in the mockup.
 */
import { useEffect, useLayoutEffect, useRef, type MouseEvent as ReactMouseEvent } from 'react'
import { Link } from 'react-router'
import { useLogTargetValue } from '../look/logTarget'
import { PILLS_EVENT, placePill } from '../look/pills'
import type { ScreenName } from '../look/nav'

export interface ChromeProps {
  /** The screen showing (under any overlay). */
  screen: ScreenName
  /** Search overlay open (the search tab reads pressed). */
  searchOpen: boolean
  /** Tapping the tab you're on: back to the top, or the title rises again. */
  onActiveTab: (e: ReactMouseEvent) => void
}

export function TabBar({ screen, searchOpen, onActiveTab }: ChromeProps) {
  const ref = useRef<HTMLElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const target = useLogTargetValue()
  const cur = (name: ScreenName) => (screen === name ? ('page' as const) : undefined)
  const place = () => placePill(pill.current, ref.current?.querySelector<HTMLElement>('.tab[aria-current="page"]') ?? null)
  useLayoutEffect(place, [screen])
  useEffect(() => {
    const on = () => place()
    document.addEventListener(PILLS_EVENT, on)
    return () => document.removeEventListener(PILLS_EVENT, on)
  }, [])
  const tabClick = (name: ScreenName) => (e: ReactMouseEvent) => {
    if (screen === name && !e.metaKey && !e.ctrlKey && !e.shiftKey) onActiveTab(e)
  }
  const ring = target ? 'log this ✶ log this ✶ log this ✶ ' : 'log it ✶ log it ✶ log it ✶ log it ✶ '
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
      <button className="tab" type="button" data-open-search="" aria-expanded={searchOpen} aria-label="Search">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.4" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path d="M15.4 15.4 20.5 20.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span>search</span>
      </button>
      <Link className="tab" to="/shelf" data-tab="shelf" aria-current={cur('shelf')} onClick={tabClick('shelf')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3.5" y="4" width="4" height="15.5" rx="1" fill="none" stroke="currentColor" strokeWidth="2.1" />
          <rect x="10" y="4" width="4" height="15.5" rx="1" fill="currentColor" />
          <path d="m16.6 5.2 3.6-.9 3.2 14.4-3.6.9z" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" transform="translate(-2.4 .4)" />
        </svg>
        <span>shelf</span>
      </Link>
    </nav>
  )
}
