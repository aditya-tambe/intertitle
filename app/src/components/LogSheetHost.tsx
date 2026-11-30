/**
 * Provides useLogSheet() to the whole app and renders the one Log sheet.
 * Phone: a bottom sheet. Desktop (≥1120): a centred dialog (max 560) — the
 * Sheet component switches by media query. The sheet's content is F1's
 * features/log/LogSheetContent; it is remounted on every open.
 */
import { useCallback, useId, useMemo, useState, type ReactNode } from 'react'
import { Sheet } from '../ui/Sheet'
import { LogSheetContent } from '../features/log/LogSheetContent'
import { LogSheetContext, type LogSheetApi, type LogSheetOpts } from './logSheet'

// oxlint-disable-next-line react/only-export-components -- re-exported for existing imports
export { useLogSheet, type LogSheetOpts, type LogSheetApi, type LogSheetContentProps } from './logSheet'

export function LogSheetHost({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ opts: LogSheetOpts; n: number } | null>(null)
  const [open, setOpen] = useState(false)
  const [tall, setTall] = useState(false)
  const [opener, setOpener] = useState<HTMLElement | null>(null)
  const titleId = useId()

  const openSheet = useCallback((opts: LogSheetOpts = {}) => {
    setOpener((document.activeElement as HTMLElement | null) ?? null)
    setTall(!opts.mediaKey)
    setState((s) => ({ opts, n: (s?.n ?? 0) + 1 }))
    setOpen(true)
  }, [])
  const close = useCallback(() => setOpen(false), [])
  const api = useMemo<LogSheetApi>(() => ({ open: openSheet, close, isOpen: open }), [openSheet, close, open])

  return (
    <LogSheetContext.Provider value={api}>
      {children}
      <Sheet open={open} onClose={close} labelledBy={titleId} tall={tall} returnFocusTo={opener} onExited={() => setState(null)}>
        {state && <LogSheetContent key={state.n} opts={state.opts} onClose={close} titleId={titleId} setTall={setTall} />}
      </Sheet>
    </LogSheetContext.Provider>
  )
}
