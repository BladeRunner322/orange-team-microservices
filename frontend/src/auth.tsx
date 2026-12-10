import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ApiError, requestJSON } from './api'
import { Brand } from './brand'
import './login.css'

export type LoginAccount = {
  accessToken: string
  fullName: string | null
}

type AuthPageProps =
  | { mode: 'login'; onLogin: (account: LoginAccount) => void }
  | { mode: 'register' }

type RegistrationState = {
  email: string
  fullName: string
}

export function AuthPage(props: AuthPageProps) {
  const isRegister = props.mode === 'register'
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const pendingRequest = useRef<AbortController | null>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const registration = location.state?.registration as RegistrationState | undefined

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
        const response = await requestJSON('/register', {
          method: 'POST',
          json: { email, password, full_name: fullName },
          signal: controller.signal,
        })
        if (!controller.signal.aborted) {
          const registeredName = response && typeof response === 'object' &&
            'full_name' in response && typeof response.full_name === 'string'
            ? response.full_name.trim()
            : ''
          navigate('/login', {
            replace: true,
            state: { registration: { email, fullName: registeredName || fullName } },
          })
        }
      } else {
        const response = await requestJSON('/login', {
          method: 'POST',
          headers: { 'X-CSRF-Protection': '1' },
          json: { email, password },
          signal: controller.signal,
        })
        if (!controller.signal.aborted) {
          props.onLogin({
            accessToken: readAccessToken(response),
            fullName: registration?.email === email ? registration.fullName : null,
          })
          navigate('/leaderboard', { replace: true })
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
      <div className="login-panel">
        <Brand />
        <div className="login-content">
          <h1>{isRegister ? 'Регистрация' : 'Вход в приложение'}</h1>
          {!isRegister && registration && !errorMessage && (
            <p className="login-feedback" role="status">Аккаунт создан. Войдите с указанными почтой и паролем.</p>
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
              <Link to="/login">Ко входу</Link>
            ) : (
              <>
                <Link to="/leaderboard">Посмотреть рейтинг <span aria-hidden="true">→</span></Link>
                <Link to="/register">Регистрация</Link>
              </>
            )}
          </div>
        </div>
      </div>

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

function readAccessToken(response: unknown): string {
  if (
    response && typeof response === 'object' &&
    'access_token' in response && typeof response.access_token === 'string' &&
    response.access_token.trim() !== ''
  ) {
    return response.access_token
  }
  throw new ApiError('response', 'Missing access token in login response')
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
