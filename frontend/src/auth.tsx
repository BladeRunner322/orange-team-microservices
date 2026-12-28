import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ApiError, requestJSON } from './api'
import { Brand } from './brand'
import type { components } from './gateway-api'
import { csrfHeaders, readAccessToken } from './session'
import './login.css'

type AuthPageProps =
  | { mode: 'login'; onLogin: (accessToken: string) => void; retryLogout?: () => void }
  | { mode: 'register' }

export function AuthPage(props: AuthPageProps) {
  const isRegister = props.mode === 'register'
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const pendingRequest = useRef<AbortController | null>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const registered = location.state?.registered === true

  useEffect(() => {
    return () => pendingRequest.current?.abort()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pendingRequest.current) {
      return
    }

    setErrorMessage('')
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim().toLowerCase()
    const password = String(form.get('password') ?? '')
    const fullName = String(form.get('full_name') ?? '').trim()
    const nameLength = Array.from(fullName).length
    if (isRegister && (nameLength < 2 || nameLength > 100)) {
      setErrorMessage('Введите имя длиной от 2 до 100 символов.')
      return
    }

    const controller = new AbortController()
    pendingRequest.current = controller
    setIsSubmitting(true)

    try {
      if (props.mode === 'register') {
        await requestJSON('/register', {
          method: 'POST',
          json: { email, password, full_name: fullName } satisfies components['schemas']['auth.RegisterRequest'],
          signal: controller.signal,
        })
        if (!controller.signal.aborted) {
          navigate('/login', {
            replace: true,
            state: { registered: true, returnTo: location.state?.returnTo },
          })
        }
      } else {
        const response = await requestJSON('/login', {
          method: 'POST',
          headers: csrfHeaders,
          json: { email, password } satisfies components['schemas']['auth.LoginRequest'],
          signal: controller.signal,
        })
        if (!controller.signal.aborted) {
          props.onLogin(readAccessToken(response))
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setErrorMessage(authErrorMessage(error))
      }
    } finally {
      pendingRequest.current = null
      if (!controller.signal.aborted) {
        setIsSubmitting(false)
      }
    }
  }

  return (
    <main className="login">
      <section className="login-panel" aria-labelledby="auth-title">
        <Brand />
        <div className="login-content">
          <h1 id="auth-title">{isRegister ? 'Регистрация' : 'Вход в приложение'}</h1>
          {!isRegister && <p className="login-intro">Ваши тренировки, привычки и место в рейтинге.</p>}
          {!isRegister && registered && !errorMessage && (
            <p className="login-feedback" role="status">Аккаунт создан. Войдите с указанными почтой и паролем.</p>
          )}
          {props.mode === 'login' && props.retryLogout && (
            <div>
              <p className="login-error" role="alert">Сервер не подтвердил выход из аккаунта.</p>
              <button className="login-retry-logout" type="button" onClick={props.retryLogout}>
                Повторить выход
              </button>
            </div>
          )}

          <form
            className="login-form"
            onSubmit={submit}
            onInvalid={localizeValidation}
            onInput={({ target }) => {
              if (target instanceof HTMLInputElement) {
                target.setCustomValidity('')
              }
            }}
          >
            {isRegister && (
              <>
                <label htmlFor="auth-name">Имя</label>
                <input id="auth-name" name="full_name" autoComplete="name" required />
              </>
            )}
            <label htmlFor="auth-email">Электронная почта</label>
            <input id="auth-email" name="email" type="email" placeholder="name@example.com" autoComplete="email" required />
            <label htmlFor="auth-password">{isRegister ? 'Пароль (от 8 символов)' : 'Пароль'}</label>
            <div className="login-password">
              <input
                id="auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                minLength={isRegister ? 8 : undefined}
                required
              />
              <button
                type="button"
                aria-controls="auth-password"
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? 'Скрыть' : 'Показать'}
              </button>
            </div>
            {errorMessage && <p className="login-error" role="alert">{errorMessage}</p>}
            <button className="login-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Отправляем…' : isRegister ? 'Зарегистрироваться' : 'Войти'}
            </button>
          </form>

          <div className="login-links">
            {isRegister ? (
              <Link to="/login" state={{ returnTo: location.state?.returnTo }}>Ко входу</Link>
            ) : (
              <Link to="/register" state={{ returnTo: location.state?.returnTo }}>Регистрация</Link>
            )}
          </div>
        </div>
      </section>

      <div className="login-visual">
        <p>Тренировки,<br /> привычки и<br /> рейтинг</p>
      </div>
    </main>
  )
}

function localizeValidation({ target }: FormEvent<HTMLFormElement>) {
  if (!(target instanceof HTMLInputElement)) {
    return
  }

  if (target.validity.valueMissing) {
    switch (target.name) {
      case 'full_name':
        target.setCustomValidity('Введите имя.')
        break
      case 'email':
        target.setCustomValidity('Введите адрес электронной почты.')
        break
      case 'password':
        target.setCustomValidity('Введите пароль.')
        break
    }
  } else if (target.validity.typeMismatch && target.name === 'email') {
    target.setCustomValidity('Введите корректный адрес электронной почты.')
  } else if (target.validity.tooShort && target.name === 'password') {
    target.setCustomValidity('Введите пароль длиной от 8 символов.')
  }
}

function authErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.kind === 'network') {
      return 'Не удалось связаться с сервером. Попробуйте ещё раз.'
    }
    switch (error.status) {
      case 400:
        if (error.message.includes('.Email') || error.message === 'invalid email') {
          return 'Введите корректный адрес электронной почты.'
        }
        if (error.message.includes('.FullName') || error.message === 'invalid full name') {
          return 'Введите имя длиной от 2 до 100 символов.'
        }
        if (error.message.includes('password must be at least')) {
          return 'Введите пароль длиной от 8 символов.'
        }
        return 'Проверьте правильность заполнения полей.'
      case 401:
        return 'Неверный email или пароль.'
      case 409:
        return 'Этот email уже зарегистрирован.'
      case 429:
        return 'Слишком много попыток. Попробуйте чуть позже.'
    }
  }
  return 'Не удалось выполнить запрос. Попробуйте ещё раз.'
}
