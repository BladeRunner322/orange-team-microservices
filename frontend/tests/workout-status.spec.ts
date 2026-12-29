import { expect, test } from '@playwright/test'

const workout = {
  id: 'ad3d06e2-2256-43a2-bcce-51bee890494e',
  status: 'planned',
  workout_score: 0,
  intensity: null as number | null,
  created_at: '2026-12-23T12:15:00Z',
  is_deleted: false,
}
const exercise = {
  id: 'catalog-plank', name: 'Планка', description: '', type: 'duration', difficulty: 4, is_deleted: false,
}
const entry = {
  id: 'workout-entry-plank', exercise_id: exercise.id, weight: null, sets: null, reps: null, duration: 60, completed: false,
}
const detailURL = `/app/workouts/${workout.id}`
const workoutAPI = `**/api/workouts/${workout.id}`
const entriesAPI = `${workoutAPI}/exercises`

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: 'test-user-token' } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Тестовый аккаунт' } }))
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [exercise] }))
  await page.route(entriesAPI, (route) => route.fulfill({ json: [] }))
})

test('создание, добавление упражнения, завершение и рост очков в профиле', async ({ page }) => {
  let saved: typeof workout | undefined
  let added: typeof entry | undefined
  const statuses: string[] = []
  const completionFlags: boolean[] = []
  await page.route('**/api/users/me', (route) => route.fulfill({
    json: {
      profile_completed: true, sex: 'female', birth_date: '1997-04-15', height_cm: 170, weight_kg: 62,
      workout_score_available: true, workout_score: saved?.status === 'completed' ? saved.workout_score : 0,
    },
  }))
  await page.route('**/api/workouts', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: saved ? [saved] : [] })
    expect(route.request().method()).toBe('POST')
    saved = workout
    return route.fulfill({ status: 201, json: saved })
  })
  await page.route(workoutAPI, (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: saved })
    expect(route.request().method()).toBe('PATCH')
    const status = saved?.status === 'planned' ? 'in_progress' : 'completed'
    expect(route.request().postDataJSON()).toEqual({ status })
    if (status === 'completed') expect(added?.completed).toBe(true)
    statuses.push(status)
    saved = { ...(saved ?? workout), status }
    return route.fulfill({ json: saved })
  })
  await page.route(entriesAPI, (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: added ? [added] : [] })
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ exercise_id: exercise.id, duration: 60 })
    added = entry
    return route.fulfill({ status: 201, json: added })
  })
  await page.route(`${entriesAPI}/${entry.id}`, (route) => {
    expect(route.request().method()).toBe('PATCH')
    const completed = !added?.completed
    expect(route.request().postDataJSON()).toEqual({ completed })
    completionFlags.push(completed)
    added = { ...entry, completed }
    saved = { ...(saved ?? workout), workout_score: completed ? 240 : 0 }
    return route.fulfill({ json: added })
  })

  await page.goto('/app/profile')
  const profileScore = page.getByRole('region', { name: 'Очки за тренировки' }).locator('.profile-score-value')
  await expect(profileScore).toHaveText('0')
  const nav = page.getByRole('navigation', { name: 'Основная навигация' })
  await nav.getByRole('link', { name: 'Тренировки' }).click()
  await page.getByRole('button', { name: 'Создать тренировку' }).click()
  await page.getByRole('button', { name: 'Добавить упражнение' }).click()
  const dialog = page.getByRole('dialog', { name: 'Добавить упражнение' })
  await dialog.getByLabel('Упражнение из каталога').selectOption(exercise.id)
  await dialog.getByLabel('Длительность (с)').fill('60')
  await dialog.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(page.getByRole('heading', { name: exercise.name })).toBeVisible()
  const exerciseList = page.getByRole('list', { name: 'Список упражнений тренировки' })
  const exerciseStatus = exerciseList.getByRole('status')
  const listTop = () => exerciseList.evaluate((list) => list.getBoundingClientRect().top + window.scrollY)
  const initialListTop = await listTop()
  const intensity = page.getByRole('form', { name: 'Интенсивность' })
  await expect(intensity).toHaveCount(0)
  const mark = page.getByRole('button', { name: 'Отметить выполнение' })
  await expect(mark).toHaveCount(0)
  await page.getByRole('button', { name: 'Начать тренировку' }).click()
  const finish = page.getByRole('button', { name: 'Завершить тренировку' })
  await expect(finish).toBeDisabled()
  expect(await listTop()).toBe(initialListTop)
  await mark.click()
  await expect(finish).toBeEnabled()
  const score = page.getByLabel('Сведения о тренировке')
  await expect(score.getByText('240', { exact: true })).toBeVisible()
  await expect(intensity).toHaveCount(0)
  await expect(exerciseStatus).toHaveText('Выполнено')
  const unmark = exerciseList.getByRole('button', { name: 'Снять отметку' })
  await expect(unmark).toHaveText('Снять отметку')
  await unmark.click()
  await expect(exerciseStatus).toHaveText('Не выполнено')
  await expect(finish).toBeDisabled()
  await mark.click()
  await finish.click()
  await expect(score.getByText('Завершена', { exact: true })).toBeVisible()
  await expect(intensity.getByRole('radio')).toHaveCount(10)
  expect(await listTop()).toBe(initialListTop)
  await expect(page.getByRole('button', { name: 'Добавить упражнение' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Снять отметку' })).toHaveCount(0)
  await expect(exerciseStatus).toHaveText('Выполнено')
  await nav.getByRole('link', { name: 'Профиль' }).click()
  await expect(profileScore).toHaveText('240')
  expect(statuses).toEqual(['in_progress', 'completed'])
  expect(completionFlags).toEqual([true, false, true])
})

test('запланированную тренировку можно отменить', async ({ page }) => {
  await page.route(workoutAPI, (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: workout })
    expect(route.request().method()).toBe('PATCH')
    expect(route.request().postDataJSON()).toEqual({ status: 'cancelled' })
    return route.fulfill({ json: { ...workout, status: 'cancelled' } })
  })

  await page.goto(detailURL)
  await page.getByRole('button', { name: 'Меню тренировки' }).click()
  await page.getByRole('button', { name: 'Отменить тренировку' }).click()
  await expect(page.getByLabel('Сведения о тренировке').getByText('Отменена')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Действия с тренировкой' })).toHaveCount(0)
})

for (const rejection of [
  { status: 400, error: 'invalid status transition', message: 'Этот переход больше недоступен.' },
  { status: 409, error: 'conflict: concurrent update', message: 'Тренировка изменилась во время сохранения.' },
]) {
  test(`после ${rejection.status} при смене статуса карточка обновляется без повторного PATCH`, async ({ page }) => {
    let current = workout
    let patches = 0
    await page.route(workoutAPI, (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: current })
      expect(route.request().postDataJSON()).toEqual({ status: 'in_progress' })
      patches++
      current = { ...workout, status: 'cancelled' }
      return route.fulfill({ status: rejection.status, json: { error: rejection.error } })
    })

    await page.goto(detailURL)
    await page.getByRole('button', { name: 'Начать тренировку' }).click()
    await expect(page.getByRole('alert')).toContainText(rejection.message)
    await expect(page.getByLabel('Сведения о тренировке').getByText('Отменена')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Начать тренировку' })).toHaveCount(0)
    expect(patches).toBe(1)
  })
}

test('конфликт интенсивности сохраняет выбор и требует повторного сохранения после загрузки', async ({ page }) => {
  let current = { ...workout, status: 'completed', intensity: 3 as number | null }
  let patches = 0
  let unavailable = false
  await page.route(workoutAPI, (route) => {
    if (route.request().method() === 'GET') {
      return unavailable ? route.fulfill({ status: 503 }) : route.fulfill({ json: current })
    }

    expect(route.request().method()).toBe('PATCH')
    const intensity = ++patches === 3 ? null : 7
    expect(route.request().postDataJSON()).toEqual({ intensity })
    if (patches === 1) {
      current = { ...current, intensity: 4 }
      unavailable = true
      return route.fulfill({ status: 409, json: { error: 'conflict: concurrent update' } })
    }
    current = { ...current, intensity }
    return route.fulfill({ json: current })
  })

  await page.goto(detailURL)
  const summary = page.getByRole('region', { name: 'Интенсивность' })
  const edit = summary.getByRole('button', { name: 'Изменить' })
  const form = page.getByRole('form', { name: 'Интенсивность' })
  const input = form.getByRole('radio', { name: '7', exact: true })
  const save = form.getByRole('button', { name: 'Сохранить', exact: true })
  await expect(summary.getByText('3 из 10')).toBeVisible()
  await edit.press('Enter')
  await expect(form.getByRole('radio', { name: '3', exact: true })).toBeFocused()
  await expect(save).toBeDisabled()
  await input.press('Space')
  await save.click()
  await expect(form.getByRole('alert')).toContainText('Тренировка изменилась во время сохранения.')
  await expect(save).toBeDisabled()
  unavailable = false
  await page.getByRole('button', { name: 'Обновить данные' }).click()
  await expect(save).toBeEnabled()
  await expect(input).toBeChecked()
  expect(patches).toBe(1)
  await save.click()
  await expect(summary.getByText('7 из 10')).toBeVisible()
  await expect(edit).toBeFocused()
  await expect(form).toHaveCount(0)
  expect(patches).toBe(2)

  await page.reload()
  await expect(summary.getByText('7 из 10')).toBeVisible()
  await edit.click()
  await expect(input).toBeChecked()
  await form.getByRole('button', { name: 'Сбросить' }).click()
  await save.click()
  await expect(form.getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(save).toBeDisabled()
  expect(patches).toBe(3)
})

test('после отказа Gateway завершить тренировку перечитываются отметки упражнений', async ({ page }) => {
  let completed = true
  await page.route(workoutAPI, (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { ...workout, status: 'in_progress' } })
    expect(route.request().postDataJSON()).toEqual({ status: 'completed' })
    completed = false
    return route.fulfill({ status: 400, json: { error: 'cannot complete workout with no completed exercises' } })
  })
  await page.route(entriesAPI, (route) => route.fulfill({ json: [{ ...entry, completed }] }))

  await page.goto(detailURL)
  const finish = page.getByRole('button', { name: 'Завершить тренировку' })
  await finish.click()
  await expect(page.getByRole('alert')).toHaveText('Чтобы завершить тренировку, отметьте хотя бы одно упражнение.')
  await expect(page.getByRole('button', { name: 'Отметить выполнение' })).toBeEnabled()
  await expect(finish).toBeDisabled()
})
