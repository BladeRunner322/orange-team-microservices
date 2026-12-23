import { ApiError } from './api'

export const exerciseTypeLabels = {
  weight: 'Силовое',
  duration: 'На время',
}

export const maxExerciseDifficulty = 10

export type Exercise = {
  id: string
  name: string
  description: string
  difficulty: number
  type: keyof typeof exerciseTypeLabels
  is_deleted: boolean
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
