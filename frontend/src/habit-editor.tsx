import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from './api'
import type { components } from './gateway-api'
import { habitMutationError, habitPath, readHabit } from './habit-data'
import type { Habit } from './habit-data'
import type { ProtectedRequest } from './session'

export function HabitEditor({ habit, request, onCancel, onSaved }: {
  habit?: Habit
  request: ProtectedRequest
  onCancel: () => void
  onSaved: (habit: Habit) => void
}) {
  const [name, setName] = useState(habit?.name ?? '')
  const [description, setDescription] = useState(habit?.description ?? '')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const descriptionInput = useRef<HTMLTextAreaElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)

  useEffect(() => {
    nameInput.current?.focus()
    return () => pendingRequest.current?.abort()
  }, [])

  const data = { name: name.trim(), description: description.trim() } satisfies components['schemas']['habits.CreateHabitRequest']
  const patch: components['schemas']['habits.PatchHabitRequest'] = {}
  if (habit) {
    if (data.name !== habit.name) patch.name = data.name
    if (data.description !== habit.description) patch.description = data.description
  }
  const canSave = !habit || Object.keys(patch).length > 0

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pendingRequest.current || !canSave) return

    const nameLength = Array.from(data.name).length
    if (nameLength < 1 || nameLength > 100) {
      setErrorMessage('Введите название от 1 до 100 символов.')
      nameInput.current?.focus()
      return
    }
    if (Array.from(data.description).length > 500) {
      setErrorMessage('Сократите описание до 500 символов.')
      descriptionInput.current?.focus()
      return
    }

    const controller = new AbortController()
    pendingRequest.current = controller
    setErrorMessage('')
    setIsSaving(true)
    try {
      const response = habit
        ? await request(habitPath(habit.id), controller.signal, { method: 'PATCH', json: patch })
        : await request('/habits', controller.signal, { method: 'POST', json: data })
      if (!controller.signal.aborted) onSaved(readHabit(response))
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof ApiError && error.status === 400
          ? 'Проверьте название и описание. Допустимы русские и латинские буквы, цифры, пробелы и знаки . , - ( ) / + = " \'.'
          : habitMutationError(error, 'Не удалось сохранить привычку. Попробуйте ещё раз.')
        setErrorMessage(message)
      }
    } finally {
      pendingRequest.current = null
      if (!controller.signal.aborted) setIsSaving(false)
    }
  }

  return (
    <form className="habit-panel habit-editor" aria-labelledby="habit-editor-title" onSubmit={submit}
      onChange={() => setErrorMessage('')}>
      <h2 id="habit-editor-title">{habit ? 'Редактировать привычку' : 'Новая привычка'}</h2>
      <fieldset disabled={isSaving}>
        <label>
          Название
          <input ref={nameInput} value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label>
          Описание (необязательно)
          <textarea ref={descriptionInput} rows={3} value={description}
            onChange={(event) => setDescription(event.target.value)} />
        </label>
      </fieldset>
      {errorMessage && <p className="habit-error" role="alert">{errorMessage}</p>}
      <div className="habit-actions">
        <button className="habit-button habit-primary" type="submit" disabled={isSaving || !canSave}>
          {isSaving ? 'Сохраняем…' : habit ? 'Сохранить' : 'Создать'}
        </button>
        <button className="habit-button" type="button" onClick={onCancel} disabled={isSaving}>Отмена</button>
      </div>
    </form>
  )
}
