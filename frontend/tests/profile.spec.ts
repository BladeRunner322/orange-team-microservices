import { expect, test } from '@playwright/test'

const emptyProfileData = {
  user_id: '9ab37424-ce64-4904-a5fb-7c63fb166c4e',
  created_at: '2026-12-10T09:00:00Z',
  profile_completed: false,
}

const emptyProfile = {
  ...emptyProfileData,
  workout_score: 0,
  workout_score_available: true,
}

const completedProfileData = {
  ...emptyProfileData,
  sex: 'female',
  birth_date: '1997-03-12',
  height_cm: 172,
  weight_kg: 64.5,
  updated_at: '2026-12-10T10:00:00Z',
  profile_completed: true,
}

const completedProfile = {
  ...completedProfileData,
  workout_score: 1248,
  workout_score_available: true,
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

test('редактирование отправляет только изменённое поле и сохраняет очки', async ({ page }) => {
  let profile = completedProfileData
  const patches: unknown[] = []
  await page.route('**/api/users/me', (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({ json: { ...completedProfile, ...profile } })
    }
    expect(request.method()).toBe('PATCH')
    expect(request.headers().authorization).toBe('Bearer test-token')
    expect(request.headers()['content-type']).toBe('application/json')
    patches.push(request.postDataJSON())
    profile = { ...profile, weight_kg: 68.2 }
    return route.fulfill({ json: profile })
  })

  await page.goto('/app/profile')

  const edit = page.getByRole('button', { name: 'Редактировать' })
  const save = page.getByRole('button', { name: 'Сохранить', exact: true })
  const weight = page.getByLabel('Вес, кг')
  await edit.click()
  await expect(weight).toHaveValue('64,5')
  await expect(save).toBeDisabled()
  await weight.fill('70')
  await page.getByRole('button', { name: 'Отмена' }).click()
  await expect(edit).toBeFocused()
  expect(patches).toEqual([])

  await edit.click()
  await expect(weight).toHaveValue('64,5')
  await weight.fill('68,2')
  await save.click()

  const details = page.getByRole('region', { name: 'Личные данные' })
  await expect(details.getByRole('status')).toHaveText('Профиль сохранён.')
  await expect(details.locator('dd')).toHaveText(['Женский', '12 марта 1997 г.', '172 см', '68,2 кг'])
  const score = page.getByRole('region', { name: 'Очки за тренировки' })
  await expect(score.getByText(new Intl.NumberFormat('ru-RU').format(1248), { exact: true })).toBeVisible()
  expect(patches).toEqual([{ weight_kg: 68.2 }])

  await page.reload()
  await expect(details.getByText('68,2 кг')).toBeVisible()
})

test('на телефоне можно сбросить все поля, отправив null', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.route('**/api/users/me', (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({ json: completedProfile })
    }
    expect(request.method()).toBe('PATCH')
    expect(request.postDataJSON()).toEqual({ sex: null, birth_date: null, height_cm: null, weight_kg: null })
    return route.fulfill({ json: emptyProfileData })
  })

  await page.goto('/app/profile')
  await page.getByRole('button', { name: 'Редактировать' }).click()

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByLabel('Пол', { exact: true }).selectOption('')
  await page.getByRole('button', { name: 'Очистить дату' }).click()
  await expect(page.getByRole('textbox', { name: 'Дата рождения' })).toHaveValue('')
  await page.getByLabel('Рост, см').clear()
  await page.getByLabel('Вес, кг').clear()
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()

  await expect(page.getByText('Профиль не заполнен')).toBeVisible()
  await expect(page.getByText('Нет данных', { exact: true })).toHaveCount(4)
})

test('календарь на телефоне позволяет сразу выбрать месяц и год рождения', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.route('**/api/users/me', (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({ json: completedProfile })
    }
    expect(request.method()).toBe('PATCH')
    expect(request.postDataJSON()).toEqual({ birth_date: '1990-05-15' })
    return route.fulfill({ json: { ...completedProfileData, birth_date: '1990-05-15' } })
  })

  await page.goto('/app/profile')
  await page.getByRole('button', { name: 'Редактировать' }).click()
  const openCalendar = page.getByRole('button', { name: 'Открыть календарь' })
  const calendar = page.getByRole('dialog', { name: 'Дата рождения' })
  const birthDate = page.getByRole('textbox', { name: 'Дата рождения' })
  await expect(birthDate).toHaveValue('12.03.1997')

  await openCalendar.click()
  await expect(calendar).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(calendar).toBeHidden()
  await expect(openCalendar).toBeFocused()

  await openCalendar.click()
  const year = calendar.getByRole('combobox', { name: 'Выберите год' })
  const month = calendar.getByRole('combobox', { name: 'Выберите месяц' })
  await expect(year).toHaveValue('1997')
  expect(await calendar.evaluate((element) => element.scrollWidth)).toBeLessThan(320)
  await year.selectOption({ label: '1990' })
  await month.selectOption({ label: 'май' })
  await calendar.getByRole('button', { name: /15 мая 1990/ }).click()

  await expect(calendar).toBeHidden()
  await expect(birthDate).toHaveValue('15.05.1990')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByText('15 мая 1990 г.', { exact: true })).toBeVisible()
})

test('ручной ввод даты проверяет день и преобразует восемь цифр в формат API', async ({ page }) => {
  const patches: unknown[] = []
  await page.route('**/api/users/me', (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({ json: completedProfile })
    }
    patches.push(request.postDataJSON())
    return route.fulfill({ json: { ...completedProfileData, birth_date: '2000-02-29' } })
  })

  await page.goto('/app/profile')
  await page.getByRole('button', { name: 'Редактировать' }).click()
  const birthDate = page.getByRole('textbox', { name: 'Дата рождения' })
  const save = page.getByRole('button', { name: 'Сохранить', exact: true })
  await birthDate.fill('29.02.1999')
  await save.click()
  await expect(page.getByRole('alert')).toHaveText('Введите корректную дату рождения в формате ДД.ММ.ГГГГ.')
  expect(patches).toEqual([])

  await birthDate.fill('29022000')
  await birthDate.press('Tab')
  await expect(birthDate).toHaveValue('29.02.2000')
  await save.click()
  await expect(page.getByText('29 февраля 2000 г.', { exact: true })).toBeVisible()
  expect(patches).toEqual([{ birth_date: '2000-02-29' }])
})

test('ошибка валидации оставляет форму открытой и позволяет исправить данные', async ({ page }) => {
  await page.route('**/api/users/me', (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({ json: completedProfile })
    }
    const patch = request.postDataJSON()
    if (patch.height_cm === 250) {
      return route.fulfill({ status: 400, json: { error: 'invalid height' } })
    }
    expect(patch).toEqual({ height_cm: 180 })
    return route.fulfill({ json: { ...completedProfileData, height_cm: 180 } })
  })

  await page.goto('/app/profile')
  await page.getByRole('button', { name: 'Редактировать' }).click()
  const height = page.getByLabel('Рост, см')
  const save = page.getByRole('button', { name: 'Сохранить', exact: true })
  await height.fill('250')
  await save.click()

  await expect(page.getByRole('alert')).toHaveText('Введите рост от 140 до 210 см.')
  await expect(height).toHaveValue('250')
  await height.fill('180')
  await save.click()

  await expect(page.getByText('180 см', { exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('при 401 сохранение повторяет тот же PATCH с обновлённым токеном', async ({ page }) => {
  const tokens: (string | undefined)[] = []
  let refreshRequests = 0
  await page.route('**/api/refresh', (route) => {
    refreshRequests++
    return route.fulfill({ json: { access_token: refreshRequests === 1 ? 'test-token' : 'renewed-token' } })
  })
  await page.route('**/api/users/me', (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({ json: completedProfile })
    }
    expect(request.method()).toBe('PATCH')
    expect(request.postDataJSON()).toEqual({ height_cm: 180 })
    const token = request.headers().authorization
    tokens.push(token)
    return token === 'Bearer renewed-token'
      ? route.fulfill({ json: { ...completedProfileData, height_cm: 180 } })
      : route.fulfill({ status: 401 })
  })

  await page.goto('/app/profile')
  await page.getByRole('button', { name: 'Редактировать' }).click()
  await page.getByLabel('Рост, см').fill('180')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()

  await expect(page.getByText('180 см', { exact: true })).toBeVisible()
  expect(tokens).toEqual(['Bearer test-token', 'Bearer renewed-token'])
  expect(refreshRequests).toBe(2)
})

test('после временного сбоя восстановления сессии введённые данные остаются в форме', async ({ page }) => {
  const patches: unknown[] = []
  await page.route('**/api/users/me', (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({ json: completedProfile })
    }
    patches.push(request.postDataJSON())
    return request.headers().authorization === 'Bearer renewed-token'
      ? route.fulfill({ json: { ...completedProfileData, height_cm: 180 } })
      : route.fulfill({ status: 401 })
  })

  await page.goto('/app/profile')
  await page.getByRole('button', { name: 'Редактировать' }).click()
  await page.route('**/api/refresh', (route) => route.fulfill({ json: { access_token: 'renewed-token' } }))
  await page.route('**/api/refresh', (route) => route.fulfill({ status: 503 }), { times: 1 })
  const height = page.getByLabel('Рост, см')
  const save = page.getByRole('button', { name: 'Сохранить', exact: true })
  await height.fill('180')
  await save.click()

  await expect(page.getByRole('heading', { name: 'Не удалось восстановить сессию' })).toBeVisible()
  await page.getByRole('button', { name: 'Повторить' }).click()
  await expect(height).toBeVisible()
  await expect(height).toHaveValue('180')
  expect(patches).toEqual([{ height_cm: 180 }])

  await save.click()
  await expect(page.getByText('180 см', { exact: true })).toBeVisible()
  expect(patches).toEqual([{ height_cm: 180 }, { height_cm: 180 }])
})
