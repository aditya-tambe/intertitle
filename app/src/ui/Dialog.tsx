/**
 * Dialog (spec §12.11): surface, 1px rule-strong border, dialog radius
 * (+ notches in Ticket), lift-1, max 340, 24 padding, sheet-head title,
 * body, and actions (boxed secondary + ink bar; destructive = danger label).
 */
import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from './Button'
import { useBodyScrollLock, useFocusTrap } from './focus'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  children?: ReactNode
  /** Action buttons, rendered right-aligned at the foot. */
  actions?: ReactNode
  /** alertdialog for confirmations. */
  role?: 'dialog' | 'alertdialog'
  className?: string
}

export function Dialog({ open, onClose, title, children, actions, role = 'dialog', className = '' }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useBodyScrollLock(open)
  useFocusTrap(ref, open, onClose)
  if (!open) return null
  return createPortal(
    <div className="dialog-layer">
      <div className="scrim" aria-hidden="true" onClick={onClose} />
      <div className="dialog-frame">
      <div ref={ref} role={role} aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={children ? `${id}-b` : undefined} tabIndex={-1} className={`dialog ${className}`}>
        <h2 id={`${id}-t`} className="type-sheet-head text-ink">
          {title}
        </h2>
        {children && (
          <div id={`${id}-b`} className="type-body text-ink-2">
            {children}
          </div>
        )}
        {actions && <div className="dialog-actions">{actions}</div>}
      </div>
      </div>
    </div>,
    document.body,
  )
}

export interface ConfirmOptions {
  title: string
  body?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  /** Destructive confirm: danger text label in a hairline box. */
  destructive?: boolean
}

export interface ConfirmDialogProps extends ConfirmOptions {
  open: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** A two-action confirmation. The confirm button gets initial focus unless destructive (then Cancel does). */
export function ConfirmDialog({ open, title, body, confirmLabel = 'Confirm', cancelLabel = 'Cancel', destructive, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      role="alertdialog"
      actions={
        <>
          <Button variant="secondary" onClick={onCancel} data-autofocus={destructive ? true : undefined}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm} data-autofocus={destructive ? undefined : true}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {body}
    </Dialog>
  )
}
