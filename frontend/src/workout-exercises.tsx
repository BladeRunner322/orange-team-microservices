import { useEffect, useMemo, useState } from 'react'
import { exercisePath, exerciseTypeLabels, readExercise, readExercises } from './exercise-data'
import type { Exercise } from './exercise-data'
import type { ProtectedRequest } from './session'
import type { Workout } from './workout-data'
import { WorkoutExerciseDialog } from './workout-exercise-dialog'
import type { ExerciseAction } from './workout-exercise-dialog'
import { fieldsByType, parameterFields, readWorkoutExercises, workoutExerciseError, workoutExercisesPath } from './workout-exercise-data'
import type { WorkoutExercise } from './workout-exercise-data'

type LoadResult<T> = { data: T } | { error: string } | null

export function WorkoutExercises({ workout, request, suspended, disabled, onChanged }: {
  workout: Workout
  request: ProtectedRequest
  suspended: boolean
  disabled: boolean
  onChanged: () => void
}) {
  const [result, setResult] = useState<LoadResult<WorkoutExercise[]>>(null)
  const [attempt, setAttempt] = useState(0)
  const [catalog, setCatalog] = useState<LoadResult<Exercise[]>>(null)
  const [catalogAttempt, setCatalogAttempt] = useState(0)
  const [unlisted, setUnlisted] = useState<Map<string, Exercise | null>>(() => new Map())
  const [action, setAction] = useState<ExerciseAction | null>(null)
  const entries = result && 'data' in result ? result.data : null
  const catalogEntries = catalog && 'data' in catalog ? catalog.data : null
  const path = workoutExercisesPath(workout.id)
  const canModify = workout.status === 'planned' || workout.status === 'in_progress'

  useEffect(() => {
    if (suspended || entries) return

    const controller = new AbortController()
    request(path, controller.signal).then((response) => {
      if (!controller.signal.aborted) setResult({ data: readWorkoutExercises(response) })
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setResult({ error: workoutExerciseError(error, 'Не удалось загрузить упражнения тренировки.') })
    })
    return () => controller.abort()
  }, [attempt, entries, path, request, suspended])

  useEffect(() => {
    if (suspended || catalogEntries) return

    const controller = new AbortController()
    request('/exercises', controller.signal).then((response) => {
      if (!controller.signal.aborted) setCatalog({ data: readExercises(response) })
    }).catch(() => {
      if (!controller.signal.aborted) setCatalog({ error: 'Не удалось загрузить каталог упражнений.' })
    })
    return () => controller.abort()
  }, [catalogAttempt, catalogEntries, request, suspended])

  const catalogById = useMemo(() => new Map(catalogEntries?.map((exercise) => [exercise.id, exercise])), [catalogEntries])

  useEffect(() => {
    if (suspended || !catalogEntries || !entries) return

    // Удалённые упражнения доступны по ID, но отсутствуют в общем каталоге.
    const missingIds = [...new Set(entries.map((entry) => entry.exercise_id))]
      .filter((id) => !catalogById.has(id) && !unlisted.has(id))
    if (missingIds.length === 0) return

    const controller = new AbortController()
    const { signal } = controller
    void Promise.all(missingIds.map(async (id): Promise<[string, Exercise | null]> => {
      try {
        return [id, readExercise(await request(exercisePath(id), signal))]
      } catch {
        return [id, null]
      }
    })).then((resolved) => {
      if (!signal.aborted) setUnlisted((previous) => new Map([...previous, ...resolved]))
    })
    return () => controller.abort()
  }, [catalogById, catalogEntries, entries, request, suspended, unlisted])

  function retryCatalog() {
    setCatalog(null)
    setCatalogAttempt((previous) => previous + 1)
  }

  function onExerciseChanged(change: ExerciseAction, saved: WorkoutExercise | null) {
    setResult((current) => {
      if (!current || !('data' in current)) return current
      if (change.kind === 'delete') return { data: current.data.filter((entry) => entry.id !== change.entry.id) }
      if (!saved) return current
      return {
        data: change.kind === 'add'
          ? [...current.data, saved]
          : current.data.map((entry) => entry.id === saved.id ? saved : entry),
      }
    })
    onChanged()
  }

  return (
    <section className="workout-exercises" aria-labelledby="workout-exercises-title">
      <div className="workout-toolbar">
        <h2 id="workout-exercises-title">Упражнения тренировки</h2>
        {canModify && entries && (
          <button className="workout-button workout-primary" type="button" aria-haspopup="dialog"
            disabled={disabled || suspended} onClick={() => setAction({ kind: 'add' })}>
            Добавить упражнение
          </button>
        )}
      </div>
      {!result && <p className="workout-panel workout-message" role="status">Загружаем упражнения…</p>}
      {result && 'error' in result && (
        <div className="workout-panel workout-message">
          <p className="workout-error" role="alert">{result.error}</p>
          <button className="workout-button" type="button" onClick={() => {
            setResult(null)
            setAttempt((previous) => previous + 1)
          }}>Повторить</button>
        </div>
      )}
      {entries?.length === 0 && <p className="workout-panel workout-message" role="status">В тренировке пока нет упражнений.</p>}
      {entries && entries.length > 0 && (
        <ul className="workout-exercise-list" aria-label="Список упражнений тренировки">
          {entries.map((entry) => {
            const exercise = catalogById.get(entry.exercise_id) ?? unlisted.get(entry.exercise_id)
            const name = exercise?.name ?? exerciseTypeLabels[entry.type]
            return (
              <li key={entry.id} className="workout-panel workout-exercise">
                <h3>{name}</h3>
                <p className="workout-exercise-status" data-completed={entry.completed}>{entry.completed ? 'Выполнено' : 'Не выполнено'}</p>
                {exercise?.is_deleted && <p className="workout-exercise-note">Удалено из каталога</p>}
                <dl className="workout-exercise-values">
                  {fieldsByType[entry.type].map((field) => (
                    <div key={field}>
                      <dt>{parameterFields[field].label}</dt>
                      <dd>{entry[field]}</dd>
                    </div>
                  ))}
                </dl>
                {canModify && (
                  <div className="workout-actions">
                    <button className="workout-button" type="button" aria-haspopup="dialog" disabled={disabled || suspended}
                      onClick={() => setAction({ kind: 'edit', entry, name })}>Изменить</button>
                    <button className="workout-button workout-danger" type="button" aria-haspopup="dialog" disabled={disabled || suspended}
                      onClick={() => setAction({ kind: 'delete', entry, name })}>Удалить</button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {action && (
        <WorkoutExerciseDialog workoutId={workout.id} action={action} catalog={catalogEntries} catalogError={catalog && 'error' in catalog ? catalog.error : null}
          request={request} suspended={suspended} onRetryCatalog={retryCatalog} onClose={() => setAction(null)}
          onChanged={(saved) => onExerciseChanged(action, saved)} />
      )}
    </section>
  )
}
