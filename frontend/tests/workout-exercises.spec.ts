import { expect, test } from '@playwright/test'

const accessToken = 'test-user-token'
const workout = {
  id: 'ad3d06e2-2256-43a2-bcce-51bee890494e',
  status: 'planned',
  workout_score: 0,
  intensity: null,
  created_at: '2026-12-23T12:15:00Z',
  is_deleted: false,
}
const squat = { id: 'catalog-squat', name: 'Приседания', description: '', type: 'weight', difficulty: 4, is_deleted: false }
const plank = { id: 'catalog-plank', name: 'Планка', description: '', type: 'duration', difficulty: 8, is_deleted: false }
const weightEntry = {
  id: 'workout-entry-weight', exercise_id: squat.id, weight: 55, sets: 3, reps: 12, duration: null, completed: false,
}
const timeEntry = {
  id: 'workout-entry-time', exercise_id: plank.id, weight: null, sets: null, reps: null, duration: 60, completed: true,
}
const detailURL = `/app/workouts/${workout.id}`
const workoutAPI = `**/api/workouts/${workout.id}`
const entriesAPI = `${workoutAPI}/exercises`

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: accessToken } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Тестовый аккаунт' } }))
  await page.route(workoutAPI, (route) => route.fulfill({ json: workout }))
})

test('выбор из каталога, добавление силового упражнения и частичный PATCH параметров', async ({ page }) => {
  let saved: typeof weightEntry | undefined
  let posts = 0
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [squat, plank, { ...squat, id: 'deleted', name: 'Архивное', is_deleted: true }] }))
  await page.route(entriesAPI, (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: saved ? [saved] : [] })
    expect(request.method()).toBe('POST')
    expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
    expect(request.postDataJSON()).toEqual({ exercise_id: squat.id, weight: 55, sets: 3, reps: 12 })
    posts++
    saved = weightEntry
    return route.fulfill({ status: 201, json: saved })
  })
  await page.route(`${entriesAPI}/${weightEntry.id}`, (route) => {
    expect(route.request().method()).toBe('PATCH')
    expect(route.request().postDataJSON()).toEqual({ sets: 4 })
    saved = { ...weightEntry, sets: 4 }
    return route.fulfill({ json: saved })
  })

  await page.goto(detailURL)
  await page.getByRole('button', { name: 'Добавить упражнение' }).click()
  const add = page.getByRole('dialog', { name: 'Добавить упражнение' })
  const selection = add.getByLabel('Упражнение из каталога')
  await expect(selection.locator('option', { hasText: 'Архивное' })).toHaveCount(0)
  await selection.selectOption(squat.id)
  await expect(add.getByLabel('Длительность (с)')).toHaveCount(0)
  const weight = add.getByLabel('Вес (кг)')
  await weight.fill('1001')
  await add.getByLabel('Подходы').fill('3')
  await add.getByLabel('Повторения').fill('12')
  await add.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(weight).toBeFocused()
  expect(posts).toBe(0)
  await weight.fill('55')
  await page.keyboard.press('Enter')

  const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: squat.name }) })
  await expect(row.getByText('55', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Упражнения', exact: true })).toBeFocused()
  await row.getByRole('button', { name: `Меню упражнения «${squat.name}»` }).click()
  await row.getByRole('button', { name: 'Изменить' }).click()
  const edit = page.getByRole('dialog', { name: 'Изменить упражнение' })
  await expect(edit.getByLabel('Упражнение из каталога')).toHaveCount(0)
  await expect(edit.getByLabel('Вес (кг)')).toHaveValue('55')
  await edit.getByLabel('Подходы').fill('4')
  await edit.getByRole('button', { name: 'Сохранить' }).click()
  await expect(row.getByText('4', { exact: true })).toBeVisible()
  expect(posts).toBe(1)
})

test('после 409 форма закрывается, а карточка показывает свежие параметры упражнения и очки', async ({ page }) => {
  let patches = 0
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [squat] }))
  await page.route(workoutAPI, (route) => route.fulfill({
    json: { ...workout, status: 'in_progress', workout_score: patches ? 320 : 280 },
  }))
  await page.route(entriesAPI, (route) => route.fulfill({
    json: [{ ...weightEntry, completed: true, weight: patches ? 65 : 55, sets: patches ? 5 : 3 }],
  }))
  await page.route(`${entriesAPI}/${weightEntry.id}`, (route) => {
    expect(route.request().method()).toBe('PATCH')
    expect(route.request().postDataJSON()).toEqual({ weight: 60 })
    patches++
    return route.fulfill({ status: 409, json: { error: 'conflict: concurrent update' } })
  })

  await page.goto(detailURL)
  const row = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: squat.name }) })
  const stats = page.getByLabel('Сведения о тренировке')
  await expect(stats.getByText('280', { exact: true })).toBeVisible()
  const menu = row.getByRole('button', { name: `Меню упражнения «${squat.name}»` })
  await menu.click()
  await row.getByRole('button', { name: 'Изменить' }).click()
  const edit = page.getByRole('dialog', { name: 'Изменить упражнение' })
  await expect(edit.getByLabel('Вес (кг)')).toHaveValue('55')
  await edit.getByLabel('Вес (кг)').fill('60')
  await edit.getByRole('button', { name: 'Сохранить' }).click()

  await expect(edit).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Упражнения', exact: true })).toBeFocused()
  await expect(page.getByRole('alert')).toContainText('Упражнение изменилось во время сохранения.')
  await expect(stats.getByText('320', { exact: true })).toBeVisible()
  await expect(row.getByText('65', { exact: true })).toBeVisible()
  await expect(row.getByText('5', { exact: true })).toBeVisible()
  await menu.click()
  await row.getByRole('button', { name: 'Изменить' }).click()
  await expect(edit.getByLabel('Вес (кг)')).toHaveValue('65')
  await expect(edit.getByLabel('Подходы')).toHaveValue('5')
  expect(patches).toBe(1)
})

test('упражнение на время, подтверждение удаления на телефоне и повтор чтения очков отдельно от DELETE', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  let saved: typeof timeEntry | undefined
  let deletes = 0
  let scoreUnavailable = false
  await page.route(workoutAPI, (route) => scoreUnavailable
    ? route.fulfill({ status: 503 })
    : route.fulfill({ json: { ...workout, status: 'in_progress' } }))
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [squat, plank] }))
  await page.route(entriesAPI, (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: saved ? [saved] : [] })
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ exercise_id: plank.id, duration: 60 })
    saved = { ...timeEntry, completed: false }
    return route.fulfill({ status: 201, json: saved })
  })
  await page.route(`${entriesAPI}/${timeEntry.id}`, (route) => {
    const request = route.request()
    if (request.method() === 'PATCH') {
      expect(request.postDataJSON()).toEqual({ duration: 90 })
      saved = { ...timeEntry, completed: false, duration: 90 }
      return route.fulfill({ json: saved })
    }
    expect(request.method()).toBe('DELETE')
    saved = undefined
    deletes++
    scoreUnavailable = true
    return route.fulfill({ status: 204 })
  })

  await page.goto(detailURL)
  await page.getByRole('button', { name: 'Добавить упражнение' }).click()
  const add = page.getByRole('dialog', { name: 'Добавить упражнение' })
  await add.getByLabel('Упражнение из каталога').selectOption(plank.id)
  await expect(add.getByLabel('Подходы')).toHaveCount(0)
  await add.getByLabel('Длительность (с)').fill('60')
  await add.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(page.getByRole('heading', { name: plank.name })).toBeVisible()
  const menu = page.getByRole('button', { name: `Меню упражнения «${plank.name}»` })
  await menu.click()
  await page.getByRole('button', { name: 'Изменить', exact: true }).click()
  const edit = page.getByRole('dialog', { name: 'Изменить упражнение' })
  await expect(edit.getByLabel('Длительность (с)')).toHaveValue('60')
  await edit.getByLabel('Длительность (с)').fill('90')
  await edit.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByText('90', { exact: true })).toBeVisible()
  const remove = page.getByRole('button', { name: 'Удалить', exact: true })
  await menu.click()
  await remove.click()
  const dialog = page.getByRole('dialog', { name: 'Удалить упражнение из тренировки?' })
  await expect(dialog.getByRole('button', { name: 'Отмена' })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  expect(deletes).toBe(0)

  await menu.click()
  await remove.click()
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click()
  await expect(page.getByText('В тренировке пока нет упражнений.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Упражнения', exact: true })).toBeFocused()
  await expect(page.getByRole('alert')).toHaveText('Не удалось обновить очки за тренировку.')
  scoreUnavailable = false
  await page.getByRole('button', { name: 'Повторить загрузку очков' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(deletes).toBe(1)
})

test('в завершённой тренировке видно упражнение, удалённое из каталога', async ({ page }) => {
  await page.route(workoutAPI, (route) => route.fulfill({ json: { ...workout, status: 'completed', workout_score: 350 } }))
  await page.route(entriesAPI, (route) => route.fulfill({ json: [timeEntry] }))
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [] }))
  await page.route(`**/api/exercises/${plank.id}`, (route) => route.fulfill({ json: { ...plank, is_deleted: true } }))

  await page.goto(detailURL)
  const exercises = page.getByRole('region', { name: 'Упражнения', exact: true })
  await expect(exercises.getByRole('heading', { name: plank.name })).toBeVisible()
  await expect(exercises.getByText('Удалено из каталога')).toBeVisible()
  await expect(exercises.getByText('Выполнено', { exact: true })).toBeVisible()
  await expect(exercises.getByRole('button')).toHaveCount(0)
})

test('ошибка каталога не скрывает упражнения тренировки и допускает повтор загрузки', async ({ page }) => {
  let unavailable = true
  await page.route(entriesAPI, (route) => route.fulfill({ json: [weightEntry] }))
  await page.route('**/api/exercises', (route) => unavailable
    ? route.fulfill({ status: 503 })
    : route.fulfill({ json: [] }))
  await page.route(`**/api/exercises/${squat.id}`, (route) => route.fulfill({ status: 404 }))

  await page.goto(detailURL)
  await expect(page.getByRole('heading', { name: 'Силовое' })).toBeVisible()
  await page.getByRole('button', { name: 'Добавить упражнение' }).click()
  const dialog = page.getByRole('dialog', { name: 'Добавить упражнение' })
  await expect(dialog.getByRole('alert')).toHaveText('Не удалось загрузить каталог упражнений.')
  unavailable = false
  await dialog.getByRole('button', { name: 'Повторить' }).click()
  await expect(dialog.getByText('В каталоге пока нет упражнений.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Добавить', exact: true })).toBeDisabled()
})
