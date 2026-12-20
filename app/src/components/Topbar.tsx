/**
 * The page-head top bar (mockup `<header class="topbar">`): the wordmark (or a back button) on the left; search and
 * "you" buttons on the right: your initial in a circle opens account and settings, as in most apps (AUDIT-PLAN D6;
 * it was a half-moon that read as a dark-mode switch). Put it first inside a page's head `.blk`.
 *   <Topbar />                       wordmark · search · you
 *   <Topbar back palette={false} />  ← back · search      (film / show pages)
 */
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useLocalAccount, useSyncRuntime } from '../features/sync'
import { Icon } from '../look/Icon'
import { initialOf } from '../lib/text'

function YouButton() {
  const local = useLocalAccount()
  const { user } = useSyncRuntime()
  const name = user?.username ?? user?.email ?? local?.name ?? null
  const initial = initialOf(name)
  return (
    <Link className="ibtn me" to="/settings" aria-label={name ? `You (${name}): account and settings` : 'Account and settings'}>
      {initial ? <span aria-hidden="true">{initial}</span> : <Icon name="palette" />}
    </Link>
  )
}

export interface TopbarProps {
  /** A back button instead of the wordmark: history back, or Today when the page was opened cold. */
  back?: boolean
  /** The search button (opens the search overlay). Default true. */
  search?: boolean
  /** The "you" link to /settings (account and settings). Default true. */
  palette?: boolean
  /** Extra buttons, before search. */
  children?: ReactNode
}

export function Topbar({ back = false, search = true, palette = true, children }: TopbarProps) {
  const navigate = useNavigate()
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate('/', { replace: true })
  }
  return (
    <header className="topbar">
      {back ? (
        <button className="ibtn" type="button" data-back="" aria-label="Back" onClick={goBack}>
          <Icon name="back" />
        </button>
      ) : (
        <span className="wordmark">Love, Cinema</span>
      )}
      <span className="tb-r">
        {children}
        {search ? (
          <button className="ibtn" type="button" data-open-search="" aria-label="Search (pull down, / or ⌘K)">
            <Icon name="search" />
          </button>
        ) : null}
        {palette ? <YouButton /> : null}
      </span>
    </header>
  )
}
