import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from './api'
import { exercisePath, exerciseTypeLabels, maxExerciseDifficulty, readExercise, readExercises } from './exercise-data'
import type { Exercise } from './exercise-data'
import { ExerciseDelete } from './exercise-delete'
import { ExerciseEditor } from './exercise-editor'
import { SectionHeader } from './section-header'
import type { ProtectedRequest } from './session'
import './exercises.css'

type ExercisesProps = {
  request: ProtectedRequest
  suspended: boolean
  isAdmin: boolean
}

type ExerciseResult =
  | { status: 'list'; exercises: Exercise[] }
  | { status: 'detail'; exercise: Exercise }
  | { status: 'error'; message: string; retryable: boolean }

export function ExercisesPage(props: ExercisesProps) {
  const { exerciseId } = useParams()

  return <ExerciseScreen key={exerciseId ?? ''} exerciseId={exerciseId} {...props} />
}

function ExerciseScreen({ exerciseId, request, suspended, isAdmin }: ExercisesProps & { exerciseId?: string }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<ExerciseResult | null>(null)
  const [editing, setEditing] = useState(false)
  const editorButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  const navigate = useNavigate()
  const exercise = result?.status === 'detail' ? result.exercise : undefined
  const loaded = result?.status === 'list' || result?.status === 'detail'
  const canManage = isAdmin && (result?.status === 'list' || exercise?.is_deleted === false)

  useEffect(() => {
    if (suspended || loaded) return

    const controller = new AbortController()
    const path = exerciseId ? exercisePath(exerciseId) : '/exercises'

    request(path, controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        setResult(exerciseId
          ? { status: 'detail', exercise: readExercise(response) }
          : { status: 'list', exercises: readExercises(response) })
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        const status = error instanceof ApiError ? error.status : undefined
        setResult({ status: 'error', ...exerciseLoadError(status, !!exerciseId) })
      }
    })

    return () => controller.abort()
  }, [attempt, exerciseId, loaded, request, suspended])

  useEffect(() => {
    if (!isAdmin) setEditing(false)
  }, [isAdmin])

  useEffect(() => {
    if (!editing && wasEditing.current) editorButton.current?.focus()
    wasEditing.current = editing
  }, [editing])

  function retry() {
    setResult(null)
    setAttempt((previous) => previous + 1)
  }

  function onSaved(saved: Exercise) {
    setEditing(false)
    if (exerciseId) {
      setResult({ status: 'detail', exercise: saved })
    } else {
      navigate(exercisePath(saved.id))
    }
  }

  return (
    <div className="exercises">
      {exerciseId && (
        <Link className="exercise-back" to="/exercises">
          <span aria-hidden="true">←</span> К списку упражнений
        </Link>
      )}
      {exerciseId ? (
        <SectionHeader title={exercise?.name ?? 'Упражнение'} />
      ) : (
        <SectionHeader title="Упражнения" description="Каталог упражнений для тренировок" />
      )}
      {canManage && (editing ? (
        <ExerciseEditor exercise={exercise} request={request} onCancel={() => setEditing(false)} onSaved={onSaved} />
      ) : (
        <div className="exercise-actions exercise-toolbar">
          <button ref={editorButton} className="exercise-button exercise-primary" type="button" onClick={() => setEditing(true)}>
            {exercise ? 'Редактировать' : 'Создать упражнение'}
          </button>
          {exercise && <ExerciseDelete exercise={exercise} request={request} suspended={suspended}
            onDeleted={() => navigate('/exercises', { replace: true })} />}
        </div>
      ))}
      {!result && (
        <p className="exercise-panel exercise-message" role="status">
          {exerciseId ? 'Загружаем упражнение…' : 'Загружаем каталог…'}
        </p>
      )}
      {result?.status === 'error' && (
        <div className="exercise-panel exercise-message">
          <p role="alert">{result.message}</p>
          {result.retryable && <button className="exercise-retry" type="button" onClick={retry}>Повторить</button>}
        </div>
      )}
      {result?.status === 'list' && <ExerciseList exercises={result.exercises} />}
      {exercise && !editing && <ExerciseDetails exercise={exercise} />}
    </div>
  )
}

function exerciseLoadError(status: number | undefined, detail: boolean) {
  if (detail && status === 404) {
    return { message: 'Упражнение не найдено.', retryable: false }
  }
  if (detail && status === 400) {
    return { message: 'Некорректная ссылка на упражнение.', retryable: false }
  }
  if (status === 503) {
    return { message: 'Каталог упражнений временно недоступен.', retryable: true }
  }
  return {
    message: detail ? 'Не удалось загрузить упражнение.' : 'Не удалось загрузить каталог упражнений.',
    retryable: true,
  }
}

function ExerciseList({ exercises }: { exercises: Exercise[] }) {
  if (exercises.length === 0) {
    return <p className="exercise-panel exercise-message" role="status">В каталоге пока нет упражнений.</p>
  }

  return (
    <ul className="exercise-list" aria-label="Каталог упражнений">
      {exercises.map((exercise) => (
        <li key={exercise.id}>
          <Link
            className="exercise-panel exercise-preview"
            to={exercisePath(exercise.id)}
            aria-labelledby={`exercise-${exercise.id}`}
          >
            <span className="exercise-type">{exerciseTypeLabels[exercise.type]}</span>
            <h2 id={`exercise-${exercise.id}`}>{exercise.name}</h2>
            <p className="exercise-summary">{exercise.description}</p>
            <span className="exercise-difficulty">Сложность <strong>{exercise.difficulty} из {maxExerciseDifficulty}</strong></span>
            <span className="exercise-arrow" aria-hidden="true">→</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function ExerciseDetails({ exercise }: { exercise: Exercise }) {
  return (
    <div className="exercise-details">
      {exercise.is_deleted && (
        <p className="exercise-panel exercise-message" role="status">Упражнение удалено из каталога.</p>
      )}
      <section className="exercise-panel exercise-description" aria-labelledby="exercise-description-title">
        <h2 id="exercise-description-title">Описание</h2>
        <p>{exercise.description}</p>
      </section>
      <dl className="exercise-panel exercise-facts">
        <div>
          <dt>Тип упражнения</dt>
          <dd><span className="exercise-type">{exerciseTypeLabels[exercise.type]}</span></dd>
        </div>
        <div>
          <dt>Сложность</dt>
          <dd className="exercise-fact-difficulty">
            <strong>{exercise.difficulty}</strong> из {maxExerciseDifficulty}
            <span className="exercise-meter" aria-hidden="true">
              <span style={{ width: `${exercise.difficulty / maxExerciseDifficulty * 100}%` }} />
            </span>
          </dd>
        </div>
      </dl>
    </div>
  )
}
