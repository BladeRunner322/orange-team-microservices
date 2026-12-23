import { useEffect, useState } from 'react'
import { ApiError } from './api'
import { formatDays, habitPath, readCompletionDates } from './habit-data'
import type { Habit } from './habit-data'
import type { ProtectedRequest } from './session'

const periods = [7, 30, 90] as const
type Period = typeof periods[number]

const formatDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeZone: 'UTC' })

type HistoryResult = { period: Period; revision: number } & (
  | { status: 'ready'; from: string; to: string; dates: string[] }
  | { status: 'error'; message: string }
)

export function HabitHistory({ habit, request, suspended, hidden, revision }: {
  habit: Habit
  request: ProtectedRequest
  suspended: boolean
  hidden: boolean
  revision: number
}) {
  const [period, setPeriod] = useState<Period>(30)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<HistoryResult | null>(null)
  const current = result?.period === period && result.revision === revision ? result : null
  const { id } = habit

  useEffect(() => {
    if (suspended) {
      setResult(null)
      return
    }

    const controller = new AbortController()
    const lastDay = new Date()
    const firstDay = new Date(lastDay)
    // Gateway включает обе границы периода.
    firstDay.setUTCDate(firstDay.getUTCDate() - (period - 1))
    const from = firstDay.toISOString().slice(0, 10)
    const to = lastDay.toISOString().slice(0, 10)
    const query = new URLSearchParams({ from, to })

    request(`${habitPath(id)}/completions?${query}`, controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        const dates = readCompletionDates(response).reverse()
        setResult({ status: 'ready', from, to, dates, period, revision })
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        const message = error instanceof ApiError && error.status === 503
          ? 'История выполнений временно недоступна.'
          : 'Не удалось загрузить историю выполнений.'
        setResult({ status: 'error', period, revision, message })
      }
    })

    return () => controller.abort()
  }, [attempt, id, period, request, revision, suspended])

  function selectPeriod(nextPeriod: Period) {
    if (nextPeriod === period) return
    setResult(null)
    setPeriod(nextPeriod)
  }

  function retry() {
    setResult(null)
    setAttempt((previous) => previous + 1)
  }

  return (
    <section className="habit-panel habit-history" aria-labelledby="habit-history-title" hidden={hidden}>
      <h2 id="habit-history-title">История выполнений</h2>
      <p className="habit-history-note">Текущая серия <strong>{formatDays.format(habit.streak)}</strong></p>
      <div className="habit-actions" role="group" aria-label="Период истории">
        {periods.map((option) => (
          <button key={option} className="habit-button" type="button" aria-pressed={option === period}
            onClick={() => selectPeriod(option)}>
            {formatDays.format(option)}
          </button>
        ))}
      </div>
      {!current && <p className="habit-history-note" role="status">Загружаем историю…</p>}
      {current?.status === 'error' && (
        <div className="habit-actions habit-message">
          <p className="habit-error" role="alert">{current.message}</p>
          <button className="habit-button" type="button" onClick={retry}>Повторить</button>
        </div>
      )}
      {current?.status === 'ready' && (
        <>
          <p className="habit-history-note">
            С <HistoryDate date={current.from} /> по <HistoryDate date={current.to} /> (UTC)
          </p>
          {current.dates.length === 0 ? (
            <p className="habit-history-note" role="status">За этот период выполнений нет.</p>
          ) : (
            <ul className="habit-history-dates" aria-label="Даты выполнений">
              {current.dates.map((date) => <li key={date}><HistoryDate date={date} /></li>)}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function HistoryDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatDate.format(new Date(date))}</time>
}
