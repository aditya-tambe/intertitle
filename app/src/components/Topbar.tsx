/**
 * The page-head top bar (mockup `<header class="topbar">`): the wordmark (or a back button) on the left; search and
 * "make it yours" icon buttons on the right. Put it first inside a page's head `.blk`.
 *   <Topbar />                       wordmark · search · palette
 *   <Topbar back palette={false} />  ← back · search      (film / show pages)
 */
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../look/Icon'

export interface TopbarProps {
  /** A back button instead of the wordmark: history back, or Today when the page was opened cold. */
  back?: boolean
  /** The search button (opens the search overlay). Default true. */
  search?: boolean
  /** The palette link to /settings. Default true. */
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
        <span className="wordmark">Intertitle</span>
      )}
      <span className="tb-r">
        {children}
        {search ? (
          <button className="ibtn" type="button" data-open-search="" aria-label="Search (pull down, / or ⌘K)">
            <Icon name="search" />
          </button>
        ) : null}
        {palette ? (
          <Link className="ibtn" to="/settings" aria-label="Make it yours: colours and settings">
            <Icon name="palette" />
          </Link>
        ) : null}
      </span>
    </header>
  )
}
