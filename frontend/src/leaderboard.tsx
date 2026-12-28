import { useEffect, useState } from 'react'
import { ApiError } from './api'
import type { paths } from './gateway-api'
import { SectionHeader } from './section-header'
import type { ProtectedRequest } from './session'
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

type LeaderboardPath = `/leaderboard/${Period}`
type LeaderboardResponse = paths[LeaderboardPath]['get']['responses'][200]['content']['application/json']
type LeaderboardEntry = LeaderboardResponse['entries'][number]

type LeaderboardResult =
  | { period: Period; status: 'ready'; ranking: LeaderboardResponse }
  | { period: Period; status: 'unavailable' | 'error' }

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

export function LeaderboardPage({ request, suspended }: { request: ProtectedRequest; suspended: boolean }) {
  const [period, setPeriod] = useState<Period>('daily')
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LeaderboardResult | null>(null)
  const current = result?.period === period ? result : null
  const ranking = current?.status === 'ready' ? current.ranking : null
  const entries = ranking?.entries.map((entry) => ({ ...entry, name: entry.full_name?.trim() || 'Участник' })) ?? []

  useEffect(() => {
    if (suspended) {
      setResult(null)
      return
    }

    const controller = new AbortController()

    request(`/leaderboard/${period}`, controller.signal)
      .then(readLeaderboard)
      .then((ranking) => {
        if (!controller.signal.aborted) {
          setResult({ period, status: 'ready', ranking })
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          const status = error instanceof ApiError && error.status === 503 ? 'unavailable' : 'error'
          setResult({ period, status })
        }
      })

    return () => controller.abort()
  }, [request, suspended, period, attempt])

  function selectPeriod(nextPeriod: Period) {
    if (nextPeriod !== period) {
      setResult(null)
      setPeriod(nextPeriod)
    }
  }

  function retry() {
    setResult(null)
    setAttempt((previous) => previous + 1)
  }

  return (
    <div className="ranking">
      <SectionHeader title="Рейтинг" description="Очки за завершённые тренировки" />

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
        {current?.status === 'error' && <p className="ranking-note" role="alert">Не удалось загрузить рейтинг.</p>}
        {current?.status === 'unavailable' && (
          <div className="ranking-note ranking-unavailable">
            <p role="alert">Рейтинг временно недоступен.</p>
            <button className="ranking-retry" type="button" onClick={retry}>Повторить</button>
          </div>
        )}
        {ranking && (
          <>
            {entries.length > 0 && (
              <div className="ranking-podium">
                {entries.slice(0, 3).map(({ rank, user_id, name, score }) => (
                  <article className="ranking-leader" key={user_id}>
                    <span className="ranking-leader-place">{rank}-е место</span>
                    <span className="ranking-avatar" aria-hidden="true">{Array.from(name)[0]}</span>
                    <div className="ranking-leader-person">
                      <strong>{name}</strong>
                      <span className="ranking-points">{formatScore.format(score)}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <div className="ranking-box">
              {entries.length === 0 ? (
                <p className="ranking-note" role="status">За этот период пока нет участников.</p>
              ) : (
                <table className="ranking-table" aria-labelledby="ranking-title">
                  <thead>
                    <tr>
                      <th scope="col">Место</th>
                      <th scope="col">Участник</th>
                      <th scope="col">Очки</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map(({ rank, user_id, name, score }) => (
                      <tr key={user_id}>
                        <td><span className="ranking-place">{rank}</span></td>
                        <th scope="row">
                          <span className="ranking-participant">
                            <span className="ranking-avatar" aria-hidden="true">{Array.from(name)[0]}</span>
                            <span>{name}</span>
                          </span>
                        </th>
                        <td className="ranking-points">{formatScore.format(score)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="ranking-note ranking-updated">
                Обновлено <time dateTime={ranking.updated_at}>{formatTimestamp.format(new Date(ranking.updated_at))}</time>
                {' UTC'}
              </p>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
