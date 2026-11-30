/**
 * A diary ledger line with touch swipe actions (spec §12.6):
 *   swipe left  → reveals Edit and Delete as boxed 72-wide actions
 *   swipe right → opens the Log sheet as a quick re-rate of this entry
 * On hover pointers the actions appear on hover instead (no swipe).
 * Keyboard: each row is ONE tab stop (the row link), so a diary of thousands
 * of lines stays quick to tab through. On the focused row, Delete asks to
 * delete it, and Shift+F10 (or the context-menu key) slides the row open and
 * moves focus to its Delete action (in the tab order only while open). Edit is
 * redundant with the row link, so it stays out of it. Esc closes an open row.
 */
import { memo, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type FocusEvent } from 'react'
import type { Entry, Media } from '../../db/db'
import { formatFullDate } from '../../lib/dates'
import { DiaryRow } from '../../ui/DiaryRow'
import { Icon } from '../../ui/Icon'

const ACTIONS_W = 144 // two 72-wide actions
const RELOG_AT = 72 // swipe right this far to re-rate
const OVERDRAG = 24

export interface SwipeRowProps {
  entry: Entry
  media?: Media
  repeatDay: boolean
  pending: boolean
  open: boolean
  onOpenChange: (id: string | null) => void
  onEdit: (entry: Entry) => void
  onDelete: (entry: Entry, title: string) => void
  onRelog: (entry: Entry) => void
}

interface Gesture {
  x: number
  y: number
  base: number
  axis: 'h' | 'v' | null
  id: number
}

export const SwipeRow = memo(function SwipeRow({ entry, media, repeatDay, pending, open, onOpenChange, onEdit, onDelete, onRelog }: SwipeRowProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const g = useRef<Gesture | null>(null)
  const dragRef = useRef<number | null>(null)
  const swiped = useRef(false)
  const [drag, setDrag] = useState<number | null>(null)
  const title = media?.title ?? 'This entry'

  const setOffset = (v: number | null) => {
    dragRef.current = v
    setDrag(v)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return
    if ((e.target as HTMLElement).closest('.dsw-actions')) return
    swiped.current = false
    g.current = { x: e.clientX, y: e.clientY, base: open ? -ACTIONS_W : 0, axis: null, id: e.pointerId }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = g.current
    if (!s || e.pointerId !== s.id) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (!s.axis) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        s.axis = 'h'
        try {
          wrap.current?.setPointerCapture(e.pointerId)
        } catch {
          /* pointer already released */
        }
      } else if (Math.abs(dy) > 10) {
        g.current = null
        return
      } else return
    }
    setOffset(Math.max(-ACTIONS_W - OVERDRAG, Math.min(RELOG_AT + OVERDRAG, s.base + dx)))
  }

  const finish = (cancelled: boolean) => {
    const s = g.current
    g.current = null
    if (!s || s.axis !== 'h') return
    const off = dragRef.current ?? s.base
    setOffset(null)
    swiped.current = true
    if (cancelled) return
    if (off <= -ACTIONS_W / 2) onOpenChange(entry.id)
    else {
      if (open) onOpenChange(null)
      if (off >= RELOG_AT) onRelog(entry)
    }
  }

  // A swipe ends in a click on some browsers; an open row's tap closes it instead of navigating.
  const onClickCapture = (e: MouseEvent) => {
    const inActions = (e.target as HTMLElement).closest('.dsw-actions')
    if (swiped.current) {
      swiped.current = false
      if (!inActions) {
        e.preventDefault()
        e.stopPropagation()
      }
      return
    }
    if (open && !inActions) {
      e.preventDefault()
      e.stopPropagation()
      onOpenChange(null)
    }
  }

  // Announce the row's keys on the row link itself (ui/DiaryRow renders it).
  useEffect(() => {
    wrap.current?.querySelector<HTMLElement>('.drow')?.setAttribute('aria-keyshortcuts', 'Delete Shift+F10')
  }, [])

  const onKeyDown = (e: KeyboardEvent) => {
    const onRow = (e.target as HTMLElement).classList.contains('drow')
    if (onRow && e.key === 'Delete' && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      onDelete(entry, title)
      return
    }
    if (onRow && ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu')) {
      e.preventDefault()
      onOpenChange(entry.id)
      requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>('.dsw-act.is-danger')?.focus())
      return
    }
    if (e.key === 'Escape' && open) {
      e.stopPropagation()
      onOpenChange(null)
      wrap.current?.querySelector<HTMLElement>('.drow')?.focus()
    }
  }

  const onBlur = (e: FocusEvent) => {
    if (open && !wrap.current?.contains(e.relatedTarget as Node | null)) onOpenChange(null)
  }

  const offset = drag ?? (open ? -ACTIONS_W : 0)
  const relog = offset > 8

  return (
    <div
      ref={wrap}
      className={`dsw${drag != null ? ' is-dragging' : ''}${open ? ' is-open' : ''}${relog ? ' is-relog' : ''}`}
      data-swipe-id={entry.id}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => finish(false)}
      onPointerCancel={() => finish(true)}
      onClickCapture={onClickCapture}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
    >
      <div className="dsw-relog" aria-hidden="true">
        <Icon name="log" size={20} />
        <span className="type-label">{offset >= RELOG_AT ? 'Release to rate' : 'Rate'}</span>
      </div>
      <div className="dsw-actions">
        <button type="button" className="dsw-act" tabIndex={-1} aria-label={`Edit ${title}`} onClick={() => onEdit(entry)}>
          <Icon name="edit" size={16} />
          <span aria-hidden="true">Edit</span>
        </button>
        <button
          type="button"
          className="dsw-act is-danger"
          tabIndex={open ? 0 : -1}
          aria-label={`Delete ${title}, ${formatFullDate(entry.watchedOn)}`}
          onFocus={() => !open && onOpenChange(entry.id)}
          onClick={() => onDelete(entry, title)}
        >
          <Icon name="trash" size={16} />
          <span aria-hidden="true">Delete</span>
        </button>
      </div>
      <div className="dsw-row" style={offset ? { transform: `translate3d(${offset}px, 0, 0)` } : undefined}>
        <DiaryRow entry={entry} media={media} repeatDay={repeatDay} pending={pending} />
      </div>
    </div>
  )
}, sameRow)

/**
 * Live queries hand back fresh objects on every table change; compare by
 * identity + version so only rows that really changed re-render.
 */
function sameRow(a: SwipeRowProps, b: SwipeRowProps): boolean {
  return (
    a.entry.id === b.entry.id &&
    a.entry.updatedAt === b.entry.updatedAt &&
    a.media?.key === b.media?.key &&
    a.media?.fetchedAt === b.media?.fetchedAt &&
    a.media?.title === b.media?.title &&
    a.repeatDay === b.repeatDay &&
    a.pending === b.pending &&
    a.open === b.open &&
    a.onOpenChange === b.onOpenChange &&
    a.onEdit === b.onEdit &&
    a.onDelete === b.onDelete &&
    a.onRelog === b.onRelog
  )
}

