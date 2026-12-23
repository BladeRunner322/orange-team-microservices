import { useEffect, useRef, useState } from 'react'
import { exerciseMutationError, exercisePath } from './exercise-data'
import type { Exercise } from './exercise-data'
import type { ProtectedRequest } from './session'

export function ExerciseDelete({ exercise, request, suspended, onDeleted }: {
  exercise: Exercise
  request: ProtectedRequest
  suspended: boolean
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
      await request(exercisePath(exercise.id), controller.signal, { method: 'DELETE' })
      if (!controller.signal.aborted) {
        dialog.current?.close()
        onDeleted()
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setErrorMessage(exerciseMutationError(error, 'Не удалось удалить упражнение. Попробуйте ещё раз.'))
      }
    } finally {
      pendingRequest.current = null
      if (!controller.signal.aborted) setIsDeleting(false)
    }
  }

  return (
    <>
      <button className="exercise-button exercise-danger" type="button" aria-haspopup="dialog" onClick={openDialog}>
        Удалить упражнение
      </button>
      <dialog ref={dialog} className="exercise-panel exercise-dialog" aria-labelledby="exercise-delete-title"
        aria-describedby="exercise-delete-description" onCancel={(event) => {
          if (pendingRequest.current) event.preventDefault()
        }}>
        <h2 id="exercise-delete-title">Удалить упражнение?</h2>
        <p id="exercise-delete-description">«{exercise.name}» исчезнет из каталога.</p>
        {errorMessage && <p className="exercise-action-error" role="alert">{errorMessage}</p>}
        <div className="exercise-actions">
          <button className="exercise-button" type="button" onClick={() => dialog.current?.close()} disabled={isDeleting}>
            Отмена
          </button>
          <button className="exercise-button exercise-danger" type="button" onClick={confirmDelete} disabled={isDeleting}>
            {isDeleting ? 'Удаляем…' : 'Удалить'}
          </button>
        </div>
      </dialog>
    </>
  )
}
