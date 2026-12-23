import { expect, test } from '@playwright/test'

const exercise = {
  id: '625a7350-f03a-4a05-aa44-a6632dc79753',
  name: 'Жим лёжа',
  description: 'Плавно опустите штангу к груди и выжмите её вверх.',
  difficulty: 5,
  type: 'weight',
  is_deleted: false,
  created_at: '2026-12-10T09:00:00Z',
}

const exercisePath = `/api/exercises/${exercise.id}`
const detailURL = `/app/exercises/${exercise.id}`
const forbidden = 'У вас нет прав на управление каталогом упражнений.'

function tokenWithRole(role: 'user' | 'admin') {
  const payload = Buffer.from(JSON.stringify({ role })).toString('base64url')
  return `test-header.${payload}.test-signature`
}

const adminToken = tokenWithRole('admin')
const userToken = tokenWithRole('user')

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: adminToken } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Тестовый аккаунт' } }))
})

test('обычный пользователь читает каталог и карточку', async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: userToken } }))
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [exercise] }))
  await page.route(`**${exercisePath}`, (route) => route.fulfill({ json: exercise }))

  await page.goto('/app/exercises')
  const link = page.getByRole('link', { name: exercise.name })
  await expect(link).toBeVisible()
  await expect(page.getByRole('button', { name: 'Создать упражнение' })).toHaveCount(0)
  await link.click()
  await expect(page.getByRole('heading', { name: exercise.name, level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Редактировать' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Удалить упражнение' })).toHaveCount(0)
})

test('администратор создаёт упражнение из пустого каталога и открывает его карточку', async ({ page }) => {
  const data = { name: 'Планка', description: 'Удерживайте корпус прямо.', difficulty: 4, type: 'duration' }
  const created = { ...exercise, ...data }
  const submissions: unknown[] = []
  await page.route('**/api/exercises', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: [] })
    expect(request.method()).toBe('POST')
    expect(request.headers().authorization).toBe(`Bearer ${adminToken}`)
    const payload = request.postDataJSON()
    submissions.push(payload)
    if (payload.name === exercise.name) {
      return route.fulfill({ status: 409, json: { error: 'exercise name already exists' } })
    }
    return route.fulfill({ status: 201, json: created })
  })
  await page.route(`**${exercisePath}`, (route) => route.fulfill({ json: created }))

  await page.goto('/app/exercises')
  await page.getByRole('button', { name: 'Создать упражнение' }).click()
  const form = page.getByRole('form', { name: 'Новое упражнение' })
  const name = form.getByLabel('Название')
  await expect(name).toBeFocused()
  await name.fill(exercise.name)
  await form.getByLabel('Описание').fill(data.description)
  await form.getByLabel('Тип упражнения').selectOption(data.type)
  await form.getByLabel('Сложность').selectOption(String(data.difficulty))
  await form.getByRole('button', { name: 'Создать', exact: true }).click()
  await expect(form.getByRole('alert')).toHaveText('В каталоге уже есть упражнение с таким названием.')
  await expect(form.getByLabel('Описание')).toHaveValue(data.description)

  await name.fill(data.name)
  await form.getByRole('button', { name: 'Создать', exact: true }).click()
  await expect(page).toHaveURL(detailURL)
  await expect(page.getByRole('heading', { name: data.name, level: 1 })).toBeVisible()
  await expect(page.getByText('На время', { exact: true })).toBeVisible()
  expect(submissions).toEqual([{ ...data, name: exercise.name }, data])
})

test('редактирование отправляет только изменённые поля и показывает ответ Gateway', async ({ page }) => {
  const updated = { ...exercise, difficulty: 8 }
  const patches: unknown[] = []
  await page.route(`**${exercisePath}`, (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: exercise })
    expect(request.method()).toBe('PATCH')
    expect(request.headers().authorization).toBe(`Bearer ${adminToken}`)
    patches.push(request.postDataJSON())
    return route.fulfill({ json: updated })
  })

  await page.goto(detailURL)
  const edit = page.getByRole('button', { name: 'Редактировать' })
  await edit.click()
  const form = page.getByRole('form', { name: 'Редактировать упражнение' })
  await expect(form.getByLabel('Название')).toHaveValue(exercise.name)
  await expect(form.getByText('Силовое')).toBeVisible()
  await expect(form.getByRole('combobox', { name: 'Тип упражнения' })).toHaveCount(0)
  await expect(form.getByRole('button', { name: 'Сохранить' })).toBeDisabled()
  await form.getByLabel('Сложность').selectOption('8')
  await form.getByRole('button', { name: 'Сохранить' }).click()

  await expect(form).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(page.locator('.exercise-facts dd')).toHaveText(['Силовое', '8 из 10'])
  expect(patches).toEqual([{ difficulty: 8 }])
})

test('на телефоне удаление требует подтверждения и возвращает в обновлённый каталог', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  let deletes = 0
  await page.route('**/api/exercises', (route) => route.fulfill({ json: deletes ? [] : [exercise] }))
  await page.route(`**${exercisePath}`, (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: exercise })
    expect(request.method()).toBe('DELETE')
    expect(request.headers().authorization).toBe(`Bearer ${adminToken}`)
    deletes++
    return route.fulfill({ status: 204 })
  })

  await page.goto(detailURL)
  const remove = page.getByRole('button', { name: 'Удалить упражнение' })
  await remove.click()
  const dialog = page.getByRole('dialog', { name: 'Удалить упражнение?' })
  const cancel = dialog.getByRole('button', { name: 'Отмена' })
  await expect(cancel).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await cancel.click()
  await expect(dialog).toHaveCount(0)
  expect(deletes).toBe(0)

  await remove.click()
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click()
  await expect(page).toHaveURL('/app/exercises')
  await expect(page.getByRole('status')).toHaveText('В каталоге пока нет упражнений.')
  expect(deletes).toBe(1)
})

test('ошибка 403 сохраняет заполненную форму и не закрывает подтверждение удаления', async ({ page }) => {
  await page.route(`**${exercisePath}`, (route) => route.request().method() === 'GET'
    ? route.fulfill({ json: exercise })
    : route.fulfill({ status: 403, json: { error: 'forbidden' } }))

  await page.goto(detailURL)
  await page.getByRole('button', { name: 'Редактировать' }).click()
  const form = page.getByRole('form', { name: 'Редактировать упражнение' })
  const name = form.getByLabel('Название')
  await name.fill('Жим штанги лёжа')
  await form.getByRole('button', { name: 'Сохранить' }).click()
  await expect(form.getByRole('alert')).toHaveText(forbidden)
  await expect(name).toHaveValue('Жим штанги лёжа')
  await form.getByRole('button', { name: 'Отмена' }).click()

  await page.getByRole('button', { name: 'Удалить упражнение' }).click()
  const dialog = page.getByRole('dialog', { name: 'Удалить упражнение?' })
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText(forbidden)
  await dialog.getByRole('button', { name: 'Отмена' }).click()
  await expect(page).toHaveURL(detailURL)
  await expect(page.getByRole('heading', { name: exercise.name, level: 1 })).toBeVisible()
})

test('после обновления токена без роли admin действия управления скрываются', async ({ page }) => {
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [exercise] }))
  await page.route(`**${exercisePath}`, (route) => route.request().headers().authorization === `Bearer ${userToken}`
    ? route.fulfill({ json: exercise })
    : route.fulfill({ status: 401 }))

  await page.goto('/app/exercises')
  await expect(page.getByRole('button', { name: 'Создать упражнение' })).toBeVisible()
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: userToken } }))
  await page.getByRole('link', { name: exercise.name }).click()

  await expect(page.getByRole('heading', { name: exercise.name, level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Редактировать' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Удалить упражнение' })).toHaveCount(0)
  await page.getByRole('link', { name: 'К списку упражнений' }).click()
  await expect(page.getByRole('link', { name: exercise.name })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Создать упражнение' })).toHaveCount(0)
})
