/**
 * Don't lose keystrokes typed straight after ⌘K or '/': the router opens the overlay a beat later (a transition),
 * and until #sx-q exists those keys would land on the page (or fire shortcuts: an "l" would open the log sheet).
 * While search is opening, printable keys are held here and the field starts with them.
 */
const TYPING = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'
let armedAt = -Infinity
let held = ''
let heldAt = -Infinity

const now = () => performance.now()

function onKey(e: KeyboardEvent) {
  const field = document.getElementById('sx-q')
  const mod = e.metaKey || e.ctrlKey || e.altKey
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
    if (!field) armedAt = now()
    return
  }
  if (!field && (now() - armedAt < 1200 || location.pathname === '/search')) {
    if (!mod && (e.key.length === 1 || e.key === 'Backspace')) {
      e.preventDefault()
      e.stopImmediatePropagation()
      held = e.key === 'Backspace' ? held.slice(0, -1) : held + e.key
      heldAt = now()
    }
    return
  }
  const tgt = e.target instanceof Element ? e.target : null
  if (tgt?.closest(TYPING)) return
  if (e.key === '/' && !mod && !field) {
    armedAt = now()
    return
  }
  // search is up but focus is on the page: send the key to the field (focus moves before the key lands)
  if (field && !mod && e.key.length === 1 && location.pathname === '/search' && (document.activeElement === document.body || !document.activeElement)) {
    field.focus({ preventScroll: true })
  }
}

if (typeof window !== 'undefined') window.addEventListener('keydown', onKey, true)

/** Keys typed while search was opening (consumed once). */
export function takeHeldKeys(): string {
  const k = now() - heldAt < 3000 ? held : ''
  held = ''
  armedAt = -Infinity
  return k
}
