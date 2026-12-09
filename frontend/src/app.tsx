import { Link, Navigate, NavLink, Route, Routes } from 'react-router'
import './app.css'

const sections = [
  { path: '/leaderboard', title: 'Рейтинг' },
  { path: '/workouts', title: 'Тренировки' },
  { path: '/habits', title: 'Привычки' },
  { path: '/exercises', title: 'Упражнения' },
  { path: '/profile', title: 'Профиль' },
]

export function App() {
  return (
    <>
      <header className="app-header">
        <nav aria-label="Основная навигация">
          <ul className="app-nav">
            {sections.map(({ path, title }) => (
              <li key={path}>
                <NavLink to={path}>{title}</NavLink>
              </li>
            ))}
            <li>
              <NavLink to="/login">Войти</NavLink>
            </li>
          </ul>
        </nav>
      </header>

      <main className="app-main">
        <Routes>
          <Route index element={<Navigate to="/login" replace />} />
          <Route
            path="/login"
            element={
              <>
                <h1>Вход</h1>
                <Link to="/register">Зарегистрироваться</Link>
              </>
            }
          />
          <Route path="/register" element={<h1>Регистрация</h1>} />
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
        </Routes>
      </main>
    </>
  )
}
