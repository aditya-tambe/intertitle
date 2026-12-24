/**
 * Keeping keyboard and screen-reader focus in the diary when a row goes away and comes back. Deleting a row that
 * holds focus (its ⋯ menu, its title) would drop focus to the page body, so the reader loses their place: it moves
 * to the next row's title instead (else the previous one's, else the month heading). Undo puts it back on the
 * restored row.
 */

/** The row to land on when `id` leaves: the next one, else the previous one, else none (pure, for tests). */
export function neighbourOf(ids: string[], id: string): string | null {
  const i = ids.indexOf(id)
  if (i < 0) return null
  return ids[i + 1] ?? ids[i - 1] ?? null
}

const rowTitle = (root: ParentNode, id: string) => root.querySelector<HTMLElement>(`.swipe-row[data-uid="${CSS.escape(id)}"] .dtitle`)

/** Calls `fn` on the next frames until it returns true, for at most `frames` frames. */
function untilTrue(fn: () => boolean, frames = 40) {
  const step = (left: number) => requestAnimationFrame(() => !fn() && left > 0 && step(left - 1))
  step(frames)
}

/** Nothing anyone would miss has focus: the body, or something inside the row that's leaving. */
const lost = (li: HTMLElement) => {
  const a = document.activeElement
  return !a || a === document.body || li.contains(a) || !a.isConnected
}

/**
 * Before `li` is deleted: pick where focus goes, then move it there once the row has left the page, if focus was in
 * the row (or already dropped to the body). Touch users who swiped are left alone unless focus was in the row.
 */
export function keepFocusPast(root: HTMLElement, li: HTMLElement): void {
  // a binge's open episode rows leave with it, so they're no place to land
  const gone = li.dataset.uid
  const ids = [...root.querySelectorAll<HTMLElement>('.swipe-row[data-uid]')].filter((r) => !gone || r.dataset.runOf !== gone).map((r) => r.dataset.uid!)
  const next = neighbourOf(ids, li.dataset.uid ?? '')
  const month = li.closest<HTMLElement>('[data-month]')?.dataset.month
  // looked up when needed: the month re-renders without the row, so the old elements may be gone by then
  const target = () => (next ? rowTitle(root, next) : null) ?? (month ? root.querySelector<HTMLElement>(`[data-month="${CSS.escape(month)}"] h2`) : null)
  untilTrue(() => {
    if (li.isConnected) return false
    if (!lost(li)) return true
    const t = target()
    if (!t) return false
    if (t.tabIndex < 0 && !t.hasAttribute('tabindex')) t.tabIndex = -1
    t.focus({ preventScroll: true })
    return true
  })
}

/** After an undo: focus the restored row's title once it's back on the page (unless you've started typing elsewhere). */
export function focusRowWhenBack(root: HTMLElement, id: string): void {
  untilTrue(() => {
    const t = rowTitle(root, id)
    if (!t) return false
    const a = document.activeElement
    if (!(a instanceof HTMLElement && (a.isContentEditable || a.matches('input, textarea, select')))) t.focus({ preventScroll: true })
    return true
  })
}
