import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router'
import { requestJSON } from './api'
import { AuthPage } from './auth'
import { Brand } from './brand'
import { LeaderboardPage } from './leaderboard'
import './app.css'

const sections = [
  { path: '/workouts', title: 'Тренировки' },
  { path: '/habits', title: 'Привычки' },
  { path: '/exercises', title: 'Упражнения' },
  { path: '/profile', title: 'Профиль' },
]

type Account = {
  accessToken: string
  fullName: string | null
}

function AppLayout({ account }: { account: Account | null }) {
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
  const [account, setAccount] = useState<Account | null>(null)
  const accessToken = account?.accessToken

  useEffect(() => {
    if (!accessToken) {
      return
    }

    const controller = new AbortController()
    requestJSON('/account/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: controller.signal,
    }).then((response) => {
      if (
        controller.signal.aborted || !response || typeof response !== 'object' ||
        !('full_name' in response) || typeof response.full_name !== 'string'
      ) {
        return
      }

      const fullName = response.full_name.trim()
      if (fullName) {
        setAccount((current) => current?.accessToken === accessToken ? { ...current, fullName } : current)
      }
    }).catch(() => {
      // При недоступности имени в панели остаётся подпись «Аккаунт».
    })

    return () => controller.abort()
  }, [accessToken])

  function signIn(accessToken: string) {
    setAccount((current) => current?.accessToken === accessToken ? current : { accessToken, fullName: null })
  }

  return (
    <Routes>
      <Route index element={<Navigate to={account ? '/leaderboard' : '/login'} replace />} />
      <Route path="/login" element={<AuthPage key="login" mode="login" onLogin={signIn} />} />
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
