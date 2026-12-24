/**
 * Holds on automatic updates. A waiting build reloads the app while it sits in the background (UpdatePrompt), which
 * would silently stop work that runs in the page for minutes: a Letterboxd import, an erase. That work takes a hold
 * and releases it when done; UpdatePrompt never reloads while a hold is out, and catches up once the last one goes.
 * Kept free of imports so the importer can use it without pulling anything into the app's first chunk.
 *
 *   const release = holdUpdates()
 *   try { await longWork() } finally { release() }
 */
let holds = 0
const listeners = new Set<() => void>()

/** Take a hold; call the returned function once to release it (extra calls are ignored). */
export function holdUpdates(): () => void {
  holds++
  let released = false
  return () => {
    if (released) return
    released = true
    holds--
    if (!holds) listeners.forEach((l) => l())
  }
}

export const updatesHeld = () => holds > 0

/** Called each time the last hold is released. Returns an unsubscribe. */
export function onUpdatesReleased(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
