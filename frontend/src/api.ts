type ApiErrorKind = 'http' | 'network' | 'response'

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'ApiError'
  }
}

type ApiRequestOptions = Omit<RequestInit, 'body'> & { json?: unknown; accessToken?: string }

// Отправляет запрос к Gateway. Формат ответа проверяет вызывающий код.
export async function requestJSON(path: `/${string}`, options: ApiRequestOptions = {}): Promise<unknown> {
  const { json, accessToken, ...init } = options
  const headers = new Headers(init.headers)
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }
  if (json !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }
  const body = JSON.stringify(json)

  let response: Response
  let text: string
  try {
    response = await fetch(`/api${path}`, { ...init, headers, body })
    text = await response.text()
  } catch (cause) {
    if (init.signal?.aborted) {
      throw cause
    }
    throw new ApiError('network', 'Network request failed', undefined, { cause })
  }

  let data: unknown
  try {
    data = text === '' ? undefined : JSON.parse(text)
  } catch (cause) {
    if (response.ok) {
      throw new ApiError('response', 'Invalid JSON response', response.status, { cause })
    }
  }

  if (!response.ok) {
    const message = getErrorMessage(data) ?? `HTTP ${response.status}`
    throw new ApiError('http', message, response.status)
  }

  return data
}

function getErrorMessage(data: unknown): string | undefined {
  if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') {
    return data.error || undefined
  }
}
