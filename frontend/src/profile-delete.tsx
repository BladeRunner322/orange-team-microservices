import { useEffect, useRef, useState } from 'react'
import { ApiError } from './api'
import type { ProtectedRequest } from './session'

export function ProfileDelete({ request, suspended, onDeleted }: {
  request: ProtectedRequest
  suspended: boolean
  onDeleted: (message: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    return () => pendingRequest.current?.abort()
  }, [])

  useEffect(() => {
    if (suspended) {
      // Модальный диалог блокирует кнопку восстановления сессии вне него.
      dialog.current?.close()
    }
  }, [suspended])

  function openDialog() {
    setErrorMessage('')
    dialog.current?.showModal()
  }

  async function deleteProfile() {
    if (pendingRequest.current) {
      return
    }

    const controller = new AbortController()
    pendingRequest.current = controller
    setDeleting(true)
    setErrorMessage('')

    try {
      await request('/users/me', controller.signal, { method: 'DELETE' })
      if (!controller.signal.aborted) {
        dialog.current?.close()
        onDeleted('Профиль удалён.')
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ApiError && error.status === 404 && error.message === 'profile not found') {
          dialog.current?.close()
          onDeleted('Профиль уже удалён.')
        } else {
          setErrorMessage('Не удалось удалить профиль. Попробуйте ещё раз.')
        }
      }
    } finally {
      pendingRequest.current = null
      if (!controller.signal.aborted) {
        setDeleting(false)
      }
    }
  }

  return (
    <div className="profile-delete-area">
      <button className="profile-button profile-delete" type="button" aria-haspopup="dialog" onClick={openDialog}>
        Удалить профиль
      </button>
      <dialog
        ref={dialog}
        className="profile-delete-dialog"
        aria-labelledby="profile-delete-title"
        aria-describedby="profile-delete-description"
        onCancel={(event) => {
          if (pendingRequest.current) {
            event.preventDefault()
          }
        }}
      >
        <h2 id="profile-delete-title">Удалить профиль?</h2>
        <p id="profile-delete-description">Профиль будет удалён без возможности восстановления.</p>
        {errorMessage && <p className="profile-save-error" role="alert">{errorMessage}</p>}
        <div className="profile-actions">
          <button className="profile-button profile-delete-cancel" type="button" disabled={deleting} onClick={() => dialog.current?.close()}>
            Отмена
          </button>
          <button className="profile-button" type="button" disabled={deleting} onClick={deleteProfile}>
            {deleting ? 'Удаляем…' : 'Удалить профиль'}
          </button>
        </div>
      </dialog>
    </div>
  )
}
