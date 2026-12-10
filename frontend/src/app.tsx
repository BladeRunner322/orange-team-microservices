import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router'
import { ApiError, requestJSON } from './api'
import { AuthPage } from './auth'
import { Brand } from './brand'
import { LeaderboardPage } from './leaderboard'
import { refreshAccessToken } from './session'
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

type Session =
  | { status: 'restoring' | 'anonymous' | 'unavailable' }
  | { status: 'authenticated'; account: Account }

function AppLayout({ account }: { account: Account }) {
  const accountName = account.fullName ?? 'Аккаунт'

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
        <div className="app-account">
          <span className="app-account-avatar" aria-hidden="true">
            {Array.from(accountName)[0]?.toLocaleUpperCase()}
          </span>
          <span className="app-account-name" title={accountName}>{accountName}</span>
        </div>
      </header>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}

export function App() {
  const [session, setSession] = useState<Session>({ status: 'restoring' })
  const location = useLocation()
  const restoring = session.status === 'restoring'
  const account = session.status === 'authenticated' ? session.account : null
  const accessToken = account?.accessToken
  const returnTo = location.state?.returnTo
  const afterLogin = typeof returnTo === 'string' && /^\/(?![/\\])/.test(returnTo)
    ? returnTo
    : '/leaderboard'

  useEffect(() => {
    if (!restoring) {
      return
    }

    let active = true
    refreshAccessToken().then((restoredToken) => {
      if (active) {
        setSession(restoredToken
          ? { status: 'authenticated', account: { accessToken: restoredToken, fullName: null } }
          : { status: 'anonymous' })
      }
    }).catch(() => {
      if (active) {
        setSession({ status: 'unavailable' })
      }
    })

    return () => { active = false }
  }, [restoring])

  useEffect(() => {
    if (!accessToken) {
      return
    }

    const controller = new AbortController()
    requestJSON('/account/me', {
      accessToken,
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
        setSession((current) => (
          current.status === 'authenticated' && current.account.accessToken === accessToken
            ? { status: 'authenticated', account: { accessToken, fullName } }
            : current
        ))
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted && error instanceof ApiError && error.status === 401) {
        setSession((current) => (
          current.status === 'authenticated' && current.account.accessToken === accessToken
            ? { status: 'anonymous' }
            : current
        ))
      }
      // При недоступности имени в панели остаётся подпись «Аккаунт».
    })

    return () => controller.abort()
  }, [accessToken])

  function signIn(accessToken: string) {
    setSession({ status: 'authenticated', account: { accessToken, fullName: null } })
  }

  if (restoring) {
    return <main className="app-main"><p role="status">Восстанавливаем сессию…</p></main>
  }

  if (session.status === 'unavailable') {
    return (
      <main className="app-main">
        <h1>Не удалось восстановить сессию</h1>
        <p role="alert">Проверьте соединение и попробуйте ещё раз.</p>
        <button className="login-submit" type="button" onClick={() => setSession({ status: 'restoring' })}>
          Повторить
        </button>
      </main>
    )
  }

  return (
    <Routes>
      <Route index element={<Navigate to={account ? '/leaderboard' : '/login'} replace />} />
      <Route path="/login" element={account
        ? <Navigate to={afterLogin} replace />
        : <AuthPage key="login" mode="login" onLogin={signIn} />} />
      <Route path="/register" element={account
        ? <Navigate to="/leaderboard" replace />
        : <AuthPage key="register" mode="register" />} />
      <Route element={account
        ? <AppLayout account={account} />
        : <Navigate to="/login" replace state={{ returnTo: location.pathname + location.search + location.hash }} />}>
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
