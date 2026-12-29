import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from './api'
import type { components } from './gateway-api'
import { formatDays, habitMutationError, habitPath, readHabit, readHabits, todayUTC } from './habit-data'
import type { Habit } from './habit-data'
import { HabitDelete } from './habit-delete'
import { HabitEditor } from './habit-editor'
import { HabitHistory } from './habit-history'
import { SectionHeader } from './section-header'
import type { ProtectedRequest } from './session'
import './habits.css'

const formatHabitDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })

type HabitsProps = {
  request: ProtectedRequest
  suspended: boolean
}

type LoadResult =
  | { status: 'list'; habits: Habit[] }
  | { status: 'detail'; habit: Habit; date: string }
  | { status: 'error'; message: string; retryable: boolean }

type CompletionPhase = 'saving' | 'refreshing'
type CompletionBody = components['schemas']['habits.CompleteHabitRequest'] & components['schemas']['habits.UncompleteHabitRequest']
type CompletionUpdate =
  | { status: 'pending'; phase: CompletionPhase }
  | { status: 'error'; phase: CompletionPhase; message: string }
  | { status: 'waitingForHistory'; date: string }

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
  const detail = result?.status === 'detail' ? result : undefined
  const habit = detail?.habit
  const loaded = result?.status === 'list' || result?.status === 'detail'
  const canManage = loaded && !habit?.is_deleted
  const waitingForHistory = completion?.status === 'waitingForHistory'
  const updatingCompletion = completion?.status === 'pending' || waitingForHistory
  const needsCompletionRefresh = completion !== null && 'phase' in completion && completion.phase === 'refreshing'

  const onHistoryLoaded = useCallback((date: string) => {
    setCompletion((current) => current?.status === 'waitingForHistory' && current.date === date ? null : current)
  }, [])

  useEffect(() => {
    if (suspended || loaded) return

    const controller = new AbortController()
    const date = todayUTC()
    request(habitId ? habitPath(habitId) : '/habits', controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        setResult(habitId
          ? { status: 'detail', habit: readHabit(response), date }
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
    if (detail) {
      setEditing(false)
      setCompletion(null)
      // PATCH возвращает флаг выполнения и серию без расчёта.
      setResult({
        ...detail,
        habit: { ...saved, completed_today: detail.habit.completed_today, streak: detail.habit.streak },
      })
    } else {
      navigate(habitPath(saved.id))
    }
  }

  async function updateCompletion(method?: 'POST' | 'DELETE') {
    if (!detail || detail.habit.is_deleted || suspended || updatingCompletion || pendingCompletion.current) return

    const controller = new AbortController()
    pendingCompletion.current = controller
    const path = habitPath(detail.habit.id)
    const actionDate = todayUTC()
    // Действие относится к дню, для которого Gateway загрузил статус.
    const mutation = detail.date === actionDate ? method : undefined
    let phase: CompletionPhase = mutation ? 'saving' : 'refreshing'
    setCompletion({ status: 'pending', phase })

    try {
      if (mutation) {
        const body = { date: actionDate } satisfies CompletionBody
        await request(`${path}/complete`, controller.signal, { method: mutation, json: body })
        controller.signal.throwIfAborted()
        phase = 'refreshing'
        setCompletion({ status: 'pending', phase })
      }

      const date = todayUTC()
      const dayChanged = date !== detail.date
      if (mutation && !dayChanged) setHistoryRevision((previous) => previous + 1)
      const response = await request(path, controller.signal)
      if (!controller.signal.aborted) {
        setResult({ status: 'detail', habit: readHabit(response), date })
        setCompletion(dayChanged ? { status: 'waitingForHistory', date } : null)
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
      {detail && habit && !editing && (
        <div className="habit-overview">
          {habit.is_deleted && <p className="habit-panel habit-message" role="status">Привычка удалена.</p>}
          {!habit.is_deleted && (
            <section className="habit-panel habit-summary" aria-labelledby="habit-completion-title"
              data-completed={habit.completed_today}>
              <h2 id="habit-completion-title">
                Сегодня, <time dateTime={detail.date} title="Дата по UTC">{formatHabitDate.format(new Date(detail.date))}</time>
              </h2>
              <p className="habit-status" role="status">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  {habit.completed_today && (
                    <path d="m8.5 12 2.4 2.4 4.7-5" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                </svg>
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
                  <button className="habit-button habit-summary-action" type="button" disabled={updatingCompletion}
                    onClick={() => void updateCompletion(habit.completed_today ? 'DELETE' : 'POST')}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      {habit.completed_today ? (
                        <path d="m9 14-5-5 5-5M4 9h10a5 5 0 1 1 0 10h-3" />
                      ) : (
                        <path d="m5 12 4 4L19 6" />
                      )}
                    </svg>
                    {habit.completed_today ? 'Отменить отметку' : 'Отметить выполнение'}
                  </button>
                )}
              </div>
            </section>
          )}
          <section className="habit-panel habit-summary" aria-labelledby="habit-streak-title">
            <h2 id="habit-streak-title">Текущая серия</h2>
            <p className="habit-streak" data-active={habit.streak > 0 || undefined}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 22a7 7 0 0 0 7-7c0-3.1-1.6-5-3.4-6.7-1.5-1.4-2.6-3-2.6-5.3-2.8 1.5-4.1 3.9-3.7 6.1.3 1.4 1.3 2.3 1.3 3.6a2 2 0 0 1-4 .2A6.7 6.7 0 0 0 5 17a6.7 6.7 0 0 0 7 5Z" />
              </svg>
              {formatDays.format(habit.streak)}
            </p>
          </section>
        </div>
      )}
      {detail && (
        <HabitHistory habitId={detail.habit.id} date={detail.date} request={request} suspended={suspended}
          hidden={editing} revision={historyRevision} onLoaded={onHistoryLoaded} />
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
