import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from './api'
import { readProfileData } from './profile-data'
import { SectionHeader } from './section-header'
import type { ProtectedRequest } from './session'
import { formatWorkoutDate, formatWorkoutScore, readWorkout, readWorkouts, workoutMutationError, workoutPath, workoutStatusLabels } from './workout-data'
import type { Workout } from './workout-data'
import { WorkoutBackLink, WorkoutDetail } from './workout-detail'
import './workouts.css'

type WorkoutsProps = {
  request: ProtectedRequest
  suspended: boolean
}

type LoadResult =
  | { status: 'list'; workouts: Workout[] }
  | { status: 'detail'; workout: Workout }
  | { status: 'error'; message: string; retryable: boolean }

export function WorkoutsPage(props: WorkoutsProps) {
  const { workoutId } = useParams()
  return <WorkoutScreen key={workoutId} workoutId={workoutId} {...props} />
}

function WorkoutScreen({ workoutId, request, suspended }: WorkoutsProps & { workoutId?: string }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LoadResult | null>(null)
  const loaded = result?.status === 'list' || result?.status === 'detail'

  useEffect(() => {
    if (suspended || loaded) return

    const controller = new AbortController()
    request(workoutId ? workoutPath(workoutId) : '/workouts', controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        setResult(workoutId
          ? { status: 'detail', workout: readWorkout(response) }
          : { status: 'list', workouts: readWorkouts(response) })
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        const status = error instanceof ApiError ? error.status : undefined
        setResult({ status: 'error', ...workoutLoadError(status, !!workoutId) })
      }
    })

    return () => controller.abort()
  }, [attempt, loaded, request, suspended, workoutId])

  if (result?.status === 'detail') {
    return <WorkoutDetail workout={result.workout} request={request} suspended={suspended}
      onSaved={(workout) => setResult({ status: 'detail', workout })} />
  }

  return (
    <div className="workouts">
      {workoutId && <WorkoutBackLink />}
      {workoutId ? (
        <SectionHeader title="Тренировка" />
      ) : (
        <SectionHeader title="Тренировки" description="Дневник тренировок" />
      )}
      {!result && (
        <p className="workout-panel workout-message" role="status">
          {workoutId ? 'Загружаем тренировку…' : 'Загружаем тренировки…'}
        </p>
      )}
      {result?.status === 'error' && (
        <div className="workout-panel workout-message">
          <p className="workout-error" role="alert">{result.message}</p>
          {result.retryable && (
            <button className="workout-button" type="button" onClick={() => {
              setResult(null)
              setAttempt((previous) => previous + 1)
            }}>Повторить</button>
          )}
        </div>
      )}
      {result?.status === 'list' && (
        <>
          <WorkoutCreate request={request} suspended={suspended} />
          <WorkoutList workouts={result.workouts} />
        </>
      )}
    </div>
  )
}

function WorkoutCreate({ request, suspended }: WorkoutsProps) {
  const navigate = useNavigate()
  const pendingRequest = useRef<AbortController | null>(null)
  const [phase, setPhase] = useState<'profile' | 'creating' | 'incomplete' | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => () => pendingRequest.current?.abort(), [])

  async function createWorkout() {
    if (suspended || pendingRequest.current) return

    const controller = new AbortController()
    const { signal } = controller
    pendingRequest.current = controller
    setErrorMessage('')
    setPhase('profile')

    let checkingProfile = true
    try {
      const profile = readProfileData(await request('/users/me', signal))
      signal.throwIfAborted()
      if (!profile.profile_completed) {
        setPhase('incomplete')
        return
      }
      checkingProfile = false
      setPhase('creating')
      const workout = readWorkout(await request('/workouts', signal, { method: 'POST' }))
      if (!signal.aborted) navigate(workoutPath(workout.id))
    } catch (error) {
      if (!signal.aborted) {
        setPhase(null)
        setErrorMessage(checkingProfile
          ? 'Не удалось проверить профиль. Попробуйте ещё раз.'
          : workoutMutationError(error, 'Не удалось создать тренировку. Попробуйте ещё раз.'))
      }
    } finally {
      pendingRequest.current = null
    }
  }

  const busy = phase === 'profile' || phase === 'creating'

  return (
    <div className="workout-create">
      <button className="workout-button workout-primary" type="button" disabled={suspended || busy}
        onClick={() => void createWorkout()}>
        {phase === 'profile' ? 'Проверяем профиль…' : phase === 'creating' ? 'Создаём…' : 'Создать тренировку'}
      </button>
      {phase === 'incomplete' && (
        <div className="workout-panel workout-message">
          <p role="status">Для создания тренировки заполните в профиле пол, дату рождения, рост и вес.</p>
          <Link className="workout-link" to="/profile">Перейти в профиль</Link>
        </div>
      )}
      {errorMessage && <p className="workout-error" role="alert">{errorMessage}</p>}
    </div>
  )
}

function WorkoutList({ workouts }: { workouts: Workout[] }) {
  if (workouts.length === 0) {
    return <p className="workout-panel workout-message" role="status">У вас пока нет тренировок.</p>
  }

  return (
    <ul className="workout-list" aria-label="Список тренировок">
      {workouts.map((workout) => (
        <li key={workout.id}>
          <Link className="workout-panel workout-preview" to={workoutPath(workout.id)}>
            <h2><time dateTime={workout.created_at}>{formatWorkoutDate.format(new Date(workout.created_at))}</time></h2>
            <span className="workout-arrow" aria-hidden="true">→</span>
            <div className="workout-preview-meta">
              <span className="workout-status" data-status={workout.status}>{workoutStatusLabels[workout.status]}</span>
              <span>Очки <strong>{formatWorkoutScore.format(workout.workout_score)}</strong></span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function workoutLoadError(status: number | undefined, detail: boolean) {
  if (detail && status === 404) return { message: 'Тренировка не найдена.', retryable: false }
  if (detail && status === 400) return { message: 'Некорректная ссылка на тренировку.', retryable: false }
  if (status === 503) return { message: 'Сервис тренировок временно недоступен.', retryable: true }
  return { message: detail ? 'Не удалось загрузить тренировку.' : 'Не удалось загрузить тренировки.', retryable: true }
}
