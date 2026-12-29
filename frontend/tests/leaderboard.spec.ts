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
  await expect(page.getByText('Мария Иванова', { exact: true })).toHaveCount(1)
  const table = page.getByRole('table', { name: 'Таблица лидеров' })
  const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Мария Иванова' }) })
  await expect(row.getByRole('rowheader')).toHaveAccessibleName('Мария Иванова')
  await expect(row.getByRole('cell')).toHaveText(['1', new Intl.NumberFormat('ru-RU').format(1011)])

  const times = page.locator('.ranking-content time')
  await expect(times.nth(0)).toHaveAttribute('datetime', daily.period_start)
  await expect(times.nth(1)).toHaveAttribute('datetime', daily.period_end)
  await expect(times.nth(2)).toHaveAttribute('datetime', daily.updated_at)
})

test('выделяет первые три места и отмечает текущий аккаунт по идентификатору', async ({ page }) => {
  const ownEntry = daily.entries[0]
  const payload = Buffer.from(JSON.stringify({ user_id: ownEntry.user_id, role: 'user' })).toString('base64url')
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: `test-header.${payload}.test-signature` } }))
  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({ json: daily }))
  await page.route('**/api/leaderboard/monthly', (route) => route.fulfill({ json: {
    ...monthly,
    entries: [
      { ...ownEntry, user_id: 'other-user', score: 2000 },
      { rank: 2, user_id: 'second-user', full_name: 'Иван Петров', score: 1750 },
      { rank: 3, user_id: 'third-user', full_name: 'Анна Смирнова', score: 1200 },
      { ...ownEntry, rank: 4 },
    ],
  } }))

  await page.goto('/app/leaderboard')
  const table = page.getByRole('table', { name: 'Таблица лидеров' })
  const ownRow = table.getByRole('row').filter({ has: page.getByText('Вы', { exact: true }) })
  await expect(ownRow).toHaveAttribute('data-rank', '1')
  await expect(ownRow.getByRole('rowheader')).toHaveAccessibleName('Мария Иванова Вы')

  await page.getByRole('button', { name: 'Месяц' }).click()
  await expect(ownRow).toHaveAttribute('data-rank', '4')
  await expect(table.getByText('Вы', { exact: true })).toHaveCount(1)
  for (const [rank, color] of [[1, 'rgb(48, 41, 31)'], [2, 'rgb(36, 42, 50)'], [3, 'rgb(48, 37, 34)']] as const) {
    await expect(table.locator(`tr[data-rank="${rank}"]`)).toHaveCSS('background-color', color)
  }
  await expect(ownRow).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width)
})

test('рейтинг показывает «Участник», если Gateway не прислал имя', async ({ page }) => {
  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({
    json: {
      ...daily,
      entries: [{ rank: 1, user_id: daily.entries[0].user_id, score: 1011 }],
    },
  }))

  await page.goto('/app/leaderboard')

  await expect(page.getByRole('rowheader', { name: 'Участник' })).toBeVisible()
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

test('при смене периода во время восстановления загружается выбранный рейтинг', async ({ page }) => {
  let finishRefresh!: () => void
  const pendingRefresh = new Promise<void>((resolve) => { finishRefresh = resolve })
  const leaderboardRequests: string[] = []
  let refreshRequests = 0

  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({ json: daily }))
  await page.route('**/api/leaderboard/weekly', (route) => {
    leaderboardRequests.push('weekly')
    return route.fulfill({ status: 401 })
  })
  await page.route('**/api/leaderboard/monthly', (route) => {
    leaderboardRequests.push('monthly')
    expect(route.request().headers().authorization).toBe('Bearer renewed-token')
    return route.fulfill({ json: monthly })
  })

  await page.goto('/app/leaderboard')
  await expect(page.getByRole('rowheader', { name: 'Мария Иванова' })).toBeVisible()

  await page.route('**/api/refresh', async (route) => {
    refreshRequests++
    await pendingRefresh
    await route.fulfill({ json: { access_token: 'renewed-token' } })
  })

  try {
    const refreshStarted = page.waitForRequest('**/api/refresh')
    await page.getByRole('button', { name: 'Неделя' }).click()
    await refreshStarted
    await page.getByRole('button', { name: 'Месяц' }).click()
    await expect(page.getByRole('button', { name: 'Месяц' })).toHaveAttribute('aria-pressed', 'true')
  } finally {
    finishRefresh()
  }

  await expect(page.getByRole('rowheader', { name: 'Анна Смирнова' })).toBeVisible()
  expect(leaderboardRequests).toEqual(['weekly', 'monthly'])
  expect(refreshRequests).toBe(1)
})

test('при 401 от refresh открывается форма входа', async ({ page }) => {
  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({ json: daily }))
  await page.route('**/api/leaderboard/weekly', (route) => route.fulfill({ status: 401 }))

  await page.goto('/app/leaderboard')
  await expect(page.getByRole('rowheader', { name: 'Мария Иванова' })).toBeVisible()
  await page.route('**/api/refresh', (route) => route.fulfill({ status: 401 }))
  await page.getByRole('button', { name: 'Неделя' }).click()

  await expect(page).toHaveURL(/\/app\/login$/)
  await expect(page.getByRole('heading', { name: 'Вход в приложение' })).toBeVisible()
})

test('после сбоя refresh можно восстановить сессию и остаться на выбранном периоде', async ({ page }) => {
  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({ json: daily }))
  await page.route('**/api/leaderboard/weekly', (route) => {
    if (route.request().headers().authorization === 'Bearer renewed-token') {
      return route.fulfill({ json: weekly })
    }
    return route.fulfill({ status: 401 })
  })

  await page.goto('/app/leaderboard')
  await expect(page.getByRole('rowheader', { name: 'Мария Иванова' })).toBeVisible()
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: 'renewed-token' } }))
  await page.route('**/api/refresh', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByRole('button', { name: 'Неделя' }).click()

  await expect(page.getByRole('heading', { name: 'Не удалось восстановить сессию' })).toBeVisible()
  await page.getByRole('button', { name: 'Повторить' }).click()

  await expect(page.getByRole('button', { name: 'Неделя' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('rowheader', { name: 'Иван Петров' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('повторный 401 рейтинга не запускает ещё одно обновление токена', async ({ page }) => {
  const weeklyTokens: (string | undefined)[] = []
  let refreshRequests = 0
  await page.route('**/api/leaderboard/daily', (route) => route.fulfill({ json: daily }))
  await page.route('**/api/leaderboard/weekly', (route) => {
    weeklyTokens.push(route.request().headers().authorization)
    return route.fulfill({ status: 401 })
  })

  await page.goto('/app/leaderboard')
  await expect(page.getByRole('rowheader', { name: 'Мария Иванова' })).toBeVisible()
  await page.route('**/api/refresh', (route) => {
    refreshRequests++
    return route.fulfill({ json: { access_token: 'renewed-token' } })
  })
  await page.getByRole('button', { name: 'Неделя' }).click()

  await expect(page.getByRole('alert')).toHaveText('Не удалось загрузить рейтинг.')
  expect(weeklyTokens).toEqual(['Bearer test-token', 'Bearer renewed-token'])
  expect(refreshRequests).toBe(1)
})
