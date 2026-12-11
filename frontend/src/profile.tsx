import { useEffect, useState } from 'react'
import { ApiError } from './api'
import type { ProtectedRequest } from './session'
import './profile.css'

const sexLabels = { male: 'Мужской', female: 'Женский' }
const formatNumber = new Intl.NumberFormat('ru-RU')
const formatDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' })

type Profile = {
  sex?: keyof typeof sexLabels
  birth_date?: string
  height_cm?: number
  weight_kg?: number
  profile_completed: boolean
  workout_score: number
  workout_score_available: boolean
}

type ProfileResult =
  | { status: 'ready'; profile: Profile }
  | { status: 'unavailable' | 'error' }

function readProfile(response: unknown): Profile {
  if (response && typeof response === 'object') {
    const {
      sex, birth_date, height_cm, weight_kg, profile_completed, workout_score, workout_score_available,
    } = response as Record<string, unknown>

    if (
      (sex === undefined || sex === 'male' || sex === 'female') &&
      (birth_date === undefined || (
        typeof birth_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(birth_date) && Number.isFinite(Date.parse(birth_date))
      )) &&
      (height_cm === undefined || (typeof height_cm === 'number' && Number.isInteger(height_cm))) &&
      (weight_kg === undefined || (typeof weight_kg === 'number' && Number.isFinite(weight_kg))) &&
      typeof profile_completed === 'boolean' &&
      typeof workout_score === 'number' && Number.isInteger(workout_score) &&
      typeof workout_score_available === 'boolean'
    ) {
      return { sex, birth_date, height_cm, weight_kg, profile_completed, workout_score, workout_score_available }
    }
  }

  throw new ApiError('response', 'Invalid profile response')
}

export function ProfilePage({ request, suspended }: { request: ProtectedRequest; suspended: boolean }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<ProfileResult | null>(null)

  useEffect(() => {
    if (suspended) {
      setResult(null)
      return
    }

    const controller = new AbortController()
    request('/users/me', controller.signal)
      .then(readProfile)
      .then((profile) => {
        if (!controller.signal.aborted) {
          setResult({ status: 'ready', profile })
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          const status = error instanceof ApiError && error.status === 503 ? 'unavailable' : 'error'
          setResult({ status })
        }
      })

    return () => controller.abort()
  }, [request, suspended, attempt])

  function retry() {
    setResult(null)
    setAttempt((previous) => previous + 1)
  }

  return (
    <div className="profile">
      <h1>Профиль</h1>
      {!result && <p className="profile-card" role="status">Загружаем профиль…</p>}
      {result?.status === 'ready' && <ProfileDetails profile={result.profile} />}
      {(result?.status === 'error' || result?.status === 'unavailable') && (
        <div className="profile-card profile-error">
          <p role="alert">
            {result.status === 'unavailable' ? 'Профиль временно недоступен.' : 'Не удалось загрузить профиль.'}
          </p>
          <button type="button" onClick={retry}>Повторить</button>
        </div>
      )}
    </div>
  )
}

function ProfileDetails({ profile }: { profile: Profile }) {
  const { sex, birth_date, height_cm, weight_kg, profile_completed, workout_score, workout_score_available } = profile
  const fields = [
    { label: 'Пол', value: sex && sexLabels[sex] },
    {
      label: 'Дата рождения',
      value: birth_date && <time dateTime={birth_date}>{formatDate.format(new Date(birth_date))}</time>,
    },
    { label: 'Рост', value: height_cm !== undefined ? `${formatNumber.format(height_cm)} см` : undefined },
    { label: 'Вес', value: weight_kg !== undefined ? `${formatNumber.format(weight_kg)} кг` : undefined },
  ]

  return (
    <div className="profile-overview">
      <section className="profile-card profile-details" aria-labelledby="profile-details-title">
        <div className="profile-details-header">
          <h2 id="profile-details-title">Личные данные</h2>
          <p className="profile-completion" data-complete={profile_completed}>
            {profile_completed ? 'Профиль заполнен' : 'Профиль не заполнен'}
          </p>
        </div>
        <dl className="profile-fields">
          {fields.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value ?? <span className="profile-missing">Нет данных</span>}</dd>
            </div>
          ))}
        </dl>
        {!profile_completed && <p className="profile-hint">Для создания тренировки нужны все четыре поля.</p>}
      </section>

      <section className="profile-card profile-score" aria-labelledby="profile-score-title">
        <h2 id="profile-score-title">Очки за тренировки</h2>
        {workout_score_available ? (
          <p className="profile-score-value">{formatNumber.format(workout_score)}</p>
        ) : (
          <p className="profile-score-unavailable" role="status">Очки временно недоступны</p>
        )}
      </section>
    </div>
  )
}
