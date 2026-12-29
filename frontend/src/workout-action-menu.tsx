import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'

export function WorkoutActionMenu({ label, disabled, children }: {
  label: string
  disabled: boolean
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div className="workout-action-menu" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={(event) => {
      if (open && event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }}>
      <button ref={trigger} className="workout-button workout-menu-trigger" type="button"
        aria-label={label} aria-controls={panelId} aria-expanded={open && !disabled} aria-disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen(!open)
        }}>
        <span aria-hidden="true">⋯</span>
      </button>
      <div id={panelId} className="workout-menu-panel" hidden={!open || disabled}>
        {children(close)}
      </div>
    </div>
  )
}
