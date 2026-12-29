import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from './api'
import type { components } from './gateway-api'
import type { ProtectedRequest } from './session'
import { WorkoutActionMenu } from './workout-action-menu'
import { formatWorkoutScore, readWorkout, workoutMutationError, workoutPath, workoutStatusLabels } from './workout-data'
import type { Workout } from './workout-data'
import {
  readWorkoutExercise, readWorkoutExercises, workoutExerciseError, workoutExercisePath, workoutExercisesPath,
} from './workout-exercise-data'
import type { WorkoutExercise, WorkoutExercisesResult } from './workout-exercise-data'
import { WorkoutExercises } from './workout-exercises'
import { WorkoutIntensity } from './workout-intensity'

type WorkoutPatch = components['schemas']['workouts.PatchWorkoutRequest']

const formatDetailDate = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
})

type WorkoutChange =
  | { kind: 'status'; patch: { status: Exclude<WorkoutPatch['status'], 'planned' | null | undefined> } }
  | { kind: 'intensity'; patch: Required<Pick<WorkoutPatch, 'intensity'>> }
  | { kind: 'exercise'; entry: WorkoutExercise }

export function WorkoutBackLink() {
  return <Link className="workout-link" to="/workouts"><span aria-hidden="true">←</span> К списку тренировок</Link>
}

export function WorkoutDetail({ workout, request, suspended, onSaved }: {
  workout: Workout
  request: ProtectedRequest
  suspended: boolean
  onSaved: (workout: Workout) => void
}) {
  const [saving, setSaving] = useState(false)
  const [issue, setIssue] = useState<{ kind: WorkoutChange['kind']; message: string } | null>(null)
  const [refresh, setRefresh] = useState<{ kind: 'score' | 'workout'; phase: 'pending' | 'error' } | null>(null)
  const [exercises, setExercises] = useState<WorkoutExercisesResult>(null)
  const [exerciseAttempt, setExerciseAttempt] = useState(0)
  const title = useRef<HTMLHeadingElement>(null)
  const loadedExerciseAttempt = useRef<number | null>(null)
  const mutation = useRef<AbortController | null>(null)
  const entries = exercises && 'data' in exercises ? exercises.data : null
  const refreshing = refresh?.phase === 'pending'
  const blocked = suspended || saving || refreshing || refresh?.kind === 'workout'
  const detailPath = workoutPath(workout.id)
  const exercisesPath = workoutExercisesPath(workout.id)

  useEffect(() => () => mutation.current?.abort(), [])

  useEffect(() => {
    if (refresh?.phase !== 'pending' || suspended) return

    const controller = new AbortController()
    request(detailPath, controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        const latest = readWorkout(response)
        onSaved(latest)
        setRefresh(null)
      }
    }).catch(() => {
      if (!controller.signal.aborted) setRefresh({ kind: refresh.kind, phase: 'error' })
    })

    return () => controller.abort()
  }, [detailPath, onSaved, refresh, request, suspended])

  useEffect(() => {
    if (workout.is_deleted || suspended || loadedExerciseAttempt.current === exerciseAttempt) return

    const controller = new AbortController()
    request(exercisesPath, controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        const data = readWorkoutExercises(response)
        loadedExerciseAttempt.current = exerciseAttempt
        setExercises({ data })
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        setExercises({ error: workoutExerciseError(error, 'Не удалось загрузить упражнения тренировки.') })
      }
    })
    return () => controller.abort()
  }, [exerciseAttempt, exercisesPath, request, suspended, workout.is_deleted])

  function reloadExercises() {
    setExercises(null)
    setExerciseAttempt((previous) => previous + 1)
  }

  function reloadWorkoutAndExercises() {
    setRefresh({ kind: 'workout', phase: 'pending' })
    reloadExercises()
  }

  function onExerciseChanged(id: string, saved: WorkoutExercise | null) {
    setExercises((current) => {
      if (!current || !('data' in current)) return current
      if (!saved) return { data: current.data.filter((entry) => entry.id !== id) }
      if (!current.data.some((entry) => entry.id === id)) return { data: [...current.data, saved] }
      return { data: current.data.map((entry) => entry.id === id ? saved : entry) }
    })
    setRefresh({ kind: 'score', phase: 'pending' })
  }

  async function save(change: WorkoutChange) {
    if (blocked || mutation.current) return false

    const controller = new AbortController()
    const { signal } = controller
    mutation.current = controller
    setSaving(true)
    setIssue(null)

    try {
      if (change.kind === 'exercise') {
        const response = await request(workoutExercisePath(workout.id, change.entry.id), signal, {
          method: 'PATCH',
          json: { completed: !change.entry.completed } satisfies components['schemas']['workouts.PatchWorkoutExerciseRequest'],
        })
        if (!signal.aborted) onExerciseChanged(change.entry.id, readWorkoutExercise(response))
      } else {
        const response = await request(detailPath, signal, { method: 'PATCH', json: change.patch })
        if (!signal.aborted) {
          const saved = readWorkout(response)
          onSaved(saved)
          if (change.kind === 'status' && (saved.status === 'completed' || saved.status === 'cancelled')) {
            if (document.activeElement?.closest('.workout-lifecycle')) title.current?.focus()
            setExerciseAttempt((previous) => previous + 1)
          }
          setRefresh(null)
        }
      }
      return !signal.aborted
    } catch (error) {
      if (!signal.aborted) {
        const staleMessage = staleWorkoutMessage(error)
        if (staleMessage) reloadWorkoutAndExercises()
        const message = staleMessage ?? (change.kind === 'exercise'
          ? workoutExerciseError(error, 'Не удалось изменить отметку. Попробуйте ещё раз.')
          : workoutMutationError(error, 'Не удалось сохранить тренировку. Попробуйте ещё раз.'))
        setIssue({ kind: change.kind, message })
      }
      return false
    } finally {
      mutation.current = null
      if (!signal.aborted) setSaving(false)
    }
  }

  const planned = workout.status === 'planned'
  const active = !workout.is_deleted && (planned || workout.status === 'in_progress')
  const hasCompletedExercise = entries?.some((entry) => entry.completed) ?? false
  const needsCompletion = !planned && !hasCompletedExercise
  const lifecycleDisabled = blocked || needsCompletion
  return (
    <div className="workouts workout-detail">
      <div className="workout-toolbar">
        <WorkoutBackLink />
        {!workout.is_deleted && (
          <WorkoutManagement workout={workout} request={request} suspended={suspended} disabled={blocked}
            onCancelWorkout={active ? () => void save({ kind: 'status', patch: { status: 'cancelled' } }) : undefined} />
        )}
      </div>
      <header className="workout-detail-header" aria-label="Сведения о тренировке">
        <h1 ref={title} tabIndex={-1}>Тренировка</h1>
        <div className="workout-detail-meta">
          <time dateTime={workout.created_at}>{formatDetailDate.format(new Date(workout.created_at))}</time>
          <span className="workout-status workout-status-badge" data-status={workout.status} aria-live="polite">
            {workoutStatusLabels[workout.status]}
          </span>
        </div>
        <dl className="workout-panel workout-summary">
          <div>
            <dt>Очки за тренировку</dt>
            <dd aria-live="polite">
              {!refresh ? formatWorkoutScore.format(workout.workout_score) : refreshing ? 'Обновляем…' : 'Недоступны'}
            </dd>
          </div>
        </dl>
      </header>
      {workout.is_deleted && <p className="workout-panel workout-message" role="status">Тренировка удалена.</p>}
      {(issue?.kind === 'status' || (workout.is_deleted && issue?.kind === 'exercise')) &&
        <p className="workout-error" role="alert">{issue.message}</p>}
      {refresh?.phase === 'error' && (
        <div className="workout-panel workout-message">
          <p className="workout-error" role="alert">
            {refresh.kind === 'score' ? 'Не удалось обновить очки за тренировку.' : 'Не удалось обновить данные тренировки.'}
          </p>
          <button className="workout-button" type="button" disabled={suspended || saving}
            onClick={() => {
              if (refresh.kind === 'workout') reloadWorkoutAndExercises()
              else setRefresh({ kind: 'score', phase: 'pending' })
            }}>
            {refresh.kind === 'score' ? 'Повторить загрузку очков' : 'Обновить данные'}
          </button>
        </div>
      )}
      {!workout.is_deleted && (
        <WorkoutExercises workout={workout} result={exercises} request={request} suspended={suspended}
          disabled={blocked} mutationError={issue?.kind === 'exercise' ? issue.message : undefined}
          onRetry={reloadExercises} onCompletion={(entry) => void save({ kind: 'exercise', entry })}
          onEditConflict={() => {
            setIssue({
              kind: 'exercise',
              message: 'Упражнение изменилось во время сохранения. Проверьте актуальные параметры перед редактированием.',
            })
            reloadWorkoutAndExercises()
          }}
          onChanged={(id, saved) => {
            setIssue(null)
            onExerciseChanged(id, saved)
          }} />
      )}
      {active && (
        <div className="workout-lifecycle" role="group" aria-label="Действия с тренировкой">
          <button className="workout-button workout-primary" type="button" aria-disabled={lifecycleDisabled}
            aria-describedby={entries && needsCompletion ? 'workout-completion-hint' : undefined}
            onClick={() => {
              if (!lifecycleDisabled) void save({ kind: 'status', patch: { status: planned ? 'in_progress' : 'completed' } })
            }}>
            {planned ? 'Начать тренировку' : 'Завершить тренировку'}
          </button>
          {entries && needsCompletion && (
            <p id="workout-completion-hint" className="workout-exercise-note">Отметьте хотя бы одно упражнение, чтобы завершить тренировку.</p>
          )}
        </div>
      )}
      {!workout.is_deleted && workout.status === 'completed' && (
        <WorkoutIntensity intensity={workout.intensity} saving={saving} disabled={blocked}
          errorMessage={issue?.kind === 'intensity' ? issue.message : undefined}
          onChange={() => setIssue(null)}
          onSave={(intensity) => save({ kind: 'intensity', patch: { intensity } })} />
      )}
    </div>
  )
}

function staleWorkoutMessage(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return
  if (error.status === 409) return 'Тренировка изменилась во время сохранения. Проверьте актуальные данные и повторите действие.'
  if (error.status !== 400) return

  switch (error.message) {
    case 'invalid status transition': return 'Этот переход больше недоступен. Проверьте текущий статус тренировки.'
    case 'cannot complete workout with no completed exercises': return 'Чтобы завершить тренировку, отметьте хотя бы одно упражнение.'
    case 'can only mark exercise as completed when workout is in progress': return 'Отмечать упражнения можно только во время тренировки.'
    case 'cannot modify workout exercise in terminal status': return 'Эта тренировка уже закрыта для изменений состава.'
  }
}

function WorkoutManagement({ workout, request, suspended, disabled, onCancelWorkout }: {
  workout: Workout
  request: ProtectedRequest
  suspended: boolean
  disabled: boolean
  onCancelWorkout?: () => void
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
      <WorkoutActionMenu label="Меню тренировки" disabled={suspended || disabled}>
        {(close) => <>
          {onCancelWorkout && (
            <button className="workout-button" type="button" onClick={() => {
              close()
              onCancelWorkout()
            }}>Отменить тренировку</button>
          )}
          <button className="workout-button workout-danger" type="button" aria-haspopup="dialog" onClick={() => {
            close()
            setErrorMessage('')
            dialog.current?.showModal()
          }}>Удалить тренировку</button>
        </>}
      </WorkoutActionMenu>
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
