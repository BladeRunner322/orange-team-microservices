import { useState } from 'react'
import './leaderboard.css'

const rankings = {
  daily: {
    label: 'День',
    date: '9 декабря 2026',
    entries: [
      { id: 'a82f…76dc', score: 1240 },
      { id: '4b9e…c312', score: 980 },
      { id: 'b6ad…0e17', score: 845 },
      { id: '190c…a4f5', score: 760 },
      { id: '7fe4…83bb', score: 615 },
      { id: 'c2d8…db01', score: 480 },
    ],
  },
  weekly: {
    label: 'Неделя',
    date: '7–13 декабря 2026',
    entries: [
      { id: '4b9e…c312', score: 5380 },
      { id: 'a82f…76dc', score: 4970 },
      { id: '190c…a4f5', score: 3620 },
      { id: 'b6ad…0e17', score: 3280 },
      { id: '7fe4…83bb', score: 2490 },
      { id: 'c2d8…db01', score: 1780 },
    ],
  },
  monthly: {
    label: 'Месяц',
    date: '1–31 декабря 2026',
    entries: [
      { id: 'b6ad…0e17', score: 16450 },
      { id: 'a82f…76dc', score: 15240 },
      { id: '4b9e…c312', score: 14610 },
      { id: '190c…a4f5', score: 12980 },
      { id: 'c2d8…db01', score: 9100 },
      { id: '7fe4…83bb', score: 8450 },
    ],
  },
}

type Period = keyof typeof rankings

const periods = ['daily', 'weekly', 'monthly'] as const
const formatScore = new Intl.NumberFormat('ru-RU')

export function LeaderboardPage() {
  const [period, setPeriod] = useState<Period>('daily')
  const ranking = rankings[period]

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
            <p className="ranking-date" aria-live="polite">{ranking.date} · UTC</p>
          </div>
          <div className="ranking-periods" role="group" aria-label="Период рейтинга">
            {periods.map((option) => (
              <button key={option} type="button" aria-pressed={option === period} onClick={() => setPeriod(option)}>
                {rankings[option].label}
              </button>
            ))}
          </div>
        </div>

        <table className="ranking-table" aria-labelledby="ranking-title">
          <thead>
            <tr>
              <th scope="col">Место</th>
              <th scope="col">Участник</th>
              <th scope="col">Очки</th>
            </tr>
          </thead>
          <tbody>
            {ranking.entries.map(({ id, score }, index) => (
              <tr key={id}>
                <td><span className="ranking-place">{index + 1}</span></td>
                <th scope="row">
                  <span className="ranking-participant">
                    <span className="ranking-avatar" aria-hidden="true">{id.slice(0, 2)}</span>
                    <span>{id}</span>
                  </span>
                </th>
                <td>{formatScore.format(score)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="ranking-note">Демонстрационные данные</p>
      </section>
    </div>
  )
}
