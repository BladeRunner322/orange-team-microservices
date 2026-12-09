import { Link, Navigate, NavLink, Outlet, Route, Routes } from 'react-router'
import { Brand } from './brand'
import { LeaderboardPage } from './leaderboard'
import { LoginPage } from './login'
import './app.css'

const sections = [
  { path: '/workouts', title: 'Тренировки' },
  { path: '/habits', title: 'Привычки' },
  { path: '/exercises', title: 'Упражнения' },
  { path: '/profile', title: 'Профиль' },
]

function AppLayout() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <Brand />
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
        <Link className="app-login-link" to="/login">Вход <span aria-hidden="true">↗</span></Link>
      </header>

      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}

export function App() {
  return (
    <Routes>
      <Route index element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AppLayout />}>
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route
          path="/register"
          element={
            <>
              <h1>Регистрация</h1>
              <Link to="/login">Ко входу</Link>
            </>
          }
        />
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
