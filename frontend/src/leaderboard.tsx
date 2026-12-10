import { useEffect, useState } from 'react'
import { ApiError, requestJSON } from './api'
import './leaderboard.css'

const periodLabels = {
  daily: 'День',
  weekly: 'Неделя',
  monthly: 'Месяц',
}

type Period = keyof typeof periodLabels

const periods = ['daily', 'weekly', 'monthly'] as const
const formatScore = new Intl.NumberFormat('ru-RU')
const formatTimestamp = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
})

type LeaderboardEntry = {
  rank: number
  user_id: string
  full_name?: string
  score: number
}

type LeaderboardResponse = {
  period_start: string
  period_end: string
  updated_at: string
  entries: LeaderboardEntry[]
}

type LeaderboardResult = { period: Period; ranking: LeaderboardResponse | null }

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isLeaderboardEntry(value: unknown): value is LeaderboardEntry {
  return !!value && typeof value === 'object' &&
    'rank' in value && typeof value.rank === 'number' && Number.isInteger(value.rank) &&
    'user_id' in value && typeof value.user_id === 'string' &&
    (!('full_name' in value) || typeof value.full_name === 'string') &&
    'score' in value && typeof value.score === 'number' && Number.isInteger(value.score)
}

function readLeaderboard(response: unknown): LeaderboardResponse {
  if (
    response && typeof response === 'object' &&
    'period_start' in response && isTimestamp(response.period_start) &&
    'period_end' in response && isTimestamp(response.period_end) &&
    'updated_at' in response && isTimestamp(response.updated_at) &&
    'entries' in response && Array.isArray(response.entries) && response.entries.every(isLeaderboardEntry)
  ) {
    return {
      period_start: response.period_start,
      period_end: response.period_end,
      updated_at: response.updated_at,
      entries: response.entries,
    }
  }

  throw new ApiError('response', 'Invalid leaderboard response')
}

export function LeaderboardPage({ accessToken }: { accessToken: string }) {
  const [period, setPeriod] = useState<Period>('daily')
  const [result, setResult] = useState<LeaderboardResult | null>(null)
  const current = result?.period === period ? result : null
  const ranking = current?.ranking

  useEffect(() => {
    const controller = new AbortController()

    requestJSON(`/leaderboard/${period}`, { accessToken, signal: controller.signal })
      .then(readLeaderboard)
      .then((ranking) => {
        if (!controller.signal.aborted) {
          setResult({ period, ranking })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult({ period, ranking: null })
        }
      })

    return () => controller.abort()
  }, [accessToken, period])

  function selectPeriod(nextPeriod: Period) {
    if (nextPeriod !== period) {
      setResult(null)
      setPeriod(nextPeriod)
    }
  }

  return (
    <div className="ranking">
      <header className="ranking-hero">
        <h1>Рейтинг</h1>
        <p>Очки за завершённые тренировки</p>
      </header>

      <section className="ranking-content" aria-labelledby="ranking-title">
        <div className="ranking-toolbar">
          <div>
            <h2 id="ranking-title">Таблица лидеров</h2>
            {ranking && (
              <p className="ranking-date">
                С <time dateTime={ranking.period_start}>{formatTimestamp.format(new Date(ranking.period_start))}</time>
                {' до '}
                <time dateTime={ranking.period_end}>{formatTimestamp.format(new Date(ranking.period_end))}</time>
                {' UTC'}
              </p>
            )}
          </div>
          <div className="ranking-periods" role="group" aria-label="Период рейтинга">
            {periods.map((option) => (
              <button key={option} type="button" aria-pressed={option === period} onClick={() => selectPeriod(option)}>
                {periodLabels[option]}
              </button>
            ))}
          </div>
        </div>

        {!current && <p className="ranking-note" role="status">Загружаем рейтинг…</p>}
        {current && !ranking && <p className="ranking-note" role="alert">Не удалось загрузить рейтинг.</p>}
        {ranking && (
          <>
            <table className="ranking-table" aria-labelledby="ranking-title">
              <thead>
                <tr>
                  <th scope="col">Место</th>
                  <th scope="col">Участник</th>
                  <th scope="col">Очки</th>
                </tr>
              </thead>
              <tbody>
                {ranking.entries.map(({ rank, user_id, full_name, score }) => {
                  const participantName = full_name?.trim() || 'Участник'

                  return (
                    <tr key={user_id}>
                      <td><span className="ranking-place">{rank}</span></td>
                      <th scope="row">
                        <span className="ranking-participant">
                          <span className="ranking-avatar" aria-hidden="true">{Array.from(participantName)[0]}</span>
                          <span>{participantName}</span>
                        </span>
                      </th>
                      <td>{formatScore.format(score)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="ranking-note">
              Обновлено <time dateTime={ranking.updated_at}>{formatTimestamp.format(new Date(ranking.updated_at))}</time>
              {' UTC'}
            </p>
          </>
        )}
      </section>
    </div>
  )
}
