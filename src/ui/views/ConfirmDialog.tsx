import { useEffect, useRef } from 'react'

interface Props {
  title: string
  body: string
  confirmLabel: string
  /** Destroys something: Cancel takes focus, so Enter is the safe answer. */
  danger?: boolean
  /** Shown on the confirm button while the action runs; both buttons wait. */
  busyLabel?: string | null
  onConfirm: () => void
  onCancel: () => void
}

/** Enter confirms, Esc cancels. Used wherever an action reaches outside the mailbox. */
export function ConfirmDialog({ title, body, confirmLabel, danger = false, busyLabel = null, onConfirm, onCancel }: Props) {
  const busy = busyLabel != null
  const okRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => (danger ? cancelRef : okRef).current?.focus(), [danger])
  return (
    <div
      className="preview-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      aria-busy={busy}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          if (!busy) onCancel()
        }
      }}
    >
      <div className="picker">
        <div className="picker-title">{title}</div>
        <p className="settings-note">{body}</p>
        <div className="settings-themes">
          <button ref={okRef} type="button" data-on="true" data-danger={danger || undefined} disabled={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </button>
          <button ref={cancelRef} type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
