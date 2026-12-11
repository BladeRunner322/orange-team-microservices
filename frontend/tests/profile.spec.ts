import { expect, test } from '@playwright/test'

const emptyProfile = {
  user_id: '9ab37424-ce64-4904-a5fb-7c63fb166c4e',
  created_at: '2026-12-10T09:00:00Z',
  profile_completed: false,
  workout_score: 0,
  workout_score_available: true,
}

const completedProfile = {
  ...emptyProfile,
  sex: 'female',
  birth_date: '1997-03-12',
  height_cm: 172,
  weight_kg: 64.5,
  updated_at: '2026-12-10T10:00:00Z',
  profile_completed: true,
  workout_score: 1248,
}

test.use({ timezoneId: 'America/Los_Angeles' })

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: 'test-token' } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Мария Иванова' } }))
})

test('заполненный профиль показывает поля и очки из Gateway', async ({ page }) => {
  await page.route('**/api/users/me', (route) => {
    expect(route.request().method()).toBe('GET')
    expect(route.request().headers().authorization).toBe('Bearer test-token')
    return route.fulfill({ json: completedProfile })
  })

  await page.goto('/app/profile')

  await expect(page.getByRole('link', { name: 'Профиль' })).toHaveAttribute('aria-current', 'page')
  const details = page.getByRole('region', { name: 'Личные данные' })
  await expect(details.getByText('Профиль заполнен', { exact: true })).toBeVisible()
  await expect(details.locator('dd')).toHaveText(['Женский', '12 марта 1997 г.', '172 см', '64,5 кг'])
  await expect(details.locator('time')).toHaveAttribute('datetime', completedProfile.birth_date)
  const score = page.getByRole('region', { name: 'Очки за тренировки' })
  await expect(score.getByText(new Intl.NumberFormat('ru-RU').format(1248), { exact: true })).toBeVisible()
})

test('пустой профиль показывает доступный нулевой балл', async ({ page }) => {
  await page.route('**/api/users/me', (route) => route.fulfill({ json: emptyProfile }))

  await page.goto('/app/profile')

  await expect(page.getByText('Профиль не заполнен')).toBeVisible()
  await expect(page.getByText('Нет данных', { exact: true })).toHaveCount(4)
  const score = page.getByRole('region', { name: 'Очки за тренировки' })
  await expect(score.getByText('0', { exact: true })).toBeVisible()
  await expect(score.getByRole('status')).toHaveCount(0)
})

test('на телефоне данные профиля видны при недоступных очках', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.route('**/api/users/me', (route) => route.fulfill({ json: {
    ...emptyProfile,
    sex: 'female',
    birth_date: '1997-03-12',
    workout_score_available: false,
  } }))

  await page.goto('/app/profile')

  const details = page.getByRole('region', { name: 'Личные данные' })
  await expect(details.locator('dd')).toHaveText(['Женский', '12 марта 1997 г.', 'Нет данных', 'Нет данных'])
  const score = page.getByRole('region', { name: 'Очки за тренировки' })
  await expect(score.getByRole('status')).toHaveText('Очки временно недоступны')
  await expect(score.getByText('0', { exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('после 503 можно повторить загрузку профиля', async ({ page }) => {
  await page.route('**/api/users/me', (route) => route.fulfill({ status: 503 }))

  await page.goto('/app/profile')

  await expect(page.getByRole('alert')).toHaveText('Профиль временно недоступен.')
  await page.route('**/api/users/me', (route) => route.fulfill({ json: completedProfile }))
  await page.getByRole('button', { name: 'Повторить' }).click()
  await expect(page.getByText('Профиль заполнен', { exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('после 401 профиль загружается с обновлённым access token', async ({ page }) => {
  let refreshRequests = 0
  const profileTokens: (string | undefined)[] = []
  await page.route('**/api/refresh', (route) => {
    refreshRequests++
    return route.fulfill({ json: { access_token: refreshRequests === 1 ? 'expired-token' : 'renewed-token' } })
  })
  await page.route('**/api/users/me', (route) => {
    const token = route.request().headers().authorization
    profileTokens.push(token)
    return token === 'Bearer renewed-token'
      ? route.fulfill({ json: completedProfile })
      : route.fulfill({ status: 401 })
  })

  await page.goto('/app/profile')

  await expect(page.getByText('Профиль заполнен', { exact: true })).toBeVisible()
  // StrictMode может начать и отменить первый запрос при монтировании экрана.
  expect(profileTokens).toContain('Bearer expired-token')
  expect(profileTokens.filter((token) => token === 'Bearer renewed-token')).toHaveLength(1)
  expect(profileTokens.at(-1)).toBe('Bearer renewed-token')
  expect(refreshRequests).toBe(2)
})
