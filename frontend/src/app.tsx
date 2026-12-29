import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ApiError, requestJSON } from './api'
import { AuthPage } from './auth'
import { Brand } from './brand'
import { ExercisesPage } from './exercises'
import { HabitsPage } from './habits'
import { LeaderboardPage } from './leaderboard'
import { ProfilePage } from './profile'
import { isAccountResponse, logout, readSessionIdentity, refreshAccessToken } from './session'
import type { ProtectedRequest } from './session'
import { WorkoutsPage } from './workouts'
import './app.css'

const navigation = [
  { path: '/leaderboard', title: 'Рейтинг', icon: '♜' },
  { path: '/workouts', title: 'Тренировки', icon: '▥' },
  { path: '/habits', title: 'Привычки', icon: '✓' },
  { path: '/exercises', title: 'Упражнения', icon: '▤' },
  { path: '/profile', title: 'Профиль', icon: '◎' },
]

const mobileLayout = window.matchMedia('(max-width: 650px)')

function subscribeToMobileLayout(onChange: () => void) {
  mobileLayout.addEventListener('change', onChange)
  return () => mobileLayout.removeEventListener('change', onChange)
}

function usesMobileLayout() {
  return mobileLayout.matches
}

type Account = {
  fullName: string | null
  isAdmin: boolean
  userId: string | null
}

type ActiveSession = {
  accessToken: string
  refresh?: Promise<void>
  refreshFailed?: boolean
}

type Session =
  | { status: 'restoring' | 'anonymous' | 'unavailable' | 'signingOut' | 'logoutFailed' }
  | { status: 'authenticated'; account: Account }

function SessionRecoveryError({ onRetry }: { onRetry: () => void }) {
  return (
    <>
      <h1>Не удалось восстановить сессию</h1>
      <p role="alert">Проверьте соединение и попробуйте ещё раз.</p>
      <button className="login-submit" type="button" onClick={onRetry}>Повторить</button>
    </>
  )
}

function AppLayout({ account, onLogout, recoveryFailed, onRetryRecovery }: {
  account: Account
  onLogout: () => void
  recoveryFailed: boolean
  onRetryRecovery: () => void
}) {
  const accountName = account.fullName ?? 'Аккаунт'
  const isMobile = useSyncExternalStore(subscribeToMobileLayout, usesMobileLayout)
  const accountBlock = <AppAccount name={accountName} onLogout={onLogout} />
  const { pathname } = useLocation()
  const previousPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    if (previousPath.current === pathname) return

    previousPath.current = pathname
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="app-shell">
      <header className="app-header">
        <Brand to="/leaderboard" />
        <nav aria-label="Основная навигация">
          <ul className="app-nav">
            {navigation.map(({ path, title, icon }) => (
              <li key={path}>
                <NavLink to={path}>
                  <span className="app-nav-icon" aria-hidden="true">{icon}</span>
                  {title}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {!isMobile && accountBlock}
      </header>

      <main ref={main} className="app-main" tabIndex={-1}>
        {recoveryFailed && <SessionRecoveryError onRetry={onRetryRecovery} />}
        <div hidden={recoveryFailed}>
          <Outlet />
        </div>
      </main>
      {isMobile && <footer className="app-footer">{accountBlock}</footer>}
    </div>
  )
}

function AppAccount({ name, onLogout }: { name: string; onLogout: () => void }) {
  return (
    <div className="app-account">
      <div className="app-account-identity">
        <span className="app-account-avatar" aria-hidden="true">
          {Array.from(name)[0]?.toLocaleUpperCase()}
        </span>
        <span className="app-account-name" title={name}>{name}</span>
      </div>
      <button className="app-account-logout" type="button" onClick={onLogout}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a1 1 0 0 0 1-1v-1" />
          <path d="M9 12h12m-4-4 4 4-4 4" />
        </svg>
        Выйти из аккаунта
      </button>
    </div>
  )
}

export function App() {
  const [session, setSession] = useState<Session>({ status: 'restoring' })
  const [recoveryFailed, setRecoveryFailed] = useState(false)
  const activeSession = useRef<ActiveSession | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const restoring = session.status === 'restoring'
  const account = session.status === 'authenticated' ? session.account : null
  const authenticated = account !== null
  const userId = account?.userId ?? null
  const returnTo = location.state?.returnTo
  const afterLogin = typeof returnTo === 'string' && /^\/(?![/\\])/.test(returnTo)
    ? returnTo
    : '/leaderboard'

  const signIn = useCallback((accessToken: string) => {
    activeSession.current = { accessToken }
    setRecoveryFailed(false)
    setSession({ status: 'authenticated', account: { fullName: null, ...readSessionIdentity(accessToken) } })
  }, [])

  const recoverSession = useCallback((active: ActiveSession) => {
    active.refresh ??= refreshAccessToken().then((accessToken) => {
      if (activeSession.current !== active) {
        return
      }

      setRecoveryFailed(false)
      active.refreshFailed = false
      if (accessToken) {
        active.accessToken = accessToken
        const identity = readSessionIdentity(accessToken)
        setSession((current) => {
          if (current.status !== 'authenticated') return current

          const sameUser = current.account.userId === identity.userId
          if (sameUser && current.account.isAdmin === identity.isAdmin) return current

          return {
            status: 'authenticated',
            account: { ...identity, fullName: sameUser ? current.account.fullName : null },
          }
        })
      } else {
        activeSession.current = null
        setSession({ status: 'anonymous' })
      }
    }).catch(() => {
      if (activeSession.current === active) {
        active.refreshFailed = true
        setRecoveryFailed(true)
      }
    }).finally(() => {
      active.refresh = undefined
    })

    return active.refresh
  }, [])

  const requestProtectedJSON = useCallback<ProtectedRequest>(async (path, signal, options) => {
    const active = activeSession.current
    if (!active) {
      throw new Error('No active session')
    }

    const currentAccessToken = () => {
      signal.throwIfAborted()
      if (activeSession.current !== active || active.refreshFailed) {
        throw new Error('Session unavailable')
      }
      return active.accessToken
    }

    if (active.refresh) {
      await active.refresh
    }
    const accessToken = currentAccessToken()
    const init = { ...options, signal }

    try {
      return await requestJSON(path, { ...init, accessToken })
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error
      }
    }

    // Поздний 401 может относиться к токену, который уже обновил другой запрос.
    const latestToken = currentAccessToken()
    if (active.refresh) {
      await active.refresh
    } else if (latestToken === accessToken) {
      await recoverSession(active)
    }
    return requestJSON(path, { ...init, accessToken: currentAccessToken() })
  }, [recoverSession])

  useEffect(() => {
    if (!restoring) {
      return
    }

    let active = true
    refreshAccessToken().then((restoredToken) => {
      if (active) {
        if (restoredToken) {
          signIn(restoredToken)
        } else {
          setSession({ status: 'anonymous' })
        }
      }
    }).catch(() => {
      if (active) {
        setSession({ status: 'unavailable' })
      }
    })

    return () => { active = false }
  }, [restoring, signIn])

  useEffect(() => {
    if (!authenticated || recoveryFailed) {
      return
    }

    const controller = new AbortController()
    requestProtectedJSON('/account/me', controller.signal).then((response) => {
      if (controller.signal.aborted || !isAccountResponse(response)) {
        return
      }

      const fullName = response.full_name.trim()
      if (fullName) {
        setSession((current) => (
          current.status === 'authenticated'
            ? { status: 'authenticated', account: { ...current.account, fullName } }
            : current
        ))
      }
    }).catch(() => {
      // При недоступности имени в панели остаётся подпись «Аккаунт».
    })

    return () => controller.abort()
  }, [authenticated, recoveryFailed, requestProtectedJSON, userId])

  function retryRecovery() {
    if (activeSession.current) {
      void recoverSession(activeSession.current)
    }
  }

  async function signOut() {
    activeSession.current = null
    setRecoveryFailed(false)
    setSession({ status: 'signingOut' })
    try {
      await logout()
      setSession({ status: 'anonymous' })
    } catch {
      setSession({ status: 'logoutFailed' })
    }
    navigate('/login', { replace: true })
  }

  if (restoring) {
    return <main className="app-main"><p role="status">Восстанавливаем сессию…</p></main>
  }

  if (session.status === 'signingOut') {
    return <main className="app-main"><p role="status">Завершаем сессию…</p></main>
  }

  if (session.status === 'unavailable') {
    return (
      <main className="app-main">
        <SessionRecoveryError onRetry={() => setSession({ status: 'restoring' })} />
      </main>
    )
  }

  return (
    <Routes>
      <Route index element={<Navigate to={account ? '/leaderboard' : '/login'} replace />} />
      <Route path="/login" element={account
        ? <Navigate to={afterLogin} replace />
        : <AuthPage
            key="login"
            mode="login"
            onLogin={signIn}
            retryLogout={session.status === 'logoutFailed' ? signOut : undefined}
          />} />
      <Route path="/register" element={account
        ? <Navigate to="/leaderboard" replace />
        : <AuthPage key="register" mode="register" />} />
      <Route element={account
        ? <AppLayout account={account} onLogout={signOut} recoveryFailed={recoveryFailed} onRetryRecovery={retryRecovery} />
        : <Navigate to="/login" replace state={{ returnTo: location.pathname + location.search + location.hash }} />}>
        <Route path="/leaderboard" element={<LeaderboardPage request={requestProtectedJSON} suspended={recoveryFailed} userId={userId} />} />
        <Route path="/profile" element={<ProfilePage request={requestProtectedJSON} suspended={recoveryFailed} />} />
        <Route path="/exercises/:exerciseId?" element={
          <ExercisesPage request={requestProtectedJSON} suspended={recoveryFailed} isAdmin={account?.isAdmin ?? false} />
        } />
        <Route path="/habits/:habitId?" element={<HabitsPage request={requestProtectedJSON} suspended={recoveryFailed} />} />
        <Route path="/workouts/:workoutId?" element={<WorkoutsPage request={requestProtectedJSON} suspended={recoveryFailed} />} />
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
