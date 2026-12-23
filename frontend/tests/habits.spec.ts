import { expect, test } from '@playwright/test'

const accessToken = 'test-user-token'
const habit = {
  id: 'af6cda84-1464-4314-9a9c-9a65bd7518e6',
  user_id: '91d37f1b-adf9-4286-a246-ccd07d8d27cd',
  name: 'Читать каждый день',
  description: 'Десять страниц перед сном.',
  streak: 0,
  completed_today: false,
  is_deleted: false,
  created_at: '2026-12-10T09:00:00Z',
}
const listURL = '/app/habits'
const detailURL = `${listURL}/${habit.id}`
const habitAPI = `**/api/habits/${habit.id}`

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: accessToken } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Тестовый аккаунт' } }))
})

test('обычный пользователь создаёт привычку, открывает карточку из списка и очищает описание', async ({ page }) => {
  let saved: typeof habit | undefined
  await page.route('**/api/habits', (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
    if (request.method() === 'GET') return route.fulfill({ json: saved ? [saved] : [] })

    expect(request.method()).toBe('POST')
    expect(request.postDataJSON()).toEqual({ name: habit.name, description: habit.description })
    saved = habit
    return route.fulfill({ status: 201, json: saved })
  })
  await page.route(habitAPI, (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
    if (request.method() === 'GET') return route.fulfill({ json: saved })

    expect(request.method()).toBe('PATCH')
    expect(request.postDataJSON()).toEqual({ description: '' })
    saved = { ...habit, description: '' }
    return route.fulfill({ json: saved })
  })

  await page.goto(listURL)
  await expect(page.getByRole('status')).toHaveText('У вас пока нет привычек.')
  await page.getByRole('button', { name: 'Создать привычку' }).click()
  const create = page.getByRole('form', { name: 'Новая привычка' })
  const name = create.getByLabel('Название')
  await expect(name).toBeFocused()
  await name.fill('   ')
  await create.getByRole('button', { name: 'Создать', exact: true }).click()
  await expect(create.getByRole('alert')).toHaveText('Введите название от 1 до 100 символов.')
  await name.fill(` ${habit.name} `)
  await create.getByLabel('Описание').fill(habit.description)
  await create.getByRole('button', { name: 'Создать', exact: true }).click()
  await expect(page).toHaveURL(detailURL)
  await expect(page.getByRole('heading', { name: habit.name, level: 1 })).toBeVisible()
  await expect(page.getByText(habit.description)).toBeVisible()

  await page.getByRole('link', { name: 'К списку привычек' }).click()
  await page.getByRole('link', { name: habit.name }).click()
  await expect(page).toHaveURL(detailURL)
  const edit = page.getByRole('button', { name: 'Редактировать' })
  await edit.click()
  const editor = page.getByRole('form', { name: 'Редактировать привычку' })
  const save = editor.getByRole('button', { name: 'Сохранить' })
  await expect(editor.getByLabel('Название')).toHaveValue(habit.name)
  await expect(editor.getByLabel('Описание')).toHaveValue(habit.description)
  await expect(save).toBeDisabled()
  await editor.getByLabel('Описание').clear()
  await save.click()
  await expect(editor).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(page.getByText('Описание не добавлено.')).toBeVisible()
})

test('на телефоне удаление требует подтверждения, а после сбоя его можно повторить', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const longHabit = { ...habit, name: 'ДлинноеНазвание'.repeat(6) }
  let deleteRequests = 0
  await page.route('**/api/habits', (route) => route.fulfill({ json: [] }))
  await page.route(habitAPI, (route) => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: longHabit })

    expect(request.method()).toBe('DELETE')
    expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
    deleteRequests++
    return route.fulfill({ status: deleteRequests === 1 ? 503 : 204 })
  })

  await page.goto(detailURL)
  const remove = page.getByRole('button', { name: 'Удалить привычку' })
  await remove.click()
  const dialog = page.getByRole('dialog', { name: 'Удалить привычку?' })
  const cancel = dialog.getByRole('button', { name: 'Отмена' })
  await expect(cancel).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await cancel.click()
  await expect(dialog).toHaveCount(0)
  await expect(remove).toBeFocused()
  expect(deleteRequests).toBe(0)

  await remove.click()
  const confirm = dialog.getByRole('button', { name: 'Удалить', exact: true })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toHaveText('Сервис привычек временно недоступен. Попробуйте ещё раз.')
  await expect(page).toHaveURL(detailURL)
  await confirm.click()
  await expect(page).toHaveURL(listURL)
  await expect(page.getByRole('status')).toHaveText('У вас пока нет привычек.')
  expect(deleteRequests).toBe(2)
})

test('после ошибки загрузки можно повторить запрос, удалённая карточка доступна только для чтения', async ({ page }) => {
  await page.route('**/api/habits', (route) => route.fulfill({ status: 503 }))
  await page.route(habitAPI, (route) => route.fulfill({ json: { ...habit, is_deleted: true } }))

  await page.goto(listURL)
  await expect(page.getByRole('alert')).toHaveText('Сервис привычек временно недоступен.')
  await page.route('**/api/habits', (route) => route.fulfill({ json: [habit] }))
  await page.getByRole('button', { name: 'Повторить' }).click()
  await page.getByRole('link', { name: habit.name }).click()
  await expect(page.getByRole('status')).toHaveText('Привычка удалена.')
  await expect(page.getByRole('button', { name: 'Редактировать' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Удалить привычку' })).toHaveCount(0)
})
