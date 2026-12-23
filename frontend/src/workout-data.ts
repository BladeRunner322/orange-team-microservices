import { ApiError } from './api'

export const workoutStatusLabels = {
  planned: 'Запланирована',
  in_progress: 'В процессе',
  completed: 'Завершена',
  cancelled: 'Отменена',
}

type WorkoutStatus = keyof typeof workoutStatusLabels

export type Workout = {
  id: string
  status: WorkoutStatus
  workout_score: number
  intensity: number | null
  created_at: string
  is_deleted: boolean
}

export const formatWorkoutDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short' })
export const formatWorkoutScore = new Intl.NumberFormat('ru-RU')

export function workoutPath(id: string): `/workouts/${string}` {
  return `/workouts/${encodeURIComponent(id)}`
}

function isWorkoutStatus(value: unknown): value is WorkoutStatus {
  return typeof value === 'string' && Object.hasOwn(workoutStatusLabels, value)
}

export function readWorkout(value: unknown): Workout {
  if (value && typeof value === 'object') {
    const { id, status, workout_score, intensity, created_at, is_deleted } = value as Record<string, unknown>
    if (
      typeof id === 'string' && id !== '' &&
      isWorkoutStatus(status) &&
      typeof workout_score === 'number' && Number.isInteger(workout_score) && workout_score >= 0 &&
      (intensity === null || (
        typeof intensity === 'number' && Number.isInteger(intensity) && intensity >= 1 && intensity <= 10
      )) &&
      typeof created_at === 'string' && Number.isFinite(Date.parse(created_at)) &&
      typeof is_deleted === 'boolean'
    ) {
      return { id, status, workout_score, intensity, created_at, is_deleted }
    }
  }
  throw new ApiError('response', 'Invalid workout response')
}

export function readWorkouts(value: unknown): Workout[] {
  if (!Array.isArray(value)) {
    throw new ApiError('response', 'Invalid workouts response')
  }
  return value.map(readWorkout)
}

export function workoutMutationError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 404) return 'Тренировка не найдена. Вернитесь к списку тренировок.'
    if (error.status === 503) return 'Сервис тренировок временно недоступен. Попробуйте ещё раз.'
  }
  return fallback
}
