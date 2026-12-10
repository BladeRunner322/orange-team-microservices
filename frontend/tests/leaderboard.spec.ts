import { expect, test } from '@playwright/test'

const daily = {
  period_start: '2026-12-10T00:00:00Z',
  period_end: '2026-12-11T00:00:00Z',
  updated_at: '2026-12-10T10:29:00Z',
  entries: [
    { rank: 1, user_id: '9ab37424-ce64-4904-a5fb-7c63fb166c4e', full_name: 'Мария Иванова', score: 1011 },
  ],
}

const weekly = {
  ...daily,
  period_start: '2026-12-07T00:00:00Z',
  period_end: '2026-12-14T00:00:00Z',
  entries: [{ ...daily.entries[0], full_name: 'Иван Петров', score: 1250 }],
}

const monthly = {
  ...daily,
  period_start: '2026-12-01T00:00:00Z',
  period_end: '2027-01-01T00:00:00Z',
  entries: [{ ...daily.entries[0], full_name: 'Анна Смирнова', score: 1750 }],
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: 'test-token' } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Тестовый аккаунт' } }))
})

test('дневной рейтинг показывает место, имя, очки и даты из Gateway', async ({ page }) => {
  await page.route('**/api/leaderboard/daily', (route) => {
    expect(route.request().headers().authorization).toBe('Bearer test-token')
    return route.fulfill({ json: daily })
  })

  await page.goto('/app/leaderboard')

  await expect(page.getByRole('button', { name: 'День' })).toHaveAttribute('aria-pressed', 'true')
  const table = page.getByRole('table', { name: 'Таблица лидеров' })
  const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Мария Иванова' }) })
  await expect(row.getByRole('rowheader')).toHaveAccessibleName('Мария Иванова')
  await expect(row.getByRole('cell')).toHaveText(['1', new Intl.NumberFormat('ru-RU').format(1011)])

  const times = page.locator('.ranking-content time')
  await expect(times.nth(0)).toHaveAttribute('datetime', daily.period_start)
  await expect(times.nth(1)).toHaveAttribute('datetime', daily.period_end)
  await expect(times.nth(2)).toHaveAttribute('datetime', daily.updated_at)
})

test('пустой рейтинг показывает сообщение', async ({ page }) => {
  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({ json: { ...daily, entries: [] } }))

  await page.goto('/app/leaderboard')

  await expect(page.getByRole('status')).toHaveText('За этот период пока нет участников.')
  await expect(page.getByRole('table')).toHaveCount(0)
})

test('после 503 можно повторить запрос выбранного периода', async ({ page }) => {
  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({ json: daily }))
  await page.route('**/api/leaderboard/weekly', (route) => route.fulfill({ json: weekly }))
  await page.route('**/api/leaderboard/weekly', (route) => route.fulfill({
    status: 503,
    json: { error: 'leaderboard is temporarily unavailable' },
  }), { times: 1 })

  await page.goto('/app/leaderboard')
  await expect(page.getByRole('rowheader', { name: 'Мария Иванова' })).toBeVisible()
  await page.getByRole('button', { name: 'Неделя' }).click()

  await expect(page.getByRole('alert')).toHaveText('Рейтинг временно недоступен.')
  await expect(page.getByRole('table')).toHaveCount(0)
  const retryResponse = page.waitForResponse('**/api/leaderboard/weekly')
  await page.getByRole('button', { name: 'Повторить' }).click()

  expect((await retryResponse).status()).toBe(200)
  await expect(page.getByRole('button', { name: 'Неделя' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('rowheader', { name: 'Иван Петров' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('быстрое переключение периода отменяет предыдущий запрос', async ({ page }) => {
  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({ json: daily }))
  await page.route('**/api/leaderboard/monthly', (route) => route.fulfill({ json: monthly }))
  // Запрос недели остаётся в ожидании, пока пользователь выбирает месяц.
  await page.route('**/api/leaderboard/weekly', () => {})

  await page.goto('/app/leaderboard')
  await expect(page.getByRole('rowheader', { name: 'Мария Иванова' })).toBeVisible()

  const weeklyRequest = page.waitForRequest('**/api/leaderboard/weekly')
  await page.getByRole('button', { name: 'Неделя' }).click()
  const pendingRequest = await weeklyRequest
  await expect(page.getByRole('status')).toHaveText('Загружаем рейтинг…')
  await expect(page.getByRole('table')).toHaveCount(0)

  const cancelledRequest = page.waitForEvent('requestfailed', (request) => request === pendingRequest)
  await page.getByRole('button', { name: 'Месяц' }).click()

  await cancelledRequest
  await expect(page.getByRole('button', { name: 'Месяц' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('rowheader', { name: 'Анна Смирнова' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
