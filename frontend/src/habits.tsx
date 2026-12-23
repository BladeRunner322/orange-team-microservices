import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from './api'
import { habitPath, readHabit, readHabits } from './habit-data'
import type { Habit } from './habit-data'
import { HabitDelete } from './habit-delete'
import { HabitEditor } from './habit-editor'
import { SectionHeader } from './section-header'
import type { ProtectedRequest } from './session'
import './habits.css'

type HabitsProps = {
  request: ProtectedRequest
  suspended: boolean
}

type LoadResult =
  | { status: 'list'; habits: Habit[] }
  | { status: 'detail'; habit: Habit }
  | { status: 'error'; message: string; retryable: boolean }

export function HabitsPage(props: HabitsProps) {
  const { habitId } = useParams()

  return <HabitScreen key={habitId ?? ''} habitId={habitId} {...props} />
}

function HabitScreen({ habitId, request, suspended }: HabitsProps & { habitId?: string }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LoadResult | null>(null)
  const [editing, setEditing] = useState(false)
  const editorButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  const navigate = useNavigate()
  const habit = result?.status === 'detail' ? result.habit : undefined
  const loaded = result?.status === 'list' || result?.status === 'detail'
  const canManage = loaded && !habit?.is_deleted

  useEffect(() => {
    if (suspended || loaded) return

    const controller = new AbortController()
    request(habitId ? habitPath(habitId) : '/habits', controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        setResult(habitId
          ? { status: 'detail', habit: readHabit(response) }
          : { status: 'list', habits: readHabits(response) })
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        const status = error instanceof ApiError ? error.status : undefined
        setResult({ status: 'error', ...habitLoadError(status, !!habitId) })
      }
    })

    return () => controller.abort()
  }, [attempt, habitId, loaded, request, suspended])

  useEffect(() => {
    if (!editing && wasEditing.current) editorButton.current?.focus()
    wasEditing.current = editing
  }, [editing])

  function retry() {
    setResult(null)
    setAttempt((previous) => previous + 1)
  }

  function onSaved(saved: Habit) {
    if (habitId) {
      setEditing(false)
      setResult({ status: 'detail', habit: saved })
    } else {
      navigate(habitPath(saved.id))
    }
  }

  return (
    <div className="habits">
      {habitId && (
        <Link className="habit-button habit-back" to="/habits">
          <span aria-hidden="true">←</span> К списку привычек
        </Link>
      )}
      <SectionHeader title={habitId ? habit?.name ?? 'Привычка' : 'Привычки'} />
      {!result && (
        <p className="habit-panel habit-message" role="status">
          {habitId ? 'Загружаем привычку…' : 'Загружаем привычки…'}
        </p>
      )}
      {result?.status === 'error' && (
        <div className="habit-panel habit-message">
          <p className="habit-error" role="alert">{result.message}</p>
          {result.retryable && <button className="habit-button" type="button" onClick={retry}>Повторить</button>}
        </div>
      )}
      {canManage && (editing ? (
        <HabitEditor habit={habit} request={request} onCancel={() => setEditing(false)} onSaved={onSaved} />
      ) : (
        <div className="habit-actions habit-toolbar">
          <button ref={editorButton} className="habit-button habit-primary" type="button" onClick={() => setEditing(true)}>
            {habit ? 'Редактировать' : 'Создать привычку'}
          </button>
          {habit && <HabitDelete habit={habit} request={request} suspended={suspended}
            onDeleted={() => navigate('/habits', { replace: true })} />}
        </div>
      ))}
      {result?.status === 'list' && <HabitList habits={result.habits} />}
      {habit && !editing && (
        <>
          {habit.is_deleted && <p className="habit-panel habit-message" role="status">Привычка удалена.</p>}
          <section className="habit-panel habit-description" aria-labelledby="habit-description-title">
            <h2 id="habit-description-title">Описание</h2>
            <p>{habit.description || 'Описание не добавлено.'}</p>
          </section>
        </>
      )}
    </div>
  )
}

function habitLoadError(status: number | undefined, detail: boolean) {
  if (detail && status === 404) return { message: 'Привычка не найдена.', retryable: false }
  if (detail && status === 400) return { message: 'Некорректная ссылка на привычку.', retryable: false }
  if (status === 503) return { message: 'Сервис привычек временно недоступен.', retryable: true }
  return {
    message: detail ? 'Не удалось загрузить привычку.' : 'Не удалось загрузить привычки.',
    retryable: true,
  }
}

function HabitList({ habits }: { habits: Habit[] }) {
  if (habits.length === 0) {
    return <p className="habit-panel habit-message" role="status">У вас пока нет привычек.</p>
  }

  return (
    <ul className="habit-list" aria-label="Список привычек">
      {habits.map((habit) => (
        <li key={habit.id}>
          <Link className="habit-panel habit-preview" to={habitPath(habit.id)} aria-labelledby={`habit-${habit.id}`}>
            <h2 id={`habit-${habit.id}`}>{habit.name}</h2>
            <span className="habit-arrow" aria-hidden="true">→</span>
            {habit.description && <p>{habit.description}</p>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
