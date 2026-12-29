import { useEffect, useState } from 'react'
import { ApiError } from './api'
import type { operations } from './gateway-api'
import { formatDays, habitPath, readCompletionDates } from './habit-data'
import type { ProtectedRequest } from './session'

const periods = [7, 30, 90] as const
type Period = typeof periods[number]

const formatDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeZone: 'UTC' })
const formatMonth = new Intl.DateTimeFormat('ru-RU', { month: 'long', timeZone: 'UTC' })
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

type HistoryResult = { period: Period; revision: number; to: string } & (
  | { status: 'ready'; from: string; dates: string[] }
  | { status: 'error'; message: string }
)

export function HabitHistory({ habitId, date: to, request, suspended, hidden, revision, onLoaded }: {
  habitId: string
  date: string
  request: ProtectedRequest
  suspended: boolean
  hidden: boolean
  revision: number
  onLoaded: (date: string) => void
}) {
  const [period, setPeriod] = useState<Period>(30)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<HistoryResult | null>(null)
  const selected = result?.period === period && result.to === to ? result : null
  const current = selected?.revision === revision ? selected : null
  const calendar = selected?.status === 'ready' ? selected : null

  useEffect(() => {
    if (suspended) {
      setResult(null)
      return
    }

    const controller = new AbortController()
    const firstDay = new Date(to)
    // Gateway включает обе границы периода.
    firstDay.setUTCDate(firstDay.getUTCDate() - (period - 1))
    const from = firstDay.toISOString().slice(0, 10)
    const query = new URLSearchParams({ from, to } satisfies operations['listHabitCompletions']['parameters']['query'])

    request(`${habitPath(habitId)}/completions?${query}`, controller.signal).then((response) => {
      if (!controller.signal.aborted) {
        const dates = readCompletionDates(response)
        setResult({ status: 'ready', from, to, dates, period, revision })
        onLoaded(to)
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) {
        const message = error instanceof ApiError && error.status === 503
          ? 'История выполнений временно недоступна.'
          : 'Не удалось загрузить историю выполнений.'
        setResult({ status: 'error', period, revision, to, message })
      }
    })

    return () => controller.abort()
  }, [attempt, habitId, onLoaded, period, request, revision, suspended, to])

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
      <div className="habit-history-header">
        <h2 id="habit-history-title">История выполнений</h2>
        <div className="habit-actions" role="group" aria-label="Период истории">
          {periods.map((option) => (
            <button key={option} className="habit-button" type="button" aria-pressed={option === period}
              onClick={() => selectPeriod(option)}>
              {formatDays.format(option)}
            </button>
          ))}
        </div>
      </div>
      {!current && !calendar && <p className="habit-history-note" role="status">Загружаем историю…</p>}
      {current?.status === 'error' && (
        <div className="habit-actions habit-message">
          <p className="habit-error" role="alert">{current.message}</p>
          <button className="habit-button" type="button" onClick={retry}>Повторить</button>
        </div>
      )}
      {calendar && (
        <>
          <p className="habit-history-note">
            С <time dateTime={calendar.from}>{formatDate.format(new Date(calendar.from))}</time>
            {' по '}<time dateTime={calendar.to}>{formatDate.format(new Date(calendar.to))}</time> (UTC)
          </p>
          <HabitCalendar from={calendar.from} to={calendar.to} dates={calendar.dates} loading={!current} />
        </>
      )}
    </section>
  )
}

function HabitCalendar({ from, to, dates, loading }: { from: string; to: string; dates: string[]; loading: boolean }) {
  const completed = new Set(dates)
  const months = calendarMonths(from, to)

  return (
    <div className="habit-calendars">
      {months.map(({ key, label, weeks }) => (
        <table className="habit-calendar" key={key}>
          <caption>{label}</caption>
          <thead>
            <tr>{weekdays.map((day) => <th key={day} scope="col">{day}</th>)}</tr>
          </thead>
          <tbody>
            {weeks.map((week, index) => (
              <tr key={index}>
                {week.map((date, column) => (
                  <td key={column}>
                    {date && <CalendarDay date={date} inPeriod={date >= from && date <= to} completed={completed.has(date)} />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {loading || completed.size === 0 ? (
        <p className="habit-calendar-note" role="status">
          {loading ? 'Загружаем историю…' : 'За этот период выполнений нет.'}
        </p>
      ) : (
        <p className="habit-calendar-note habit-calendar-legend">Выполнено</p>
      )}
    </div>
  )
}

function calendarMonths(from: string, to: string) {
  const months: { key: string; label: string; weeks: (string | null)[][] }[] = []
  const firstMonth = from.slice(0, 7)
  const lastMonth = to.slice(0, 7)
  const month = new Date(`${lastMonth}-01`)

  while (month.toISOString().slice(0, 7) >= firstMonth) {
    const key = month.toISOString().slice(0, 7)
    const label = `${formatMonth.format(month)} ${month.getUTCFullYear()}`
    const mondayOffset = (month.getUTCDay() + 6) % 7
    const lastDay = new Date(month)
    lastDay.setUTCMonth(month.getUTCMonth() + 1, 0)
    const days = lastDay.getUTCDate()
    const weeks = Array.from({ length: Math.ceil((mondayOffset + days) / 7) }, (_, week) => (
      Array.from({ length: 7 }, (_, column) => {
        const day = week * 7 + column - mondayOffset + 1
        return day >= 1 && day <= days ? `${key}-${String(day).padStart(2, '0')}` : null
      })
    ))

    const visibleWeeks = key === lastMonth ? weeks : weeks.filter((week) => week.some((date) => date && date >= from))
    months.push({ key, label, weeks: visibleWeeks })
    month.setUTCMonth(month.getUTCMonth() - 1)
  }

  return months
}

function CalendarDay({ date, inPeriod, completed }: { date: string; inPeriod: boolean; completed: boolean }) {
  const marked = inPeriod && completed
  const status = inPeriod ? marked ? 'выполнено' : 'без отметки' : 'вне периода'

  return (
    <time dateTime={date} aria-label={`${formatDate.format(new Date(date))}, ${status}`}
      data-completed={marked || undefined} data-outside-period={!inPeriod || undefined}>
      {Number(date.slice(8))}
    </time>
  )
}
