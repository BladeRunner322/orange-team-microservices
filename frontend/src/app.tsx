import { useState } from 'react'
import { Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router'
import { AuthPage } from './auth'
import type { LoginAccount } from './auth'
import { Brand } from './brand'
import { LeaderboardPage } from './leaderboard'
import './app.css'

const sections = [
  { path: '/workouts', title: 'Тренировки' },
  { path: '/habits', title: 'Привычки' },
  { path: '/exercises', title: 'Упражнения' },
  { path: '/profile', title: 'Профиль' },
]

function AppLayout({ account }: { account: LoginAccount | null }) {
  const accountName = account?.fullName ?? 'Аккаунт'

  return (
    <div className="app-shell">
      <header className="app-header">
        <Brand to="/leaderboard" />
        <nav aria-label="Основная навигация">
          <ul className="app-nav">
            <li><NavLink to="/leaderboard">Рейтинг</NavLink></li>
            {sections.map(({ path, title }) => (
              <li key={path}>
                <NavLink to={path}>{title}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {account ? (
          <div className="app-account">
            <span className="app-account-avatar" aria-hidden="true">
              {Array.from(accountName)[0]?.toLocaleUpperCase()}
            </span>
            <span className="app-account-name" title={accountName}>{accountName}</span>
          </div>
        ) : (
          <Link className="app-login-link" to="/login">Вход <span aria-hidden="true">↗</span></Link>
        )}
      </header>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}

export function App() {
  const [account, setAccount] = useState<LoginAccount | null>(null)

  return (
    <Routes>
      <Route index element={<Navigate to={account ? '/leaderboard' : '/login'} replace />} />
      <Route path="/login" element={<AuthPage key="login" mode="login" onLogin={setAccount} />} />
      <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      <Route element={<AppLayout account={account} />}>
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        {sections.map(({ path, title }) => (
          <Route key={path} path={path} element={<h1>{title}</h1>} />
        ))}
        <Route
          path="*"
          element={
            <>
              <h1>Страница не найдена</h1>
              <Link to="/">На главную</Link>
            </>
          }
        />
      </Route>
    </Routes>
  )
}
