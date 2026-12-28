import { ApiError } from './api'
import type { components } from './gateway-api'

export type Habit = Pick<components['schemas']['habits.HabitResponse'],
  'id' | 'name' | 'description' | 'is_deleted' | 'completed_today' | 'streak'>

export const formatDays = new Intl.NumberFormat('ru-RU', { style: 'unit', unit: 'day', unitDisplay: 'long' })

export function todayUTC(): string {
  return new Date().toISOString().slice(0, 10)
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
    'completed_today' in value && typeof value.completed_today === 'boolean' &&
    'streak' in value && typeof value.streak === 'number' && Number.isInteger(value.streak) && value.streak >= 0
  ) {
    return {
      id: value.id,
      name: value.name,
      description: value.description,
      is_deleted: value.is_deleted,
      completed_today: value.completed_today,
      streak: value.streak,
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

export function readCompletionDates(value: unknown): components['schemas']['habits.CompletionResponse']['date'][] {
  if (!Array.isArray(value)) {
    throw new ApiError('response', 'Invalid habit completions response')
  }
  return value.map((entry: unknown) => {
    if (entry && typeof entry === 'object' && 'date' in entry &&
      typeof entry.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
      const date = new Date(entry.date)
      if (Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === entry.date) {
        return entry.date
      }
    }
    throw new ApiError('response', 'Invalid habit completion date')
  })
}

export function habitMutationError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 404) return 'Привычка не найдена. Вернитесь к списку привычек.'
    if (error.status === 503) return 'Сервис привычек временно недоступен. Попробуйте ещё раз.'
  }
  return fallback
}
