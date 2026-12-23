import { ApiError } from './api'

export type HabitFields = {
  name: string
  description: string
}

export type Habit = HabitFields & {
  id: string
  is_deleted: boolean
  completed_today: boolean
}

export function habitPath(id: string): `/habits/${string}` {
  return `/habits/${encodeURIComponent(id)}`
}

export function readHabit(value: unknown): Habit {
  if (
    value && typeof value === 'object' &&
    'id' in value && typeof value.id === 'string' && value.id !== '' &&
    'name' in value && typeof value.name === 'string' &&
    'description' in value && typeof value.description === 'string' &&
    'is_deleted' in value && typeof value.is_deleted === 'boolean' &&
    'completed_today' in value && typeof value.completed_today === 'boolean'
  ) {
    return {
      id: value.id,
      name: value.name,
      description: value.description,
      is_deleted: value.is_deleted,
      completed_today: value.completed_today,
    }
  }
  throw new ApiError('response', 'Invalid habit response')
}

export function readHabits(value: unknown): Habit[] {
  if (!Array.isArray(value)) {
    throw new ApiError('response', 'Invalid habits response')
  }
  return value.map(readHabit)
}

export function habitMutationError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 404) return 'Привычка не найдена. Вернитесь к списку привычек.'
    if (error.status === 503) return 'Сервис привычек временно недоступен. Попробуйте ещё раз.'
  }
  return fallback
}
