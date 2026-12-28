import { ApiError } from './api'
import type { components } from './gateway-api'

export const exerciseTypeLabels = {
  weight: 'Силовое',
  duration: 'На время',
}

export const maxExerciseDifficulty = 10

export type Exercise = Pick<components['schemas']['exercises.ExerciseResponse'],
  'id' | 'name' | 'description' | 'difficulty' | 'type' | 'is_deleted'>

export function exercisePath(id: string): `/exercises/${string}` {
  return `/exercises/${encodeURIComponent(id)}`
}

export function exerciseMutationError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 400:
        if (error.message === 'invalid name') return 'Проверьте символы в названии упражнения.'
        if (error.message === 'invalid description') return 'Проверьте символы в описании. Введите его без переносов строк.'
        return 'Проверьте данные упражнения и попробуйте ещё раз.'
      case 403: return 'У вас нет прав на управление каталогом упражнений.'
      case 404: return 'Упражнение не найдено или удалено.'
      case 409: return 'В каталоге уже есть упражнение с таким названием.'
      case 503: return 'Каталог упражнений временно недоступен. Попробуйте ещё раз.'
    }
  }
  return fallback
}

function isExercise(value: unknown): value is Exercise {
  return !!value && typeof value === 'object' &&
    'id' in value && typeof value.id === 'string' && value.id !== '' &&
    'name' in value && typeof value.name === 'string' &&
    'description' in value && typeof value.description === 'string' &&
    'difficulty' in value && typeof value.difficulty === 'number' && Number.isInteger(value.difficulty) &&
    value.difficulty >= 1 && value.difficulty <= maxExerciseDifficulty &&
    'type' in value && (value.type === 'weight' || value.type === 'duration') &&
    'is_deleted' in value && typeof value.is_deleted === 'boolean'
}

export function readExercise(response: unknown): Exercise {
  if (isExercise(response)) {
    return response
  }
  throw new ApiError('response', 'Invalid exercise response')
}

export function readExercises(response: unknown): Exercise[] {
  if (Array.isArray(response) && response.every(isExercise)) {
    return response
  }
  throw new ApiError('response', 'Invalid exercise list response')
}
