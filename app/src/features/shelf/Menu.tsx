/**
 * A small popover menu (sort / arrange in the header, "More" on list rows).
 * Portalled with fixed positioning, so it is never clipped by a scroller or by
 * content-visibility. Boxed hairline on `surface` with --lift-1, 44px items.
 * Keyboard: the trigger opens it with focus on the checked (or first) item;
 * ↑ ↓ Home End move, Enter/Space choose, Esc and Tab close; focus returns to
 * the trigger. Checked state is a check glyph plus aria-checked, never colour.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from '../../ui/Icon'

export interface MenuItem {
  id: string
  label: string
  /** Radio items: shows the check and aria-checked. */
  checked?: boolean
  onSelect(): void
}

export interface MenuGroup {
  label?: string
  items: MenuItem[]
}

export interface MenuProps {
  /** Accessible name of the trigger and the menu. */
  label: string
  icon: IconName
  groups: MenuGroup[]
  iconSize?: 16 | 20 | 24
  className?: string
}

const MENU_W = 232

export function Menu({ label, icon, groups, iconSize = 20, className = '' }: MenuProps) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const items = groups.flatMap((g) => g.items)
  const placed = pos !== null

  const close = useCallback((refocus = true) => {
    setOpen(false)
    setPos(null)
    if (refocus) trigger.current?.focus()
  }, [])

  // place under the trigger (right-aligned), or above it when there's no room below
  useLayoutEffect(() => {
    if (!open || !trigger.current) return
    const r = trigger.current.getBoundingClientRect()
    const h = menu.current?.offsetHeight ?? 0
    const vw = document.documentElement.clientWidth
    const up = r.bottom + h + 12 > window.innerHeight && r.top - h - 12 > 0
    const left = Math.max(8, Math.min(vw - MENU_W - 8, r.right - MENU_W))
    setPos({ top: up ? r.top - h - 4 : r.bottom + 4, left, up })
  }, [open])

  // focus the checked item once placed
  useEffect(() => {
    if (!open || !placed) return
    const list = menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]')
    if (!list?.length) return
    const i = Math.max(0, items.findIndex((it) => it.checked))
    list[i]?.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only once it has been placed
  }, [open, placed])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (menu.current?.contains(t) || trigger.current?.contains(t)) return
      close(false)
    }
    const onMove = () => close(false)
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
    }
  }, [open, close])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    const i = list.indexOf(document.activeElement as HTMLElement)
    let n = -1
    if (e.key === 'ArrowDown') n = (i + 1) % list.length
    else if (e.key === 'ArrowUp') n = (i - 1 + list.length) % list.length
    else if (e.key === 'Home') n = 0
    else if (e.key === 'End') n = list.length - 1
    else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      return
    } else if (e.key === 'Tab') {
      close(false)
      return
    }
    if (n < 0) return
    e.preventDefault()
    list[n]?.focus({ preventScroll: true })
  }

  const choose = (it: MenuItem) => {
    close()
    it.onSelect()
  }

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
    }
  }

  let content: ReactNode = null
  if (open)
    content = createPortal(
      <div
        ref={menu}
        id={id}
        role="menu"
        aria-label={label}
        className={`shelf-menu${pos?.up ? ' is-up' : ''}`}
        style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: MENU_W, visibility: pos ? 'visible' : 'hidden' }}
        onKeyDown={onKeyDown}
      >
        {groups.map((g, gi) => (
          <div key={gi} role="group" aria-label={g.label} className="shelf-menu-group">
            {g.label && (
              <p className="shelf-menu-label type-label text-ink-2" aria-hidden="true">
                {g.label}
              </p>
            )}
            {g.items.map((it) => (
              <button
                key={it.id}
                type="button"
                role={it.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={it.checked === undefined ? undefined : it.checked}
                tabIndex={-1}
                className="shelf-menu-item type-body text-ink"
                onClick={() => choose(it)}
              >
                <span className="shelf-menu-check" aria-hidden="true">
                  {it.checked ? <Icon name="check" size={16} /> : null}
                </span>
                <span className="min-w-0 truncate">{it.label}</span>
              </button>
            ))}
          </div>
        ))}
      </div>,
      document.body,
    )

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`icon-btn ${className}`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={onTriggerKey}
      >
        <Icon name={icon} size={iconSize} />
      </button>
      {content}
    </>
  )
}
