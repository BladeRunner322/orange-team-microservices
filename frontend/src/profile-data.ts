import { ApiError } from './api'
import type { components } from './gateway-api'

export const sexLabels = { male: 'Мужской', female: 'Женский' }

type ProfileResponse = components['schemas']['profiles.GetUserResponse'] | components['schemas']['profiles.UserProfileResponse']

export type ProfileData = Pick<ProfileResponse, 'sex' | 'birth_date' | 'height_cm' | 'weight_kg' | 'profile_completed'>
export type ProfilePatch = components['schemas']['profiles.PatchUserRequest']

export function readProfileData(response: unknown): ProfileData {
  if (response && typeof response === 'object') {
    const { sex, birth_date, height_cm, weight_kg, profile_completed } = response as Record<string, unknown>

    if (
      (sex === undefined || sex === 'male' || sex === 'female') &&
      (birth_date === undefined || (
        typeof birth_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(birth_date) && Number.isFinite(Date.parse(birth_date))
      )) &&
      (height_cm === undefined || (typeof height_cm === 'number' && Number.isInteger(height_cm))) &&
      (weight_kg === undefined || (typeof weight_kg === 'number' && Number.isFinite(weight_kg))) &&
      typeof profile_completed === 'boolean'
    ) {
      return { sex, birth_date, height_cm, weight_kg, profile_completed }
    }
  }

  throw new ApiError('response', 'Invalid profile response')
}
