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
const historyAPI = (url: URL) => url.pathname === `/api/habits/${habit.id}/completions`
const today = '2026-12-23'
const now = new Date(`${today}T00:05:00Z`)
const nextDay = '2026-12-24'
const beforeMidnight = new Date(`${today}T23:59:59Z`)
const afterMidnight = new Date(`${nextDay}T00:00:01Z`)

function completionOn(date: string) {
  return { habit_id: habit.id, date, created_at: `${date}T00:03:00Z` }
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: accessToken } }))
  await page.route('**/api/account/me', (route) => route.fulfill({ json: { full_name: 'Тестовый аккаунт' } }))
  await page.route(historyAPI, (route) => route.fulfill({ json: [] }))
})

test('карточка показывает действия над баннером, а статус и серию рядом', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.clock.setFixedTime(now)
  const namedHabit = { ...habit, name: 'Утренняя прогулка', completed_today: true, streak: 5 }
  await page.route('**/api/habits', (route) => route.fulfill({ json: [namedHabit] }))
  await page.route(habitAPI, (route) => route.fulfill({ json: namedHabit }))
  await page.route(historyAPI, (route) => route.fulfill({ json: [completionOn(today)] }))

  await page.goto(listURL)
  const heading = page.getByRole('main').locator('.section-header')
  await expect(heading.getByRole('heading', { name: 'Привычки', level: 1 })).toBeVisible()
  await expect(heading.getByText('Трекер ежедневных привычек')).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: namedHabit.name }).click()
  await expect(heading.getByRole('heading', { name: namedHabit.name, level: 1 })).toBeVisible()
  await expect(heading.getByText('Solo Leveling', { exact: true })).toBeVisible()
  await expect(heading.getByText(namedHabit.description)).toBeVisible()

  const completion = page.getByRole('region', { name: 'Сегодня, 23 декабря' })
  const streak = page.getByRole('region', { name: 'Текущая серия' })
  const history = page.getByRole('region', { name: 'История выполнений' })
  await expect(completion.getByRole('status')).toHaveText('Выполнено')
  await expect(completion.getByRole('status').locator('svg')).toBeVisible()
  await expect(streak.locator('svg')).toBeVisible()
  await expect(history.getByRole('table', { name: /декабрь 2026/i })).toBeVisible()

  const edit = (await page.getByRole('button', { name: 'Редактировать' }).boundingBox())!
  const banner = (await heading.boundingBox())!
  const desktopCompletion = (await completion.boundingBox())!
  const desktopStreak = (await streak.boundingBox())!
  expect(edit.y + edit.height).toBeLessThan(banner.y)
  expect(desktopCompletion.y).toBeGreaterThan(banner.y + banner.height)
  expect(desktopCompletion.y).toBe(desktopStreak.y)
  expect(desktopStreak.x).toBeGreaterThan(desktopCompletion.x + desktopCompletion.width)
  expect(desktopStreak.width).toBeCloseTo(desktopCompletion.width)

  await page.setViewportSize({ width: 320, height: 740 })
  await expect(page.getByRole('contentinfo').getByRole('button', { name: 'Выйти из аккаунта' })).toBeVisible()
  const mobileCompletion = (await completion.boundingBox())!
  const mobileStreak = (await streak.boundingBox())!
  const mobileHistory = (await history.boundingBox())!
  expect(mobileStreak.x).toBe(mobileCompletion.x)
  expect(mobileStreak.y).toBeGreaterThan(mobileCompletion.y + mobileCompletion.height)
  expect(mobileHistory.y).toBeGreaterThan(mobileStreak.y + mobileStreak.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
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
  await page.clock.setFixedTime(now)
  await page.route('**/api/habits', (route) => route.fulfill({ status: 503 }))
  await page.route(habitAPI, (route) => route.fulfill({ json: { ...habit, is_deleted: true } }))
  await page.route(historyAPI, (route) => route.fulfill({ json: [completionOn(today)] }))

  await page.goto(listURL)
  await expect(page.getByRole('alert')).toHaveText('Сервис привычек временно недоступен.')
  await page.route('**/api/habits', (route) => route.fulfill({ json: [habit] }))
  await page.getByRole('button', { name: 'Повторить' }).click()
  await page.getByRole('link', { name: habit.name }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Привычка удалена.' })).toBeVisible()
  await expect(page.locator('.habit-calendar time[data-completed]')).toHaveAttribute('datetime', today)
  await expect(page.getByRole('button', { name: 'Редактировать' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Удалить привычку' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Отметить выполнение' })).toHaveCount(0)
})

test('отметка и её отмена показывают статус из Gateway после повторного чтения', async ({ page }) => {
  await page.clock.setFixedTime(now)
  let completed = false
  let description = habit.description
  let pauseNextRead = false
  let pauseNextHistory = false
  const calls: string[] = []
  let releasePost!: () => void
  let releaseRead!: () => void
  let releaseHistory!: () => void
  const postReply = new Promise<void>((resolve) => { releasePost = resolve })
  const readReply = new Promise<void>((resolve) => { releaseRead = resolve })
  const historyReply = new Promise<void>((resolve) => { releaseHistory = resolve })

  await page.route('**/api/habits', (route) => route.fulfill({
    json: [{ ...habit, description, completed_today: completed, streak: completed ? 1 : 0 }],
  }))
  await page.route(habitAPI, async (route) => {
    const request = route.request()
    if (request.method() === 'PATCH') {
      expect(request.postDataJSON()).toEqual({ description: '' })
      description = ''
      return route.fulfill({ json: { ...habit, description, completed_today: false } })
    }

    expect(request.method()).toBe('GET')
    if (pauseNextRead) {
      pauseNextRead = false
      calls.push('GET')
      await readReply
    }
    await route.fulfill({ json: { ...habit, description, completed_today: completed, streak: completed ? 1 : 0 } })
  })
  await page.route(historyAPI, async (route) => {
    if (pauseNextHistory) {
      pauseNextHistory = false
      await historyReply
    }
    await route.fulfill({ json: completed ? [completionOn(today)] : [] })
  })
  await page.route(`${habitAPI}/complete`, async (route) => {
    const request = route.request()
    expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
    expect(request.postDataJSON()).toEqual({ date: today })
    calls.push(request.method())
    if (request.method() === 'POST') {
      await postReply
      pauseNextRead = true
      pauseNextHistory = true
    } else {
      expect(request.method()).toBe('DELETE')
    }
    completed = request.method() === 'POST'
    await route.fulfill({ status: 204 })
  })

  await page.goto(listURL)
  const card = page.getByRole('link', { name: habit.name })
  await expect(card).toHaveAccessibleDescription('Сегодня не выполнено Серия 0 дней')
  await card.click()
  const completion = page.getByRole('region', { name: /^Сегодня,/ })
  const streak = page.getByRole('region', { name: 'Текущая серия' })
  const history = page.getByRole('region', { name: 'История выполнений' })
  const dates = history.locator('time[data-completed]')
  const week = history.getByRole('button', { name: '7 дней' })
  await week.click()
  const historyStatus = history.getByRole('status')
  const calendar = history.getByRole('table').first()
  await expect(historyStatus).toHaveText('За этот период выполнений нет.')
  const calendarTop = () => calendar.evaluate((table) => table.getBoundingClientRect().top + window.scrollY)
  const initialTop = await calendarTop()
  const calendarBox = (await calendar.boundingBox())!
  expect((await historyStatus.boundingBox())!.y).toBeGreaterThanOrEqual(calendarBox.y + calendarBox.height)
  const status = completion.getByRole('status')
  const mark = completion.getByRole('button', { name: 'Отметить выполнение' })
  await expect(status).toHaveText('Не выполнено')
  await mark.click()
  await expect(mark).toBeDisabled()
  await expect.poll(() => calls).toEqual(['POST'])
  await expect(status).toHaveText('Не выполнено')

  releasePost()
  await expect.poll(() => calls).toEqual(['POST', 'GET'])
  await expect(status).toHaveText('Не выполнено')
  await expect(historyStatus).toHaveText('Загружаем историю…')
  expect(await calendarTop()).toBe(initialTop)
  releaseHistory()
  releaseRead()
  await expect(status).toHaveText('Выполнено')
  await expect(week).toHaveAttribute('aria-pressed', 'true')
  await expect(dates).toHaveAttribute('datetime', today)
  expect(await calendarTop()).toBe(initialTop)
  await expect(streak.getByText('1 день', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Редактировать' }).click()
  const editor = page.getByRole('form', { name: 'Редактировать привычку' })
  await editor.getByLabel('Описание').clear()
  await editor.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByText('Описание не добавлено.')).toBeVisible()
  await expect(status).toHaveText('Выполнено')
  await expect(streak.getByText('1 день', { exact: true })).toBeVisible()
  await expect(week).toHaveAttribute('aria-pressed', 'true')

  const back = page.getByRole('link', { name: 'К списку привычек' })
  await back.click()
  await expect(card).toHaveAccessibleDescription('Сегодня выполнено Серия 1 день')
  await card.click()
  await week.click()
  await expect(dates).toHaveAttribute('datetime', today)
  await completion.getByRole('button', { name: 'Отменить отметку' }).click()
  await expect(status).toHaveText('Не выполнено')
  await expect(history.getByRole('status')).toHaveText('За этот период выполнений нет.')
  expect(await calendarTop()).toBe(initialTop)
  await expect(dates).toHaveCount(0)
  await expect(streak.getByText('0 дней', { exact: true })).toBeVisible()
  await expect(mark).toBeEnabled()
  expect(calls).toEqual(['POST', 'GET', 'DELETE'])
  await back.click()
  await expect(card).toHaveAccessibleDescription('Сегодня не выполнено Серия 0 дней')
})

test('после полуночи UTC первое нажатие перечитывает карточку и календарь', async ({ page }) => {
  await page.clock.setFixedTime(beforeMidnight)
  let date = today
  let completed = true
  let releaseHistory!: () => void
  const pendingHistory = new Promise<void>((resolve) => { releaseHistory = resolve })
  const historyEndDates: Array<string | null> = []
  const mutations: { method: string; body: unknown }[] = []

  await page.route(habitAPI, (route) => route.fulfill({ json: { ...habit, completed_today: completed } }))
  await page.route(historyAPI, async (route) => {
    const to = new URL(route.request().url()).searchParams.get('to')
    historyEndDates.push(to)
    if (to === nextDay) await pendingHistory
    const dates = date === nextDay && completed ? [today, nextDay] : [today]
    return route.fulfill({ json: dates.map(completionOn) })
  })
  await page.route(`${habitAPI}/complete`, (route) => {
    const request = route.request()
    mutations.push({ method: request.method(), body: request.postDataJSON() })
    completed = request.method() === 'POST'
    return route.fulfill({ status: 204 })
  })

  await page.goto(detailURL)
  const completion = page.getByRole('region', { name: /^Сегодня,/ })
  const status = completion.getByRole('status')
  const cancel = completion.getByRole('button', { name: 'Отменить отметку' })
  const mark = completion.getByRole('button', { name: 'Отметить выполнение' })
  const history = page.getByRole('region', { name: 'История выполнений' })
  const nextDayCell = history.getByRole('table').locator(`time[datetime="${nextDay}"]`)
  await expect(cancel).toBeEnabled()
  await expect(nextDayCell).toHaveAttribute('data-outside-period', 'true')

  date = nextDay
  completed = false
  await page.clock.setFixedTime(afterMidnight)

  await cancel.click()
  await expect(status).toHaveText('Не выполнено')
  await expect(completion.getByRole('heading')).toHaveText('Сегодня, 24 декабря')
  await expect(status.locator('svg path')).toHaveCount(0)
  await expect.poll(() => historyEndDates).toContain(nextDay)
  await expect(mark).toBeDisabled()
  expect(mutations).toEqual([])

  releaseHistory()
  await expect(mark).toBeEnabled()
  await expect(nextDayCell).not.toHaveAttribute('data-outside-period', 'true')
  await mark.click()
  await expect(nextDayCell).toHaveAttribute('data-completed', 'true')
  expect(mutations).toEqual([{ method: 'POST', body: { date: nextDay } }])
})

test('повтор запроса после обновления сессии сохраняет дату до полуночи UTC', async ({ page }) => {
  await page.clock.setFixedTime(beforeMidnight)
  let date = today
  let refreshRequests = 0
  let releaseRefresh!: () => void
  const pendingRefresh = new Promise<void>((resolve) => { releaseRefresh = resolve })
  const renewToken = 'test-renewed-token'
  const completed = new Set([today, nextDay])
  const mutations: { method: string; token: string | undefined; body: unknown }[] = []

  await page.route('**/api/refresh', async (route) => {
    refreshRequests++
    if (refreshRequests === 1) return route.fulfill({ json: { access_token: accessToken } })
    await pendingRefresh
    return route.fulfill({ json: { access_token: renewToken } })
  })
  await page.route(habitAPI, (route) => route.fulfill({ json: { ...habit, completed_today: completed.has(date) } }))
  await page.route(historyAPI, (route) => {
    const to = new URL(route.request().url()).searchParams.get('to') ?? date
    return route.fulfill({ json: [...completed].filter((day) => day <= to).map(completionOn) })
  })
  await page.route(`${habitAPI}/complete`, (route) => {
    const request = route.request()
    const token = request.headers().authorization
    const body = request.postDataJSON()
    mutations.push({ method: request.method(), token, body })
    if (token !== `Bearer ${renewToken}`) return route.fulfill({ status: 401 })
    completed.delete(body?.date ?? date)
    return route.fulfill({ status: 204 })
  })

  await page.goto(detailURL)
  const completion = page.getByRole('region', { name: /^Сегодня,/ })
  const cancel = completion.getByRole('button', { name: 'Отменить отметку' })
  await cancel.click()
  await expect.poll(() => refreshRequests).toBe(2)

  date = nextDay
  await page.clock.setFixedTime(afterMidnight)
  releaseRefresh()

  const dates = page.getByRole('region', { name: 'История выполнений' }).locator('time[data-completed]')
  await expect(dates).toHaveAttribute('datetime', nextDay)
  await expect(completion.getByRole('status')).toHaveText('Выполнено')
  await expect(cancel).toBeEnabled()
  expect(mutations).toEqual([
    { method: 'DELETE', token: `Bearer ${accessToken}`, body: { date: today } },
    { method: 'DELETE', token: `Bearer ${renewToken}`, body: { date: today } },
  ])
})

test('ошибка обновления карточки после отметки позволяет повторить только чтение', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  let writes = 0
  let readAvailable = false
  await page.route(habitAPI, (route) => {
    if (writes < 2) return route.fulfill({ json: habit })
    if (!readAvailable) return route.fulfill({ status: 503 })
    return route.fulfill({ json: { ...habit, completed_today: true } })
  })
  await page.route(`${habitAPI}/complete`, (route) => {
    expect(route.request().method()).toBe('POST')
    writes++
    return route.fulfill({ status: writes === 1 ? 503 : 204 })
  })

  await page.goto(detailURL)
  const completion = page.getByRole('region', { name: /^Сегодня,/ })
  const mark = completion.getByRole('button', { name: 'Отметить выполнение' })
  const status = completion.getByRole('status')
  const error = completion.getByRole('alert')
  await mark.click()
  await expect(error).toHaveText('Сервис привычек временно недоступен. Попробуйте ещё раз.')
  await expect(status).toHaveText('Не выполнено')
  await mark.click()
  await expect(error).toHaveText('Не удалось обновить статус выполнения.')
  await expect(mark).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)

  readAvailable = true
  await completion.getByRole('button', { name: 'Повторить загрузку' }).click()
  await expect(status).toHaveText('Выполнено')
  await expect(error).toHaveCount(0)
  expect(writes).toBe(2)
})

test.describe('История выполнений', () => {
  test.use({ timezoneId: 'America/Los_Angeles' })

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(now)
    await page.route(habitAPI, (route) => route.fulfill({ json: { ...habit, streak: 12 } }))
  })

  test('на телефоне история использует даты UTC и показывает серию из карточки', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 })
    await page.route(historyAPI, (route) => {
      const request = route.request()
      expect(request.method()).toBe('GET')
      expect(request.headers().authorization).toBe(`Bearer ${accessToken}`)
      const params = new URL(request.url()).searchParams
      expect(params.get('to')).toBe(today)
      if (params.get('from') === '2026-11-24') {
        return route.fulfill({ json: [completionOn('2026-12-10'), completionOn('2026-12-14')] })
      }
      if (params.get('from') === '2026-12-17') return route.fulfill({ json: [] })
      expect(params.get('from')).toBe('2026-09-25')
      return route.fulfill({ json: [completionOn('2026-10-10')] })
    })

    await page.goto(detailURL)
    const history = page.getByRole('region', { name: 'История выполнений' })
    const dates = history.locator('time[data-completed]')
    const series = page.getByRole('region', { name: 'Текущая серия' }).getByText('12 дней', { exact: true })
    const december = history.getByRole('table', { name: /декабрь 2026/i })
    await expect(history.getByRole('button', { name: '30 дней' })).toHaveAttribute('aria-pressed', 'true')
    const november = history.getByRole('table', { name: /ноябрь 2026/i })
    await expect(november.locator('tbody tr')).toHaveCount(2)
    await expect(december.getByRole('columnheader').first()).toHaveText('Пн')
    await expect(december.locator('tbody tr').first().getByRole('cell').first()).toBeEmpty()
    await expect(december.locator('time[datetime="2026-12-24"]')).toHaveAttribute('data-outside-period', 'true')
    await expect(dates).toHaveCount(2)
    await expect(dates.nth(0)).toHaveAttribute('datetime', '2026-12-10')
    await expect(dates.nth(1)).toHaveAttribute('datetime', '2026-12-14')
    await expect(series).toBeVisible()

    await history.getByRole('button', { name: '7 дней' }).click()
    await expect(history.getByRole('status')).toHaveText('За этот период выполнений нет.')
    await expect(dates).toHaveCount(0)
    await expect(series).toBeVisible()

    await history.getByRole('button', { name: '90 дней' }).click()
    await expect(dates).toHaveAttribute('datetime', '2026-10-10')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  })

  test('историю с ошибкой или некорректной датой можно повторно загрузить за тот же период', async ({ page }) => {
    let response: 'unavailable' | 'invalid' | 'ready' = 'unavailable'
    await page.route(historyAPI, (route) => {
      const params = new URL(route.request().url()).searchParams
      expect(params.get('to')).toBe(today)
      if (params.get('from') === '2026-11-24') return route.fulfill({ json: [] })
      expect(params.get('from')).toBe('2026-12-17')
      if (response === 'unavailable') return route.fulfill({ status: 503 })
      return route.fulfill({ json: [completionOn(response === 'invalid' ? '2026-02-31' : today)] })
    })

    await page.goto(detailURL)
    const history = page.getByRole('region', { name: 'История выполнений' })
    const retry = history.getByRole('button', { name: 'Повторить' })
    const error = history.getByRole('alert')
    await history.getByRole('button', { name: '7 дней' }).click()
    await expect(error).toHaveText('История выполнений временно недоступна.')
    await expect(page.getByRole('button', { name: 'Отметить выполнение' })).toBeEnabled()
    await expect(page.getByRole('region', { name: 'Текущая серия' }).getByText('12 дней', { exact: true }))
      .toBeVisible()

    response = 'invalid'
    await retry.click()
    await expect(error).toHaveText('Не удалось загрузить историю выполнений.')

    response = 'ready'
    await retry.click()
    await expect(history.locator('time[data-completed]')).toHaveAttribute('datetime', today)
    await expect(error).toHaveCount(0)
    await expect(history.getByRole('button', { name: '7 дней' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('смена периода отменяет предыдущий запрос истории', async ({ page }) => {
    const weekRequest = (url: URL) => historyAPI(url) && url.searchParams.get('from') === '2026-12-17'
    const longRequest = (url: URL) => historyAPI(url) && url.searchParams.get('from') === '2026-09-25'
    await page.route(weekRequest, () => {})
    await page.route(longRequest, (route) => route.fulfill({ json: [completionOn('2026-10-10')] }))

    await page.goto(detailURL)
    const history = page.getByRole('region', { name: 'История выполнений' })
    await expect(history.getByRole('status')).toHaveText('За этот период выполнений нет.')
    const requestedWeek = page.waitForRequest((request) => weekRequest(new URL(request.url())))
    await history.getByRole('button', { name: '7 дней' }).click()
    const pending = await requestedWeek
    await expect(history.getByRole('status')).toHaveText('Загружаем историю…')

    const cancelled = page.waitForEvent('requestfailed', (request) => request === pending)
    await history.getByRole('button', { name: '90 дней' }).click()
    await cancelled
    await expect(history.locator('time[data-completed]')).toHaveAttribute('datetime', '2026-10-10')
    await expect(history.getByRole('button', { name: '90 дней' })).toHaveAttribute('aria-pressed', 'true')
  })
})
