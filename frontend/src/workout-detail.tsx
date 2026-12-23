import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { SectionHeader } from './section-header'
import type { ProtectedRequest } from './session'
import { formatWorkoutDate, formatWorkoutScore, readWorkout, workoutMutationError, workoutPath, workoutStatusLabels } from './workout-data'
import type { Workout } from './workout-data'
import { WorkoutExercises } from './workout-exercises'

export function WorkoutBackLink() {
  return <Link className="workout-link" to="/workouts"><span aria-hidden="true">←</span> К списку тренировок</Link>
}

export function WorkoutDetail({ workout, request, suspended, onSaved }: {
  workout: Workout
  request: ProtectedRequest
  suspended: boolean
  onSaved: (workout: Workout) => void
}) {
  const [editing, setEditing] = useState(false)
  const [refresh, setRefresh] = useState<'idle' | 'pending' | 'error'>('idle')
  const editorButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  const refreshing = refresh === 'pending'

  useEffect(() => {
    if (!editing && wasEditing.current) editorButton.current?.focus()
    wasEditing.current = editing
  }, [editing])

  useEffect(() => {
    if (!refreshing || suspended) return

    const controller = new AbortController()
    request(workoutPath(workout.id), controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        onSaved(readWorkout(response))
        setRefresh('idle')
      }
    }).catch(() => {
      if (!controller.signal.aborted) setRefresh('error')
    })

    return () => controller.abort()
  }, [onSaved, refreshing, request, suspended, workout.id])

  const date = formatWorkoutDate.format(new Date(workout.created_at))
  return (
    <div className="workouts workout-detail">
      <div className="workout-toolbar">
        <WorkoutBackLink />
        {!workout.is_deleted && !editing && (
          <div className="workout-actions">
            <button ref={editorButton} className="workout-button workout-primary" type="button" disabled={suspended || refreshing}
              onClick={() => setEditing(true)}>Редактировать</button>
            <WorkoutDelete workout={workout} request={request} suspended={suspended} disabled={refreshing} />
          </div>
        )}
      </div>
      <SectionHeader title="Тренировка" description={`Создана ${date}`} />
      {workout.is_deleted && <p className="workout-panel workout-message" role="status">Тренировка удалена.</p>}
      {editing && (
        <WorkoutEditor workout={workout} request={request} suspended={suspended}
          onCancel={() => setEditing(false)}
          onSaved={(saved) => {
            onSaved(saved)
            setRefresh('idle')
            setEditing(false)
          }} />
      )}
      <dl className="workout-summary" aria-label="Сведения о тренировке">
        <div className="workout-panel">
          <dt>Статус</dt>
          <dd className="workout-status" data-status={workout.status}>{workoutStatusLabels[workout.status]}</dd>
        </div>
        <div className="workout-panel">
          <dt>Интенсивность</dt>
          <dd>{workout.intensity === null ? 'Не задана' : `${workout.intensity} / 10`}</dd>
        </div>
        <div className="workout-panel">
          <dt>Очки за тренировку</dt>
          <dd aria-live="polite">
            {refresh === 'idle' ? formatWorkoutScore.format(workout.workout_score) : refreshing ? 'Обновляем…' : 'Недоступны'}
          </dd>
        </div>
      </dl>
      {refresh === 'error' && (
        <div className="workout-panel workout-message">
          <p className="workout-error" role="alert">Не удалось обновить очки за тренировку.</p>
          <button className="workout-button" type="button" disabled={suspended || editing}
            onClick={() => setRefresh('pending')}>Повторить загрузку очков</button>
        </div>
      )}
      {!workout.is_deleted && (
        <WorkoutExercises workout={workout} request={request} suspended={suspended} disabled={editing || refreshing}
          onChanged={() => setRefresh('pending')} />
      )}
    </div>
  )
}

const intensities = Array.from({ length: 10 }, (_, index) => index + 1)

function WorkoutEditor({ workout, request, suspended, onCancel, onSaved }: {
  workout: Workout
  request: ProtectedRequest
  suspended: boolean
  onCancel: () => void
  onSaved: (workout: Workout) => void
}) {
  const [intensity, setIntensity] = useState(workout.intensity)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const intensityInput = useRef<HTMLSelectElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)
  const changed = intensity !== workout.intensity

  useEffect(() => {
    intensityInput.current?.focus()
    return () => pendingRequest.current?.abort()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (suspended || pendingRequest.current || !changed) return

    const controller = new AbortController()
    const { signal } = controller
    pendingRequest.current = controller
    setErrorMessage('')
    setIsSaving(true)

    try {
      const saved = readWorkout(await request(workoutPath(workout.id), signal, { method: 'PATCH', json: { intensity } }))
      if (!signal.aborted) onSaved(saved)
    } catch (error) {
      if (!signal.aborted) {
        setErrorMessage(workoutMutationError(error, 'Не удалось сохранить тренировку. Попробуйте ещё раз.'))
      }
    } finally {
      pendingRequest.current = null
      if (!signal.aborted) setIsSaving(false)
    }
  }

  return (
    <form className="workout-panel workout-editor" aria-labelledby="workout-editor-title" onSubmit={submit}>
      <h2 id="workout-editor-title">Редактировать тренировку</h2>
      <label>
        Интенсивность
        <select ref={intensityInput} value={intensity ?? ''} disabled={suspended || isSaving} onChange={(event) => {
          setIntensity(event.target.value === '' ? null : Number(event.target.value))
          setErrorMessage('')
        }}>
          <option value="">Не задана</option>
          {intensities.map((value) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      {errorMessage && <p className="workout-error" role="alert">{errorMessage}</p>}
      <div className="workout-actions">
        <button className="workout-button workout-primary" type="submit" disabled={suspended || isSaving || !changed}>
          {isSaving ? 'Сохраняем…' : 'Сохранить'}
        </button>
        <button className="workout-button" type="button" onClick={onCancel} disabled={isSaving}>Отмена</button>
      </div>
    </form>
  )
}

function WorkoutDelete({ workout, request, suspended, disabled }: {
  workout: Workout
  request: ProtectedRequest
  suspended: boolean
  disabled: boolean
}) {
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => () => pendingRequest.current?.abort(), [])
  useEffect(() => {
    if (suspended) dialog.current?.close()
  }, [suspended])

  async function confirmDelete() {
    if (suspended || pendingRequest.current) return

    const controller = new AbortController()
    const { signal } = controller
    pendingRequest.current = controller
    setErrorMessage('')
    setIsDeleting(true)

    try {
      await request(workoutPath(workout.id), signal, { method: 'DELETE' })
      if (!signal.aborted) {
        dialog.current?.close()
        navigate('/workouts', { replace: true })
      }
    } catch (error) {
      if (!signal.aborted) {
        setErrorMessage(workoutMutationError(error, 'Не удалось удалить тренировку. Попробуйте ещё раз.'))
      }
    } finally {
      pendingRequest.current = null
      if (!signal.aborted) setIsDeleting(false)
    }
  }

  return (
    <>
      <button className="workout-button workout-danger" type="button" aria-haspopup="dialog" disabled={suspended || disabled}
        onClick={() => {
          setErrorMessage('')
          dialog.current?.showModal()
        }}>Удалить тренировку</button>
      <dialog ref={dialog} className="workout-panel workout-dialog" aria-labelledby="workout-delete-title"
        aria-describedby="workout-delete-description" onCancel={(event) => {
          if (pendingRequest.current) event.preventDefault()
        }}>
        <h2 id="workout-delete-title">Удалить тренировку?</h2>
        <p id="workout-delete-description">
          {workout.status === 'completed'
            ? 'Тренировка исчезнет из списка, а её очки перестанут учитываться в профиле.'
            : 'Тренировка исчезнет из списка.'}
        </p>
        {errorMessage && <p className="workout-error" role="alert">{errorMessage}</p>}
        <div className="workout-actions">
          <button className="workout-button" type="button" onClick={() => dialog.current?.close()} disabled={isDeleting}>
            Отмена
          </button>
          <button className="workout-button workout-danger" type="button" onClick={() => void confirmDelete()} disabled={isDeleting}>
            {isDeleting ? 'Удаляем…' : 'Удалить'}
          </button>
        </div>
      </dialog>
    </>
  )
}
