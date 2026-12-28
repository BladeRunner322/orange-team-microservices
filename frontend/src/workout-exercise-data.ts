import { ApiError } from './api'
import type { components } from './gateway-api'
import { workoutPath } from './workout-data'

export const parameterFields = {
  weight: { label: 'Вес (кг)', max: 1000 },
  sets: { label: 'Подходы', max: 100 },
  reps: { label: 'Повторения', max: 1000 },
  duration: { label: 'Длительность (с)', max: 86400 },
}

export const fieldsByType = {
  weight: ['weight', 'sets', 'reps'],
  duration: ['duration'],
} as const

export type ExerciseParameter = keyof typeof parameterFields

type WorkoutExerciseResponse = components['schemas']['workouts.WorkoutExerciseResponse']

export type WorkoutExercise = Pick<WorkoutExerciseResponse, 'id' | 'exercise_id' | 'completed' | ExerciseParameter> & (
  | { type: 'weight'; weight: number; sets: number; reps: number; duration: null }
  | { type: 'duration'; weight: null; sets: null; reps: null; duration: number }
)

export type WorkoutExercisesResult = { data: WorkoutExercise[] } | { error: string } | null

export function workoutExercisesPath(id: string): `/workouts/${string}/exercises` {
  return `${workoutPath(id)}/exercises`
}

export function workoutExercisePath(workoutId: string, entryId: string): `/workouts/${string}/exercises/${string}` {
  return `${workoutExercisesPath(workoutId)}/${encodeURIComponent(entryId)}`
}

function isValidParameter(value: unknown, field: ExerciseParameter): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= parameterFields[field].max
}

export function readWorkoutExercise(value: unknown): WorkoutExercise {
  if (value && typeof value === 'object') {
    const { id, exercise_id, weight, sets, reps, duration, completed } = value as Record<string, unknown>
    if (typeof id === 'string' && id && typeof exercise_id === 'string' && exercise_id && typeof completed === 'boolean') {
      if (weight === null && sets === null && reps === null && isValidParameter(duration, 'duration')) {
        return { id, exercise_id, type: 'duration', weight, sets, reps, duration, completed }
      }
      if (duration === null && isValidParameter(weight, 'weight') && isValidParameter(sets, 'sets') && isValidParameter(reps, 'reps')) {
        return { id, exercise_id, type: 'weight', weight, sets, reps, duration, completed }
      }
    }
  }
  throw new ApiError('response', 'Invalid workout exercise response')
}

export function readWorkoutExercises(value: unknown): WorkoutExercise[] {
  if (!Array.isArray(value)) {
    throw new ApiError('response', 'Invalid workout exercises response')
  }
  return value.map(readWorkoutExercise)
}

export function workoutExerciseError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      if (error.message === 'cannot modify workout exercise in terminal status') {
        return 'Состав этой тренировки уже закрыт для изменений.'
      }
      return 'Проверьте параметры упражнения и попробуйте ещё раз.'
    }
    if (error.status === 404) return 'Тренировка или упражнение недоступны.'
    if (error.status === 409) return 'Данные изменились во время сохранения. Попробуйте ещё раз.'
    if (error.status === 503) return 'Сервис временно недоступен. Попробуйте ещё раз.'
  }
  return fallback
}
