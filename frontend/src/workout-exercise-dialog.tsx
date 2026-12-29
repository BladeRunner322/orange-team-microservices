import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from './api'
import { exerciseTypeLabels } from './exercise-data'
import type { Exercise } from './exercise-data'
import type { components } from './gateway-api'
import type { ProtectedRequest } from './session'
import { fieldsByType, parameterFields, readWorkoutExercise, workoutExerciseError, workoutExercisePath, workoutExercisesPath } from './workout-exercise-data'
import type { ExerciseParameter, WorkoutExercise } from './workout-exercise-data'

export type ExerciseAction =
  | { kind: 'add' }
  | { kind: 'edit' | 'delete'; entry: WorkoutExercise; name: string }

const headings = { add: 'Добавить упражнение', edit: 'Изменить упражнение', delete: 'Удалить упражнение из тренировки?' }
const failures = {
  add: 'Не удалось добавить упражнение. Попробуйте ещё раз.',
  edit: 'Не удалось сохранить упражнение. Попробуйте ещё раз.',
  delete: 'Не удалось удалить упражнение. Попробуйте ещё раз.',
}
const submitLabels = {
  add: { idle: 'Добавить', pending: 'Добавляем…' },
  edit: { idle: 'Сохранить', pending: 'Сохраняем…' },
  delete: { idle: 'Удалить', pending: 'Удаляем…' },
}

export function WorkoutExerciseDialog({
  workoutId, action, catalog, catalogError, request, suspended, onRetryCatalog, onClose, onChanged, onEditConflict,
}: {
  workoutId: string
  action: ExerciseAction
  catalog: Exercise[] | null
  catalogError: string | null
  request: ProtectedRequest
  suspended: boolean
  onRetryCatalog: () => void
  onClose: () => void
  onChanged: (saved: WorkoutExercise | null) => void
  onEditConflict: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const choices = catalog?.filter((exercise) => !exercise.is_deleted)
  const selected = choices?.find((exercise) => exercise.id === selectedId)
  const entry = action.kind === 'add' ? undefined : action.entry
  const type = entry?.type ?? selected?.type
  const fields = type ? fieldsByType[type] : []

  useEffect(() => () => pendingRequest.current?.abort(), [])
  useEffect(() => {
    if (suspended) dialog.current?.close()
    else dialog.current?.showModal()
  }, [suspended])

  function close() {
    dialog.current?.close()
    onClose()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (suspended || pendingRequest.current || (action.kind === 'add' && !selected)) return

    const form = new FormData(event.currentTarget)
    const parameters: Pick<components['schemas']['workouts.PatchWorkoutExerciseRequest'], ExerciseParameter> = {}
    if (action.kind !== 'delete') {
      for (const field of fields) {
        const value = Number(form.get(field))
        if (value !== entry?.[field]) parameters[field] = value
      }
    }
    if (action.kind === 'edit' && Object.keys(parameters).length === 0) {
      close()
      return
    }

    const controller = new AbortController()
    const { signal } = controller
    pendingRequest.current = controller
    setErrorMessage('')
    setIsSaving(true)

    try {
      let saved: WorkoutExercise | null = null
      if (action.kind === 'add') {
        const response = await request(workoutExercisesPath(workoutId), signal, {
          method: 'POST',
          json: { exercise_id: selectedId, ...parameters } satisfies components['schemas']['workouts.CreateWorkoutExerciseRequest'],
        })
        saved = readWorkoutExercise(response)
      } else {
        const path = workoutExercisePath(workoutId, action.entry.id)
        if (action.kind === 'edit') {
          saved = readWorkoutExercise(await request(path, signal, { method: 'PATCH', json: parameters }))
        } else {
          await request(path, signal, { method: 'DELETE' })
        }
      }
      if (!signal.aborted) {
        close()
        onChanged(saved)
      }
    } catch (error) {
      if (signal.aborted) return
      if (action.kind === 'edit' && error instanceof ApiError && error.status === 409) {
        close()
        onEditConflict()
      } else {
        setErrorMessage(workoutExerciseError(error, failures[action.kind]))
      }
    } finally {
      pendingRequest.current = null
      if (!signal.aborted) setIsSaving(false)
    }
  }

  return (
    <dialog ref={dialog} className="workout-panel workout-dialog" aria-labelledby="workout-exercise-dialog-title"
      aria-describedby={entry ? 'workout-exercise-dialog-name' : undefined}
      onCancel={(event) => {
        event.preventDefault()
        if (!pendingRequest.current) close()
      }}>
      <form className="workout-editor" onSubmit={(event) => void submit(event)} onChange={() => setErrorMessage('')}>
        <h2 id="workout-exercise-dialog-title">{headings[action.kind]}</h2>
        {action.kind !== 'add' && (
          <p id="workout-exercise-dialog-name" className="workout-exercise-note">{action.name}</p>
        )}
        {action.kind === 'add' && (
          <>
            {!catalog && !catalogError && <p className="workout-exercise-note" role="status">Загружаем каталог…</p>}
            {catalogError && (
              <div className="workout-message">
                <p className="workout-error" role="alert">{catalogError}</p>
                <button className="workout-button" type="button" onClick={onRetryCatalog}>Повторить</button>
              </div>
            )}
            {choices?.length === 0 && <p className="workout-exercise-note" role="status">В каталоге пока нет упражнений.</p>}
            {choices && choices.length > 0 && (
              <label>
                Упражнение из каталога
                <select className="workout-exercise-select" value={selectedId} disabled={isSaving}
                  onChange={(event) => setSelectedId(event.target.value)} required>
                  <option value="">Выберите упражнение</option>
                  {choices.map((exercise) => (
                    <option key={exercise.id} value={exercise.id}>{exercise.name} — {exerciseTypeLabels[exercise.type]}</option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        {action.kind !== 'delete' && fields.length > 0 && (
          <fieldset className="workout-parameter-fields" key={selectedId} disabled={isSaving}>
            {fields.map((field) => (
              <label key={field}>
                {parameterFields[field].label}
                <input type="number" name={field} min={1} max={parameterFields[field].max} step={1} required
                  defaultValue={entry?.[field] ?? undefined} />
              </label>
            ))}
          </fieldset>
        )}
        {errorMessage && <p className="workout-error" role="alert">{errorMessage}</p>}
        <div className="workout-actions">
          {action.kind === 'delete' && (
            <button className="workout-button" type="button" onClick={close} disabled={isSaving}>Отмена</button>
          )}
          <button className={`workout-button ${action.kind === 'delete' ? 'workout-danger' : 'workout-primary'}`}
            type="submit" disabled={isSaving || (action.kind === 'add' && !selected)}>
            {submitLabels[action.kind][isSaving ? 'pending' : 'idle']}
          </button>
          {action.kind !== 'delete' && (
            <button className="workout-button" type="button" onClick={close} disabled={isSaving}>Отмена</button>
          )}
        </div>
      </form>
    </dialog>
  )
}
