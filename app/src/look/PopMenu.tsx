/** <PopMenuHost/>: renders #popmenu for openMenu() (look/menuStore.ts). Port of ui.js openMenu / closeMenu. */
import { isValidElement, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { Icon, type IconName } from './Icon'
import { animOK, clamp, haptic } from './motion'
import { closeMenu, isMenuAction, menuSnapshot, registerMenuClose, subscribeMenu, type MenuAction, type MenuItem } from './menuStore'

export function PopMenuHost() {
  const st = useSyncExternalStore(subscribeMenu, menuSnapshot, menuSnapshot)
  const ref = useRef<HTMLDivElement>(null)
  const anim = useRef<Animation | null>(null)

  useEffect(() => {
    const m = ref.current
    if (!m) return
    const finish = () => {
      anim.current = null
      delete m.dataset.closing
      m.hidden = true
    }
    const close = (refocus: boolean, instant: boolean) => {
      if (m.hidden) return false
      if (m.dataset.closing && !instant) return true
      if (anim.current) {
        anim.current.cancel()
        anim.current = null
      }
      if (!instant && animOK() && m.animate) {
        m.dataset.closing = '1'
        const a = m.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.92)', opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' })
        anim.current = a
        const end = () => {
          if (anim.current !== a) return
          finish()
          a.cancel()
        }
        a.finished.then(end, () => {})
        setTimeout(end, 260) // hidden tabs never finish animations
      } else finish()
      const opener = menuSnapshot()?.opener as HTMLElement | null | undefined
      if (refocus && opener && opener.focus && opener.isConnected) opener.focus({ preventScroll: true })
      return true
    }
    registerMenuClose(close)
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('#popmenu')) close(false, false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (m.hidden || m.dataset.closing) return
      const bs = [...m.querySelectorAll<HTMLButtonElement>('button')]
      if (!bs.length) return
      const i = bs.indexOf(document.activeElement as HTMLButtonElement)
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        bs[(i + 1) % bs.length].focus()
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        bs[(i - 1 + bs.length) % bs.length].focus()
      }
      // hand focus back to the opener first, so the browser's own Tab moves on from there instead of off the end of the page
      if (e.key === 'Tab') close(true, false)
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey)
    return () => {
      registerMenuClose(null)
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  // open: place it by the anchor, grow from the press point, focus the first item
  useLayoutEffect(() => {
    const m = ref.current
    if (!m || !st) return
    if (anim.current) {
      anim.current.cancel()
      anim.current = null
    }
    delete m.dataset.closing
    m.hidden = true
    void m.offsetWidth // restart the grow when re-opened mid-exit
    m.style.transformOrigin = ''
    m.hidden = false
    // lib.js sectionMenu: headings make it taller; clamp after
    const W = innerWidth
    // a showing tab bar is the floor (E12): the menu opens above it, and CSS caps its height to fit (scale.css)
    const bar = document.getElementById('tabbar')
    const underSheet = !!document.getElementById('app')?.inert // a sheet or search covers the bar
    const barTop = bar && !underSheet && getComputedStyle(bar).visibility !== 'hidden' ? bar.getBoundingClientRect().top : 0
    const H = barTop > 0 && barTop < innerHeight ? barTop : innerHeight
    // offset sizes, not getBoundingClientRect: the menuin grow starts at scale(.7), so the box would read ~70% of
    // its real size and the clamp above the tab bar would let the menu hang over it
    const r = { width: m.offsetWidth, height: m.offsetHeight }
    const at = st.opts.at
    let x: number, y: number, ax: number, ay: number
    if (at instanceof Element) {
      const a = at.getBoundingClientRect()
      x = a.left + a.width / 2 - r.width / 2
      y = a.bottom + 8
      if (y + r.height > H - 12) y = a.top - r.height - 8
      ax = a.left + a.width / 2
      ay = y >= a.bottom ? a.bottom : a.top
    } else {
      const p = at || { x: W / 2, y: H / 2 }
      x = p.x - r.width / 2
      y = p.y + 12
      if (y + r.height > H - 12) y = p.y - r.height - 12
      ax = p.x
      ay = p.y
    }
    x = clamp(x, 10, W - r.width - 10)
    y = clamp(y, 10, H - r.height - 10)
    m.style.left = `${x}px`
    m.style.top = `${y}px`
    m.style.transformOrigin = `${clamp(ax - x, 12, Math.max(12, r.width - 12)).toFixed(1)}px ${y >= ay ? 0 : r.height.toFixed(1)}px`
    m.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
    haptic(12)
  }, [st])

  const item = (it: MenuAction, i: number) => {
    // the step-in delay counts actions only, not section headings
    const idx = st!.items.slice(0, i).filter(isMenuAction).length
    const icon = it.icon == null ? null : typeof it.icon === 'string' ? <Icon name={it.icon as IconName} /> : isValidElement(it.icon) ? it.icon : null
    const choice = it.checked !== undefined
    return (
      <button
        type="button"
        role={choice ? 'menuitemradio' : 'menuitem'}
        aria-checked={choice ? it.checked : undefined}
        aria-label={it.ariaLabel}
        key={`${st!.n}-${i}`}
        style={{ ['--i' as string]: Math.min(idx, 8) }}
        onClick={() => {
          const m = ref.current
          if (!m || m.dataset.closing) return
          closeMenu(false)
          it.run()
        }}
      >
        {icon}
        <span>{it.label}</span>
        {it.checked ? (
          <span className="pm-ck" aria-hidden="true">
            ✓
          </span>
        ) : null}
      </button>
    )
  }
  return (
    <div className="pop-menu" id="popmenu" role="menu" aria-label={st?.opts.title} ref={ref} hidden>
      {st?.opts.title ? (
        <div className="pm-h" aria-hidden="true">
          {st.opts.title}
        </div>
      ) : null}
      {st
        ? groupItems(st.items).map((g) =>
            g.section === null ? (
              g.items.map(([it, i]) => item(it, i))
            ) : (
              // each heading names its group, so "sort by" is heard with its choices (the heading itself is hidden)
              <div className="pm-g" role="group" aria-label={g.section} key={`g${g.at}`}>
                <div className="pm-sec" aria-hidden="true">
                  {g.section}
                </div>
                {g.items.map(([it, i]) => item(it, i))}
              </div>
            ),
          )
        : null}
    </div>
  )
}

/** Split a flat item list at its { section } headings. Items before the first heading stay ungrouped. */
function groupItems(items: MenuItem[]) {
  const groups: { section: string | null; at: number; items: [MenuAction, number][] }[] = []
  items.forEach((it, i) => {
    if (!isMenuAction(it)) groups.push({ section: it.section, at: i, items: [] })
    else {
      if (!groups.length) groups.push({ section: null, at: -1, items: [] })
      groups[groups.length - 1].items.push([it, i])
    }
  })
  return groups
}

