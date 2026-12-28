import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { exerciseMutationError, exercisePath, exerciseTypeLabels, maxExerciseDifficulty, readExercise } from './exercise-data'
import type { Exercise } from './exercise-data'
import type { components } from './gateway-api'
import type { ProtectedRequest } from './session'

const difficultyOptions = Array.from({ length: maxExerciseDifficulty }, (_, index) => index + 1)

export function ExerciseEditor({ exercise, request, onCancel, onSaved }: {
  exercise?: Exercise
  request: ProtectedRequest
  onCancel: () => void
  onSaved: (exercise: Exercise) => void
}) {
  const [name, setName] = useState(exercise?.name ?? '')
  const [description, setDescription] = useState(exercise?.description ?? '')
  const [difficulty, setDifficulty] = useState(exercise?.difficulty ?? 5)
  const [type, setType] = useState<Exercise['type']>(exercise?.type ?? 'weight')
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const nameInput = useRef<HTMLInputElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)

  useEffect(() => {
    nameInput.current?.focus()
    return () => pendingRequest.current?.abort()
  }, [])

  const title = exercise ? 'Редактировать упражнение' : 'Новое упражнение'
  const data = { name: name.trim(), description: description.trim(), difficulty }
  const patch: components['schemas']['exercises.PatchExerciseRequest'] = {}
  if (exercise) {
    if (data.name !== exercise.name) patch.name = data.name
    if (data.description !== exercise.description) patch.description = data.description
    if (data.difficulty !== exercise.difficulty) patch.difficulty = data.difficulty
  }
  const canSave = !exercise || Object.keys(patch).length > 0

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pendingRequest.current || !canSave) return

    if (data.name.length < 3) {
      setErrorMessage('Введите название от 3 до 100 символов.')
      nameInput.current?.focus()
      return
    }
    if (!data.description) {
      setErrorMessage('Введите описание упражнения.')
      return
    }

    const controller = new AbortController()
    pendingRequest.current = controller
    setErrorMessage('')
    setIsSaving(true)

    try {
      const response = exercise
        ? await request(exercisePath(exercise.id), controller.signal, { method: 'PATCH', json: patch })
        : await request('/exercises', controller.signal, {
          method: 'POST', json: { ...data, type } satisfies components['schemas']['exercises.CreateExerciseRequest'],
        })
      if (!controller.signal.aborted) {
        onSaved(readExercise(response))
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setErrorMessage(exerciseMutationError(error, 'Не удалось сохранить упражнение. Попробуйте ещё раз.'))
      }
    } finally {
      pendingRequest.current = null
      if (!controller.signal.aborted) setIsSaving(false)
    }
  }

  return (
    <form className="exercise-panel exercise-editor" aria-labelledby="exercise-editor-title" onSubmit={submit}
      onChange={() => setErrorMessage('')}>
      <h2 id="exercise-editor-title">{title}</h2>
      <fieldset disabled={isSaving}>
        <div className="exercise-field exercise-field-wide">
          <label htmlFor="exercise-name">Название</label>
          <input id="exercise-name" ref={nameInput} value={name} onChange={(event) => setName(event.target.value)}
            required maxLength={100} />
        </div>
        <div className="exercise-field exercise-field-wide">
          <label htmlFor="exercise-description">Описание</label>
          <textarea id="exercise-description" rows={3} value={description}
            onChange={(event) => setDescription(event.target.value)} required maxLength={1000} />
        </div>
        <div className="exercise-field">
          {exercise ? (
            <>
              <span>Тип упражнения</span>
              <span className="exercise-type">{exerciseTypeLabels[type]}</span>
            </>
          ) : (
            <>
              <label htmlFor="exercise-type">Тип упражнения</label>
              <select id="exercise-type" value={type} onChange={(event) => setType(event.target.value as Exercise['type'])}>
                <option value="weight">{exerciseTypeLabels.weight}</option>
                <option value="duration">{exerciseTypeLabels.duration}</option>
              </select>
            </>
          )}
        </div>
        <div className="exercise-field">
          <label htmlFor="exercise-difficulty">Сложность</label>
          <select id="exercise-difficulty" value={difficulty} onChange={(event) => setDifficulty(Number(event.target.value))}>
            {difficultyOptions.map((option) => <option key={option} value={option}>{option} из {maxExerciseDifficulty}</option>)}
          </select>
        </div>
      </fieldset>
      {errorMessage && <p className="exercise-action-error" role="alert">{errorMessage}</p>}
      <div className="exercise-actions">
        <button className="exercise-button exercise-primary" type="submit" disabled={isSaving || !canSave}>
          {isSaving ? 'Сохраняем…' : exercise ? 'Сохранить' : 'Создать'}
        </button>
        <button className="exercise-button" type="button" onClick={onCancel} disabled={isSaving}>Отмена</button>
      </div>
    </form>
  )
}
