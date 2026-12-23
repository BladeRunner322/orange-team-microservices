import { useEffect, useRef, useState } from 'react'
import { habitMutationError, habitPath } from './habit-data'
import type { Habit } from './habit-data'
import type { ProtectedRequest } from './session'

export function HabitDelete({ habit, request, suspended, disabled, onDeleted }: {
  habit: Habit
  request: ProtectedRequest
  suspended: boolean
  disabled: boolean
  onDeleted: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => () => pendingRequest.current?.abort(), [])

  useEffect(() => {
    if (suspended) dialog.current?.close()
  }, [suspended])

  function openDialog() {
    setErrorMessage('')
    dialog.current?.showModal()
  }

  async function confirmDelete() {
    if (pendingRequest.current) return

    const controller = new AbortController()
    pendingRequest.current = controller
    setErrorMessage('')
    setIsDeleting(true)
    try {
      await request(habitPath(habit.id), controller.signal, { method: 'DELETE' })
      if (!controller.signal.aborted) {
        dialog.current?.close()
        onDeleted()
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setErrorMessage(habitMutationError(error, 'Не удалось удалить привычку. Попробуйте ещё раз.'))
      }
    } finally {
      pendingRequest.current = null
      if (!controller.signal.aborted) setIsDeleting(false)
    }
  }

  return (
    <>
      <button className="habit-button habit-danger" type="button" aria-haspopup="dialog"
        onClick={openDialog} disabled={disabled}>
        Удалить привычку
      </button>
      <dialog ref={dialog} className="habit-panel habit-dialog" aria-labelledby="habit-delete-title"
        aria-describedby="habit-delete-description" onCancel={(event) => {
          if (pendingRequest.current) event.preventDefault()
        }}>
        <h2 id="habit-delete-title">Удалить привычку?</h2>
        <p id="habit-delete-description">«{habit.name}» исчезнет из списка привычек.</p>
        {errorMessage && <p className="habit-error" role="alert">{errorMessage}</p>}
        <div className="habit-actions">
          <button className="habit-button" type="button" onClick={() => dialog.current?.close()} disabled={isDeleting}>
            Отмена
          </button>
          <button className="habit-button habit-danger" type="button" onClick={confirmDelete} disabled={isDeleting}>
            {isDeleting ? 'Удаляем…' : 'Удалить'}
          </button>
        </div>
      </dialog>
    </>
  )
}
