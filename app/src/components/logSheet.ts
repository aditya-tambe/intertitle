/**
 * The global Log sheet's context. Any screen opens it:
 *   const log = useLogSheet(); log.open({ mediaKey: 'movie:603' })
 * LogSheetHost (components/LogSheetHost.tsx) provides it and renders the sheet,
 * whose inner content is features/log/LogSheetContent.tsx (F1).
 */
import { createContext, useContext } from 'react'

export interface LogSheetOpts {
  /** Jump straight to the rating state for this media ("movie:603"). */
  mediaKey?: string
  /** TV: preselect a season (and episode). */
  season?: number
  episode?: number
  /** Edit an existing entry's extras instead of creating one (optional). */
  entryId?: string
}

export interface LogSheetApi {
  open: (opts?: LogSheetOpts) => void
  close: () => void
  /** true while the sheet is open. */
  isOpen: boolean
}

const noop: LogSheetApi = { open: () => {}, close: () => {}, isOpen: false }

export const LogSheetContext = createContext<LogSheetApi>(noop)

export function useLogSheet(): LogSheetApi {
  return useContext(LogSheetContext)
}

/** Props LogSheetHost passes to features/log/LogSheetContent. */
export interface LogSheetContentProps {
  /** The options open() was called with (a new object per open). */
  opts: LogSheetOpts
  /** Close the sheet (focus returns to the opener). */
  onClose: () => void
  /** id to put on the sheet's visible heading (the dialog is labelled by it). */
  titleId: string
  /**
   * Ask the host to keep the sheet at max height (search state) or let it
   * size to content (rating state).
   */
  setTall: (tall: boolean) => void
}
