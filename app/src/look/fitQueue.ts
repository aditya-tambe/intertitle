/** Coalesces <Giant lazy> fits into one batched pass per frame (lib.js fitBatch). */
import { fitBatch } from './fit'

const pending = new Set<HTMLElement>()
let raf = 0

export function queueBatchFit(el: HTMLElement) {
  pending.add(el)
  if (raf) return
  raf = requestAnimationFrame(() => {
    raf = 0
    const els = [...pending].filter((e) => e.isConnected)
    pending.clear()
    if (!els.length) return
    // fitBatch takes a scope; give it a tiny shim whose querySelectorAll returns exactly these giants
    fitBatch({ querySelectorAll: () => els } as unknown as ParentNode)
  })
}
