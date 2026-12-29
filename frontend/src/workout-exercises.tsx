import { useEffect, useMemo, useRef, useState } from 'react'
import { exercisePath, exerciseTypeLabels, readExercise, readExercises } from './exercise-data'
import type { Exercise } from './exercise-data'
import type { ProtectedRequest } from './session'
import { WorkoutActionMenu } from './workout-action-menu'
import type { Workout } from './workout-data'
import { WorkoutExerciseDialog } from './workout-exercise-dialog'
import type { ExerciseAction } from './workout-exercise-dialog'
import { fieldsByType } from './workout-exercise-data'
import type { ExerciseParameter, WorkoutExercise, WorkoutExercisesResult } from './workout-exercise-data'

type LoadResult<T> = { data: T } | { error: string } | null

const pluralRules = new Intl.PluralRules('ru-RU')
const parameterUnits: Record<ExerciseParameter, Partial<Record<Intl.LDMLPluralRule, string>>> = {
  weight: { other: 'кг' },
  sets: { one: 'подход', few: 'подхода', other: 'подходов' },
  reps: { one: 'повторение', few: 'повторения', other: 'повторений' },
  duration: { one: 'секунда', few: 'секунды', other: 'секунд' },
}

export function WorkoutExercises({
  workout, result, request, suspended, disabled, mutationError, onRetry, onCompletion, onChanged, onEditConflict,
}: {
  workout: Workout
  result: WorkoutExercisesResult
  request: ProtectedRequest
  suspended: boolean
  disabled: boolean
  mutationError?: string
  onRetry: () => void
  onCompletion: (entry: WorkoutExercise) => void
  onChanged: (id: string, saved: WorkoutExercise | null) => void
  onEditConflict: () => void
}) {
  const [catalog, setCatalog] = useState<LoadResult<Exercise[]>>(null)
  const [catalogAttempt, setCatalogAttempt] = useState(0)
  const [unlisted, setUnlisted] = useState<Map<string, Exercise | null>>(() => new Map())
  const [action, setAction] = useState<ExerciseAction | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const entries = result && 'data' in result ? result.data : null
  const catalogEntries = catalog && 'data' in catalog ? catalog.data : null
  const canModify = workout.status === 'planned' || workout.status === 'in_progress'
  const actionsDisabled = disabled || suspended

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

  return (
    <section className="workout-exercises" aria-labelledby="workout-exercises-title">
      <div className="workout-toolbar workout-exercise-heading">
        <h2 ref={heading} id="workout-exercises-title" tabIndex={-1}>Упражнения</h2>
        {canModify && entries && (
          <button className="workout-button workout-outline" type="button" aria-haspopup="dialog"
            aria-label="Добавить упражнение" disabled={actionsDisabled} onClick={() => setAction({ kind: 'add' })}>
            <span aria-hidden="true">+</span> Добавить
          </button>
        )}
      </div>
      {!result && <p className="workout-panel workout-message" role="status">Загружаем упражнения…</p>}
      {result && 'error' in result && (
        <div className="workout-panel workout-message">
          <p className="workout-error" role="alert">{result.error}</p>
          <button className="workout-button" type="button" onClick={onRetry}>Повторить</button>
        </div>
      )}
      {mutationError && <p className="workout-error" role="alert">{mutationError}</p>}
      {entries?.length === 0 && <p className="workout-panel workout-message" role="status">В тренировке пока нет упражнений.</p>}
      {entries && entries.length > 0 && (
        <ul className="workout-exercise-list" aria-label="Список упражнений тренировки">
          {entries.map((entry) => {
            const exercise = catalogById.get(entry.exercise_id) ?? unlisted.get(entry.exercise_id)
            const name = exercise?.name ?? exerciseTypeLabels[entry.type]
            const canMark = canModify && (workout.status === 'in_progress' || entry.completed)
            return (
              <li key={entry.id} className="workout-panel workout-exercise">
                <div className="workout-exercise-description">
                  <h3>{name}</h3>
                  <p className="workout-exercise-values">
                    {fieldsByType[entry.type].map((field, index) => {
                      const value = entry[field]!
                      const units = parameterUnits[field]
                      return <span key={field}>
                        {index > 0 && <span aria-hidden="true"> · </span>}
                        <span>{value}</span>{' '}{units[pluralRules.select(value)] ?? units.other}
                      </span>
                    })}
                  </p>
                  {exercise?.is_deleted && <p className="workout-exercise-note">Удалено из каталога</p>}
                </div>
                <div className="workout-exercise-actions">
                  {canMark && (
                    <button className={`workout-button workout-outline${entry.completed ? ' workout-marked' : ''}`}
                      type="button" aria-disabled={actionsDisabled}
                      aria-label={entry.completed ? 'Снять отметку' : undefined}
                      title={entry.completed ? 'Снять отметку' : undefined}
                      onClick={() => {
                        if (!actionsDisabled) onCompletion(entry)
                      }}>
                      {entry.completed ? <><span aria-hidden="true">✓ </span>Выполнено</> : 'Отметить выполнение'}
                    </button>
                  )}
                  {!canModify && (
                    <p className="workout-exercise-status" data-completed={entry.completed}>{entry.completed ? 'Выполнено' : 'Не выполнено'}</p>
                  )}
                  {canModify && (
                    <WorkoutActionMenu label={`Меню упражнения «${name}»`} disabled={actionsDisabled}>
                      {(close) => <>
                        <button className="workout-button" type="button" aria-haspopup="dialog" onClick={() => {
                          close()
                          setAction({ kind: 'edit', entry, name })
                        }}>Изменить</button>
                        <button className="workout-button workout-danger" type="button" aria-haspopup="dialog" onClick={() => {
                          close()
                          setAction({ kind: 'delete', entry, name })
                        }}>Удалить</button>
                      </>}
                    </WorkoutActionMenu>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {canModify && action && (
        <WorkoutExerciseDialog workoutId={workout.id} action={action} catalog={catalogEntries} catalogError={catalog && 'error' in catalog ? catalog.error : null}
          request={request} suspended={suspended} onRetryCatalog={retryCatalog} onClose={() => setAction(null)}
          onEditConflict={() => {
            heading.current?.focus()
            onEditConflict()
          }}
          onChanged={(saved) => {
            heading.current?.focus()
            if (saved) onChanged(saved.id, saved)
            else if (action.kind === 'delete') onChanged(action.entry.id, null)
          }} />
      )}
    </section>
  )
}
