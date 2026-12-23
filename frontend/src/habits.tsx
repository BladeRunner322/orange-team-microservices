import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from './api'
import { formatDays, habitMutationError, habitPath, readHabit, readHabits } from './habit-data'
import type { Habit } from './habit-data'
import { HabitDelete } from './habit-delete'
import { HabitEditor } from './habit-editor'
import { HabitHistory } from './habit-history'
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

type CompletionPhase = 'saving' | 'refreshing'
type CompletionUpdate =
  | { status: 'pending'; phase: CompletionPhase }
  | { status: 'error'; phase: CompletionPhase; message: string }

export function HabitsPage(props: HabitsProps) {
  const { habitId } = useParams()

  return <HabitScreen key={habitId ?? ''} habitId={habitId} {...props} />
}

function HabitScreen({ habitId, request, suspended }: HabitsProps & { habitId?: string }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LoadResult | null>(null)
  const [editing, setEditing] = useState(false)
  const [completion, setCompletion] = useState<CompletionUpdate | null>(null)
  const [historyRevision, setHistoryRevision] = useState(0)
  const pendingCompletion = useRef<AbortController | null>(null)
  const editorButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  const navigate = useNavigate()
  const habit = result?.status === 'detail' ? result.habit : undefined
  const loaded = result?.status === 'list' || result?.status === 'detail'
  const canManage = loaded && !habit?.is_deleted
  const updatingCompletion = completion?.status === 'pending'
  const needsCompletionRefresh = completion?.phase === 'refreshing'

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

  useEffect(() => () => pendingCompletion.current?.abort(), [])

  function retry() {
    setResult(null)
    setAttempt((previous) => previous + 1)
  }

  function onSaved(saved: Habit) {
    if (habit) {
      setEditing(false)
      setCompletion(null)
      // PATCH возвращает флаг выполнения и серию без расчёта.
      setResult({ status: 'detail', habit: { ...saved, completed_today: habit.completed_today, streak: habit.streak } })
    } else {
      navigate(habitPath(saved.id))
    }
  }

  async function updateCompletion(method?: 'POST' | 'DELETE') {
    if (!habit || habit.is_deleted || suspended || pendingCompletion.current) return

    const controller = new AbortController()
    pendingCompletion.current = controller
    const path = habitPath(habit.id)
    let phase: CompletionPhase = method ? 'saving' : 'refreshing'
    setCompletion({ status: 'pending', phase })

    try {
      if (method) {
        await request(`${path}/complete`, controller.signal, { method })
        controller.signal.throwIfAborted()
        setHistoryRevision((previous) => previous + 1)
        phase = 'refreshing'
        setCompletion({ status: 'pending', phase })
      }

      const response = await request(path, controller.signal)
      if (!controller.signal.aborted) {
        setResult({ status: 'detail', habit: readHabit(response) })
        setCompletion(null)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = phase === 'refreshing'
          ? 'Не удалось обновить статус выполнения.'
          : habitMutationError(error, 'Не удалось изменить отметку. Попробуйте ещё раз.')
        setCompletion({ status: 'error', phase, message })
      }
    } finally {
      pendingCompletion.current = null
    }
  }

  const management = canManage && !editing && (
    <div className="habit-actions habit-toolbar">
      <button ref={editorButton} className="habit-button habit-primary" type="button"
        onClick={() => setEditing(true)} disabled={updatingCompletion || needsCompletionRefresh}>
        {habit ? 'Редактировать' : 'Создать привычку'}
      </button>
      {habit && <HabitDelete habit={habit} request={request} suspended={suspended} disabled={updatingCompletion}
        onDeleted={() => navigate('/habits', { replace: true })} />}
    </div>
  )

  return (
    <div className={habitId ? 'habits habit-detail' : 'habits'}>
      {habitId && (
        <div className="habit-navigation">
          <Link className="habit-back" to="/habits">
            <span aria-hidden="true">←</span> К списку привычек
          </Link>
          {management}
        </div>
      )}
      {habitId ? (
        <SectionHeader title={habit?.name ?? 'Привычка'} description={habit && (habit.description || 'Описание не добавлено.')} />
      ) : (
        <SectionHeader title="Привычки" description="Трекер ежедневных привычек" />
      )}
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
      {!habitId && management}
      {canManage && editing && (
        <HabitEditor habit={habit} request={request} onCancel={() => setEditing(false)} onSaved={onSaved} />
      )}
      {result?.status === 'list' && <HabitList habits={result.habits} />}
      {habit && !editing && (
        <div className="habit-overview">
          {habit.is_deleted && <p className="habit-panel habit-message" role="status">Привычка удалена.</p>}
          {!habit.is_deleted && (
            <section className="habit-panel habit-summary" aria-labelledby="habit-completion-title">
              <h2 id="habit-completion-title">Сегодня (UTC)</h2>
              <p className="habit-status" data-completed={habit.completed_today || undefined} role="status">
                {habit.completed_today ? 'Выполнено' : 'Не выполнено'}
              </p>
              {completion?.status === 'error' && <p className="habit-error" role="alert">{completion.message}</p>}
              <div className="habit-actions">
                {needsCompletionRefresh ? (
                  <button className="habit-button" type="button" disabled={updatingCompletion}
                    onClick={() => void updateCompletion()}>
                    {updatingCompletion ? 'Обновляем статус…' : 'Повторить загрузку'}
                  </button>
                ) : (
                  <button className="habit-button" type="button" disabled={updatingCompletion}
                    onClick={() => void updateCompletion(habit.completed_today ? 'DELETE' : 'POST')}>
                    {habit.completed_today ? 'Отменить отметку' : 'Отметить выполнение'}
                  </button>
                )}
              </div>
            </section>
          )}
          <section className="habit-panel habit-summary" aria-labelledby="habit-streak-title">
            <h2 id="habit-streak-title">Текущая серия</h2>
            <p className="habit-streak">{formatDays.format(habit.streak)}</p>
          </section>
        </div>
      )}
      {habit && (
        <HabitHistory habitId={habit.id} request={request} suspended={suspended} hidden={editing} revision={historyRevision} />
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
          <Link className="habit-panel habit-preview" to={habitPath(habit.id)} aria-labelledby={`habit-${habit.id}`}
            aria-describedby={`habit-status-${habit.id} habit-streak-${habit.id}`}>
            <h2 id={`habit-${habit.id}`}>{habit.name}</h2>
            <span className="habit-arrow" aria-hidden="true">→</span>
            {habit.description && <p>{habit.description}</p>}
            <span className="habit-preview-status">
              <span id={`habit-status-${habit.id}`}>{habit.completed_today ? 'Сегодня выполнено' : 'Сегодня не выполнено'}</span>
              <span id={`habit-streak-${habit.id}`}>Серия {formatDays.format(habit.streak)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
