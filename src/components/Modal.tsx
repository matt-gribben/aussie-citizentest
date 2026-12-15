import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import './components.css'

export interface ModalAction {
  label: string
  onClick: () => void
  variant?: 'primary' | 'secondary'
  autoFocus?: boolean
}

export interface ModalProps {
  open: boolean
  title: string
  children: ReactNode
  actions: readonly ModalAction[]
  /** 'alertdialog' for warnings and timeouts. Default 'dialog'. */
  role?: 'dialog' | 'alertdialog'
  /** Called on Escape. If omitted, Escape does nothing (the modal can't be dismissed). */
  onClose?: () => void
}

export function Modal({ open, title, children, actions, role = 'dialog', onClose }: ModalProps) {
  const titleId = useId()
  const bodyId = useId()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])
  const onCloseRef = useRef(onClose)
  const actionsRef = useRef(actions)

  useEffect(() => {
    onCloseRef.current = onClose
    actionsRef.current = actions
  })

  // On open: remember the element that had focus, then focus the autoFocus action
  // (or the first one). On close or unmount: restore the remembered focus.
  // Only `open` is a dependency on purpose, so that a re-render with a new
  // `actions` array does not move focus again. The latest actions are read from a ref.
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const autoIndex = actionsRef.current.findIndex((action) => action.autoFocus === true)
    buttonRefs.current[autoIndex >= 0 ? autoIndex : 0]?.focus()
    return () => {
      previous?.focus()
    }
  }, [open])

  // Escape closes (only if onClose is given) and Tab is trapped inside the dialog.
  useEffect(() => {
    if (!open) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (onCloseRef.current) {
          event.preventDefault()
          onCloseRef.current()
        }
        return
      }
      if (event.key !== 'Tab') return

      const dialog = dialogRef.current
      if (!dialog) return
      const focusable = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) return

      const active = document.activeElement
      const outside = !(active instanceof Node) || !dialog.contains(active)
      if (event.shiftKey) {
        if (outside || active === first) {
          event.preventDefault()
          last.focus()
        }
      } else if (outside || active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!open) return null

  return (
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="modal"
      >
        <h2 id={titleId} className="modal__title">
          {title}
        </h2>
        <div id={bodyId} className="modal__body">
          {children}
        </div>
        <div className="modal__actions">
          {actions.map((action, index) => (
            <button
              key={`${index}-${action.label}`}
              ref={(element) => {
                buttonRefs.current[index] = element
              }}
              type="button"
              className={action.variant === 'secondary' ? 'btn btn--secondary' : 'btn btn--primary'}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
