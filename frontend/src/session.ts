import { ApiError, requestJSON } from './api'

export const csrfHeaders = { 'X-CSRF-Protection': '1' }

export type ProtectedRequest = (
  path: `/${string}`,
  signal: AbortSignal,
  options?: { method: string; json?: unknown },
) => Promise<unknown>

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

export async function logout(): Promise<void> {
  // Дожидаемся ротации cookie, чтобы завершить уже обновлённую сессию.
  await pendingRefresh?.catch(() => undefined)
  try {
    await requestJSON('/logout', { method: 'POST', headers: csrfHeaders })
  } catch (error) {
    // Gateway возвращает 401, когда у браузера уже нет refresh cookie.
    if (!(error instanceof ApiError && error.status === 401)) {
      throw error
    }
  }
}
