import { expect, test } from '@playwright/test'

const accessToken = 'test-user-token'
const workout = {
  id: 'ad3d06e2-2256-43a2-bcce-51bee890494e',
  user_id: '91d37f1b-adf9-4286-a246-ccd07d8d27cd',
  version: 0,
  status: 'planned',
  workout_score: 0,
  intensity: null as number | null,
  personal_score_coefficient: 4,
  created_at: '2026-12-23T12:15:00Z',
  is_deleted: false,
}
const profile = {
  profile_completed: true,
  sex: 'female',
  birth_date: '1997-04-15',
  height_cm: 170,
  weight_kg: 62,
  workout_score: 0,
  workout_score_available: true,
}
const listURL = '/app/workouts'
const detailURL = `${listURL}/${workout.id}`
const listAPI = '**/api/workouts'
const detailAPI = `${listAPI}/${workout.id}`

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: accessToken } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Тестовый аккаунт' } }))
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/workouts/*/exercises', (route) => route.fulfill({ json: [] }))
})

test('создание без тела, открытие из списка, установка и сброс интенсивности', async ({ page }) => {
  let saved: typeof workout | undefined
  const calls: string[] = []
  await page.route('**/api/users/me', (route) => {
    expect(route.request().headers().authorization).toBe(`Bearer ${accessToken}`)
    calls.push('profile')
    return route.fulfill({ json: { ...profile, workout_score_available: false } })
  })
  await page.route(listAPI, (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
    if (request.method() === 'GET') return route.fulfill({ json: saved ? [saved] : [] })

    calls.push('create')
    expect(request.method()).toBe('POST')
    expect(request.postData()).toBeNull()
    saved = workout
    return route.fulfill({ status: 201, json: saved })
  })
  await page.route(detailAPI, (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
    if (request.method() === 'GET') return route.fulfill({ json: saved })

    expect(request.method()).toBe('PATCH')
    const intensity = saved?.intensity === null ? 7 : null
    expect(request.postDataJSON()).toEqual({ intensity })
    saved = { ...workout, intensity }
    return route.fulfill({ json: saved })
  })

  await page.goto(listURL)
  await expect(page.getByRole('status')).toHaveText('У вас пока нет тренировок.')
  await page.getByRole('button', { name: 'Создать тренировку' }).click()
  await expect(page).toHaveURL(detailURL)
  await expect(page.getByRole('heading', { name: 'Тренировка', level: 1 })).toBeVisible()
  expect(calls).toEqual(['profile', 'create'])

  await page.getByRole('link', { name: 'К списку тренировок' }).click()
  await page.getByRole('list', { name: 'Список тренировок' }).getByRole('link').click()
  await expect(page).toHaveURL(detailURL)
  const edit = page.getByRole('button', { name: 'Редактировать' })
  const form = page.getByRole('form', { name: 'Редактировать тренировку' })
  const intensity = form.getByLabel('Интенсивность')
  const save = form.getByRole('button', { name: 'Сохранить' })
  await edit.click()
  await expect(intensity).toBeFocused()
  await expect(save).toBeDisabled()
  await intensity.selectOption('7')
  await save.click()
  await expect(page.getByText('7 / 10', { exact: true })).toBeVisible()
  await expect(edit).toBeFocused()

  await edit.click()
  await intensity.selectOption('')
  await save.click()
  await expect(form).toHaveCount(0)
  await expect(page.getByText('Не задана', { exact: true })).toBeVisible()
})

test('при ошибке проверки и незаполненном профиле создание не отправляется', async ({ page }) => {
  let profileStatus = 503
  let creates = 0
  await page.route('**/api/users/me', (route) => route.fulfill({
    status: profileStatus,
    json: { profile_completed: false, workout_score: 0, workout_score_available: true },
  }))
  await page.route(listAPI, (route) => {
    if (route.request().method() === 'POST') creates++
    return route.fulfill({ json: [workout] })
  })

  await page.goto(listURL)
  const create = page.getByRole('button', { name: 'Создать тренировку' })
  await create.click()
  await expect(page.getByRole('alert')).toHaveText('Не удалось проверить профиль. Попробуйте ещё раз.')
  await expect(page.getByRole('list', { name: 'Список тренировок' })).toBeVisible()

  profileStatus = 200
  await create.click()
  await expect(page.getByRole('status')).toContainText('пол, дату рождения, рост и вес')
  await page.getByRole('link', { name: 'Перейти в профиль' }).click()
  await expect(page).toHaveURL('/app/profile')
  expect(creates).toBe(0)
})

test('удаление на телефоне требует подтверждения и повторяется после 503', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  let deletes = 0
  await page.route(listAPI, (route) => route.fulfill({ json: [] }))
  await page.route(detailAPI, (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: { ...workout, status: 'completed', workout_score: 125 } })

    expect(request.method()).toBe('DELETE')
    expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
    deletes++
    return route.fulfill({ status: deletes === 1 ? 503 : 204 })
  })

  await page.goto(detailURL)
  const remove = page.getByRole('button', { name: 'Удалить тренировку' })
  await remove.click()
  const dialog = page.getByRole('dialog', { name: 'Удалить тренировку?' })
  const cancel = dialog.getByRole('button', { name: 'Отмена' })
  await expect(cancel).toBeFocused()
  await expect(dialog.getByText(/очки перестанут учитываться/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await cancel.click()
  await expect(remove).toBeFocused()
  expect(deletes).toBe(0)

  await remove.click()
  const confirm = dialog.getByRole('button', { name: 'Удалить', exact: true })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toHaveText('Сервис тренировок временно недоступен. Попробуйте ещё раз.')
  await confirm.click()
  await expect(page).toHaveURL(listURL)
  await expect(page.getByRole('status')).toHaveText('У вас пока нет тренировок.')
  expect(deletes).toBe(2)
})

test('после 503 загрузку можно повторить, удалённая карточка доступна только для чтения', async ({ page }) => {
  let unavailable = true
  await page.route(detailAPI, (route) => route.fulfill({
    status: unavailable ? 503 : 200,
    json: { ...workout, is_deleted: true },
  }))

  await page.goto(detailURL)
  await expect(page.getByRole('alert')).toHaveText('Сервис тренировок временно недоступен.')
  unavailable = false
  await page.getByRole('button', { name: 'Повторить' }).click()
  await expect(page.getByRole('status')).toHaveText('Тренировка удалена.')
  await expect(page.getByRole('button', { name: 'Редактировать' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Удалить тренировку' })).toHaveCount(0)
})

test('карточка повторно загружается с обновлённым токеном после 401', async ({ page }) => {
  let refreshes = 0
  const tokens: Array<string | undefined> = []
  await page.route('**/api/refresh', (route) => route.fulfill({
    json: { access_token: ++refreshes === 1 ? accessToken : 'renewed-token' },
  }))
  await page.route(detailAPI, (route) => {
    const token = route.request().headers().authorization
    tokens.push(token)
    return route.fulfill(token === 'Bearer renewed-token' ? { json: workout } : { status: 401 })
  })

  await page.goto(detailURL)
  await expect(page.getByText('Запланирована', { exact: true })).toBeVisible()
  expect(tokens).toContain(`Bearer ${accessToken}`)
  expect(tokens.filter((token) => token === 'Bearer renewed-token')).toHaveLength(1)
  expect(refreshes).toBe(2)
})
