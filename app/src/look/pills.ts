/** Sliding selection pills (ui.js place / segPill / syncPills): tab bar, rail, segmented controls. */

/** Slide `pill` onto `el` (horizontal: --x/--w; vertical: --y/--h). Null el shrinks the pill away. */
export function placePill(pill: HTMLElement | null, el: HTMLElement | null, vertical = false) {
  if (!pill) return
  if (!el) {
    if (pill.dataset.placed) pill.classList.add('off')
    return // never placed: width 0 already hides it
  }
  const w = vertical ? el.offsetHeight : el.offsetWidth
  if (!w) return // container not laid out (tab bar on desktop, rail on phone)
  const set = () => {
    if (vertical) {
      pill.style.setProperty('--y', `${el.offsetTop}px`)
      pill.style.setProperty('--h', `${el.offsetHeight}px`)
    } else {
      pill.style.setProperty('--x', `${el.offsetLeft}px`)
      pill.style.setProperty('--w', `${el.offsetWidth}px`)
    }
  }
  const wasOff = pill.classList.contains('off')
  if (!pill.dataset.placed || wasOff) {
    // first placement / coming back from nowhere: jump there unseen, then grow in place
    pill.style.transition = 'none'
    set()
    void pill.offsetWidth
    pill.dataset.placed = '1'
    if (wasOff) {
      pill.style.transition = ''
      pill.classList.remove('off')
    } else
      setTimeout(() => {
        pill.style.transition = ''
      }, 34) // a frame or two later (rAF stalls in hidden tabs)
    return
  }
  set()
}

/** Re-place every pill on the page (resize, font load). Components listen for this event. */
export const PILLS_EVENT = 'pills:sync'
export function syncPills() {
  if (typeof document !== 'undefined') document.dispatchEvent(new Event(PILLS_EVENT))
}
