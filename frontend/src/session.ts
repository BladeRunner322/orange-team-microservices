import { ApiError, requestJSON } from './api'

export const csrfHeaders = { 'X-CSRF-Protection': '1' }

let pendingRefresh: Promise<string | null> | undefined

export function readAccessToken(response: unknown): string {
  if (
    response && typeof response === 'object' &&
    'access_token' in response && typeof response.access_token === 'string' &&
    response.access_token.trim() !== ''
  ) {
    return response.access_token
  }
  throw new ApiError('response', 'Missing access token in session response')
}

export function refreshAccessToken(): Promise<string | null> {
  // Параллельные вызовы ждут один ответ, поскольку refresh cookie ротируется.
  pendingRefresh ??= requestJSON('/refresh', {
    method: 'POST',
    headers: csrfHeaders,
  }).then(readAccessToken).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      return null
    }
    throw error
  }).finally(() => {
    pendingRefresh = undefined
  })

  return pendingRefresh
}
