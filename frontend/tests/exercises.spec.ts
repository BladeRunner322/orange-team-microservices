import { expect, test } from '@playwright/test'

const squat = {
  id: '625a7350-f03a-4a05-aa44-a6632dc79753',
  name: 'Приседания со штангой',
  description: 'Поставьте ноги на ширине плеч и сохраняйте нейтральное положение спины.',
  difficulty: 7,
  type: 'weight',
  is_deleted: false,
  created_at: '2026-12-10T09:00:00Z',
}

const plank = {
  ...squat,
  id: '537a4d37-eadb-4294-aa1a-ea784b86fd77',
  name: 'Планка на предплечьях',
  description: 'Держите корпус ровно, опираясь на предплечья и носки.',
  difficulty: 4,
  type: 'duration',
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: 'test-token' } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Тестовый аккаунт' } }))
})

test('каталог открывает карточку по ID и показывает свежие данные Gateway', async ({ page }) => {
  const updatedSquat = { ...squat, difficulty: 8, description: 'Опуститесь до параллели бёдер с полом.' }
  await page.route('**/api/exercises', (route) => {
    expect(route.request().method()).toBe('GET')
    expect(route.request().headers().authorization).toBe('Bearer test-token')
    return route.fulfill({ json: [squat, plank] })
  })
  await page.route(`**/api/exercises/${squat.id}`, (route) => {
    expect(route.request().method()).toBe('GET')
    expect(route.request().headers().authorization).toBe('Bearer test-token')
    return route.fulfill({ json: updatedSquat })
  })

  await page.goto('/app/exercises')

  const catalog = page.getByRole('list', { name: 'Каталог упражнений' })
  const squatLink = catalog.getByRole('link', { name: squat.name })
  const plankLink = catalog.getByRole('link', { name: plank.name })
  await expect(squatLink.getByText('Силовое')).toBeVisible()
  await expect(squatLink.getByText('7 из 10')).toBeVisible()
  await expect(plankLink.getByText('На время')).toBeVisible()
  await expect(squatLink).toHaveAttribute('href', `/app/exercises/${squat.id}`)

  await squatLink.focus()
  await squatLink.press('Enter')

  await expect(page).toHaveURL(`/app/exercises/${squat.id}`)
  await expect(page.getByRole('link', { name: 'Упражнения', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1, name: squat.name })).toBeVisible()
  await expect(page.getByText(updatedSquat.description)).toBeVisible()
  await expect(page.locator('.exercise-facts dd')).toHaveText(['Силовое', '8 из 10'])

  await page.getByRole('link', { name: 'К списку упражнений' }).click()
  await expect(page).toHaveURL('/app/exercises')
  await expect(catalog.getByRole('listitem')).toHaveCount(2)
})

test('на телефоне прямая ссылка открывает карточку после восстановления сессии', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const exercise = { ...plank, name: 'Планка на предплечьях с попеременным подъёмом ног' }
  await page.route(`**/api/exercises/${plank.id}`, (route) => route.fulfill({ json: exercise }))

  await page.goto(`/app/exercises/${plank.id}`)
  await expect(page.getByRole('heading', { level: 1, name: exercise.name })).toBeVisible()
  await expect(page.getByText(plank.description)).toBeVisible()
  await expect(page.getByText('На время', { exact: true })).toBeVisible()
  await expect(page.getByRole('contentinfo').getByText('Тестовый аккаунт')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('после 503 загрузку каталога можно повторить и увидеть пустой список', async ({ page }) => {
  await page.route('**/api/exercises', (route) => route.fulfill({ status: 503 }))

  await page.goto('/app/exercises')
  await expect(page.getByRole('alert')).toHaveText('Каталог упражнений временно недоступен.')
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [] }))
  await page.getByRole('button', { name: 'Повторить' }).click()

  await expect(page.getByRole('status')).toHaveText('В каталоге пока нет упражнений.')
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('карточка различает удалённое и отсутствующее упражнения', async ({ page }) => {
  await page.route(`**/api/exercises/${squat.id}`, (route) => route.fulfill({ json: { ...squat, is_deleted: true } }))
  await page.route(`**/api/exercises/${plank.id}`, (route) => route.fulfill({ status: 404 }))

  await page.goto(`/app/exercises/${squat.id}`)
  await expect(page.getByRole('heading', { level: 1, name: squat.name })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Упражнение удалено из каталога.')

  await page.goto(`/app/exercises/${plank.id}`)
  await expect(page.getByRole('alert')).toHaveText('Упражнение не найдено.')
  await expect(page.getByRole('link', { name: 'К списку упражнений' })).toBeVisible()
})

test('после 401 карточка загружается с обновлённым access token', async ({ page }) => {
  const tokens: (string | undefined)[] = []
  let refreshRequests = 0
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [squat] }))
  await page.route(`**/api/exercises/${squat.id}`, (route) => {
    const token = route.request().headers().authorization
    tokens.push(token)
    return token === 'Bearer renewed-token' ? route.fulfill({ json: squat }) : route.fulfill({ status: 401 })
  })

  await page.goto('/app/exercises')
  const link = page.getByRole('link', { name: squat.name })
  await expect(link).toBeVisible()
  await page.route('**/api/refresh', (route) => {
    refreshRequests++
    return route.fulfill({ json: { access_token: 'renewed-token' } })
  })
  await link.click()

  await expect(page.getByRole('heading', { level: 1, name: squat.name })).toBeVisible()
  expect(tokens).toContain('Bearer test-token')
  expect(tokens.filter((token) => token === 'Bearer renewed-token')).toHaveLength(1)
  expect(refreshRequests).toBe(1)
})
