import { useEffect, useRef, useState } from 'react'
import { ApiError } from './api'
import type { components } from './gateway-api'
import { readProfileData, sexLabels } from './profile-data'
import type { ProfileData } from './profile-data'
import { ProfileDelete } from './profile-delete'
import { ProfileEditor } from './profile-editor'
import { SectionHeader } from './section-header'
import type { ProtectedRequest } from './session'
import './profile.css'

const formatNumber = new Intl.NumberFormat('ru-RU')
const formatDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' })

type Profile = ProfileData & Pick<components['schemas']['profiles.GetUserResponse'],
  'workout_score' | 'workout_score_available'>

type ProfileResult =
  | { status: 'ready'; profile: Profile }
  | { status: 'unavailable' | 'error' }

function readProfile(response: unknown): Profile {
  if (
    response && typeof response === 'object' &&
    'workout_score' in response && typeof response.workout_score === 'number' && Number.isInteger(response.workout_score) &&
    'workout_score_available' in response && typeof response.workout_score_available === 'boolean'
  ) {
    return {
      ...readProfileData(response),
      workout_score: response.workout_score,
      workout_score_available: response.workout_score_available,
    }
  }

  throw new ApiError('response', 'Invalid profile response')
}

export function ProfilePage({ request, suspended }: { request: ProtectedRequest; suspended: boolean }) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<ProfileResult | null>(null)
  const [deletionNotice, setDeletionNotice] = useState('')
  const deletionStatus = useRef<HTMLParagraphElement>(null)
  const loaded = result?.status === 'ready'

  useEffect(() => {
    if (suspended || loaded) {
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
  }, [request, suspended, attempt, loaded])

  useEffect(() => {
    if (deletionNotice && !suspended) {
      deletionStatus.current?.focus()
    }
  }, [deletionNotice, suspended])

  function retry() {
    setResult(null)
    setAttempt((previous) => previous + 1)
  }

  function updateProfile(data: ProfileData) {
    setDeletionNotice('')
    setResult((current) => current?.status === 'ready'
      ? { status: 'ready', profile: { ...current.profile, ...data } }
      : current)
  }

  function reloadAfterDeletion(message: string) {
    setDeletionNotice(message)
    retry()
  }

  return (
    <div className="profile">
      <SectionHeader title="Профиль" description="Данные аккаунта и очки за завершённые тренировки" />
      {deletionNotice && (
        <p className="profile-card" ref={deletionStatus} role="status" tabIndex={-1}>{deletionNotice}</p>
      )}
      {!result && <p className="profile-card" role="status">Загружаем профиль…</p>}
      {result?.status === 'ready' && (
        <ProfileDetails
          profile={result.profile}
          request={request}
          suspended={suspended}
          onSaved={updateProfile}
          onDeleted={reloadAfterDeletion}
        />
      )}
      {(result?.status === 'error' || result?.status === 'unavailable') && (
        <div className="profile-card profile-error">
          <p role="alert">
            {result.status === 'unavailable' ? 'Профиль временно недоступен.' : 'Не удалось загрузить профиль.'}
          </p>
          <button className="profile-button" type="button" onClick={retry}>Повторить</button>
        </div>
      )}
    </div>
  )
}

function ProfileDetails({ profile, request, suspended, onSaved, onDeleted }: {
  profile: Profile
  request: ProtectedRequest
  suspended: boolean
  onSaved: (data: ProfileData) => void
  onDeleted: (message: string) => void
}) {
  const [mode, setMode] = useState<'view' | 'editing' | 'saved'>('view')
  const editButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)

  useEffect(() => {
    if (mode !== 'editing' && wasEditing.current) {
      editButton.current?.focus()
    }
    wasEditing.current = mode === 'editing'
  }, [mode])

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
        {mode === 'editing' ? (
          <ProfileEditor
            profile={profile}
            request={request}
            onCancel={() => setMode('view')}
            onSaved={(data) => {
              onSaved(data)
              setMode('saved')
            }}
          />
        ) : (
          <>
            <dl className="profile-fields">
              {fields.map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value ?? <span className="profile-missing">Нет данных</span>}</dd>
                </div>
              ))}
            </dl>
            {!profile_completed && <p className="profile-hint">Для создания тренировки нужны все четыре поля.</p>}
            <div className="profile-actions">
              <button ref={editButton} className="profile-button" type="button" onClick={() => setMode('editing')}>
                Редактировать
              </button>
              {mode === 'saved' && <p role="status">Профиль сохранён.</p>}
            </div>
          </>
        )}
      </section>

      <section className="profile-card profile-score" aria-labelledby="profile-score-title">
        <h2 id="profile-score-title">Очки за тренировки</h2>
        {workout_score_available ? (
          <p className="profile-score-value">{formatNumber.format(workout_score)}</p>
        ) : (
          <p className="profile-score-unavailable" role="status">Очки временно недоступны</p>
        )}
      </section>

      {mode !== 'editing' && <ProfileDelete request={request} suspended={suspended} onDeleted={onDeleted} />}
    </div>
  )
}
