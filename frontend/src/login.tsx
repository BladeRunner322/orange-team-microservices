import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Brand } from './brand'
import './login.css'

export function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const navigate = useNavigate()

  function submitPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate('/leaderboard')
  }

  return (
    <main className="login">
      <div className="login-panel">
        <Brand />
        <div className="login-content">
          <h1>Вход в приложение</h1>
          <p>Это превью. Для входа используй любые тестовые данные.</p>

          <form className="login-form" onSubmit={submitPreview}>
            <label htmlFor="login-email">Электронная почта</label>
            <input id="login-email" type="email" placeholder="name@example.com" autoComplete="email" required />
            <label htmlFor="login-password">Пароль</label>
            <div className="login-password">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                aria-controls="login-password"
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? 'Скрыть' : 'Показать'}
              </button>
            </div>
            <button className="login-submit" type="submit">Войти в демо</button>
          </form>

          <div className="login-links">
            <Link to="/leaderboard">Посмотреть рейтинг <span aria-hidden="true">→</span></Link>
            <Link to="/register">Регистрация</Link>
          </div>
        </div>
      </div>

      <div className="login-visual">
        <p>Тренировки,<br /> привычки и<br /> рейтинг</p>
      </div>
    </main>
  )
}
