import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from './api'
import { BirthDateField, formatBirthDateInput, parseBirthDateInput } from './profile-birth-date'
import { readProfileData, sexLabels } from './profile-data'
import type { ProfileData, ProfilePatch } from './profile-data'
import type { ProtectedRequest } from './session'

export function ProfileEditor({ profile, request, onCancel, onSaved }: {
  profile: ProfileData
  request: ProtectedRequest
  onCancel: () => void
  onSaved: (data: ProfileData) => void
}) {
  const [draft, setDraft] = useState({
    sex: profile.sex ?? '',
    birth_date: formatBirthDateInput(profile.birth_date ?? ''),
    height_cm: profile.height_cm?.toString() ?? '',
    weight_kg: profile.weight_kg?.toString().replace('.', ',') ?? '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const pendingRequest = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => pendingRequest.current?.abort()
  }, [])

  const sex = draft.sex === 'male' || draft.sex === 'female' ? draft.sex : null
  const birthDate = parseBirthDateInput(draft.birth_date)
  const heightText = draft.height_cm.trim()
  const weightText = draft.weight_kg.trim()
  const height = heightText === '' ? null : Number(heightText)
  const weight = weightText === '' ? null : Number(weightText.replace(',', '.'))
  const validHeight = height === null || (/^\d+$/.test(heightText) && Number.isSafeInteger(height))
  const validWeight = weight === null || (/^\d+(?:[,.]\d+)?$/.test(weightText) && Number.isFinite(weight))
  const patch: ProfilePatch = {}
  if (sex !== (profile.sex ?? null)) patch.sex = sex
  if (birthDate !== undefined && birthDate !== (profile.birth_date ?? null)) patch.birth_date = birthDate
  if (height !== (profile.height_cm ?? null)) patch.height_cm = height
  if (weight !== (profile.weight_kg ?? null)) patch.weight_kg = weight
  const hasChanges = birthDate === undefined || !validHeight || !validWeight || Object.keys(patch).length > 0

  function changeField(field: keyof typeof draft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
    setErrorMessage('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pendingRequest.current || !hasChanges) {
      return
    }

    if (birthDate === undefined) {
      setErrorMessage('Введите корректную дату рождения в формате ДД.ММ.ГГГГ.')
      return
    }

    if (!validHeight) {
      setErrorMessage('Введите рост целым числом в сантиметрах.')
      return
    }

    if (!validWeight) {
      setErrorMessage('Введите вес числом в килограммах.')
      return
    }

    const controller = new AbortController()
    pendingRequest.current = controller
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      const response = await request('/users/me', controller.signal, { method: 'PATCH', json: patch })
      if (!controller.signal.aborted) {
        onSaved(readProfileData(response))
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setErrorMessage(saveErrorMessage(error))
      }
    } finally {
      pendingRequest.current = null
      if (!controller.signal.aborted) {
        setIsSubmitting(false)
      }
    }
  }

  return (
    <form className="profile-editor" aria-label="Редактирование профиля" onSubmit={submit}>
      <fieldset disabled={isSubmitting}>
        <div className="profile-inputs">
          <div className="profile-input">
            <label htmlFor="profile-sex">Пол</label>
            <select id="profile-sex" autoFocus value={draft.sex} onChange={(event) => changeField('sex', event.currentTarget.value)}>
              <option value="">Не указано</option>
              <option value="male">{sexLabels.male}</option>
              <option value="female">{sexLabels.female}</option>
            </select>
          </div>
          <BirthDateField value={draft.birth_date} onChange={(value) => changeField('birth_date', value)} />
          <div className="profile-input">
            <label htmlFor="profile-height">Рост, см</label>
            <input
              id="profile-height"
              inputMode="numeric"
              value={draft.height_cm}
              onChange={(event) => changeField('height_cm', event.currentTarget.value)}
            />
          </div>
          <div className="profile-input">
            <label htmlFor="profile-weight">Вес, кг</label>
            <input
              id="profile-weight"
              inputMode="decimal"
              value={draft.weight_kg}
              onChange={(event) => changeField('weight_kg', event.currentTarget.value)}
            />
          </div>
        </div>
        <p className="profile-hint">Пустое поле при сохранении удаляет его значение из профиля.</p>
        {errorMessage && <p className="profile-save-error" role="alert">{errorMessage}</p>}
        <div className="profile-actions">
          <button className="profile-button profile-save" type="submit" disabled={!hasChanges}>
            {isSubmitting ? 'Сохраняем…' : 'Сохранить'}
          </button>
          <button className="profile-button" type="button" onClick={onCancel}>Отмена</button>
        </div>
      </fieldset>
    </form>
  )
}

function saveErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      switch (error.message) {
        case 'invalid sex': return 'Выберите пол из списка.'
        case 'invalid birth_date': return 'Проверьте дату рождения. Минимальный год — 1900, минимальный возраст — 12 лет.'
        case 'invalid height': return 'Введите рост от 140 до 210 см.'
        case 'invalid weight': return 'Введите вес от 40 до 150 кг с шагом 0,1 кг.'
        default: return 'Проверьте значения полей профиля.'
      }
    }
    if (error.status === 404) {
      return 'Профиль не найден. Обновите страницу, чтобы снова открыть профиль.'
    }
    if (error.status === 429) {
      return 'Слишком много запросов. Попробуйте чуть позже.'
    }
  }
  return 'Не удалось сохранить профиль. Попробуйте ещё раз.'
}
