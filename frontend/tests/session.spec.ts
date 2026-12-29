import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const fullName = 'Мария Иванова'

async function mockGateway(page: Page) {
  let validRefresh = 'refresh-existing'
  let accessToken: string | undefined
  let refreshRequests = 0
  let accountRequests = 0
  let issued = 0

  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const postWithCSRF = request.method() === 'POST' && request.headers()['x-csrf-protection'] === '1'

    if (pathname === '/api/refresh' || pathname === '/api/logout') {
      const refreshing = pathname === '/api/refresh'
      if (refreshing) {
        refreshRequests++
      }
      const cookie = (await request.headerValue('cookie')) ?? ''
      const refreshCookie = cookie.split('; ').find((part) => part.startsWith('refresh_token='))
      if (!postWithCSRF) {
        await route.fulfill({ status: 403, json: { error: 'invalid CSRF protection header' } })
        return
      }
      if (!refreshCookie) {
        await route.fulfill({ status: 401, json: { error: 'missing refresh token' } })
        return
      }
      if (refreshCookie !== `refresh_token=${validRefresh}`) {
        await route.fulfill({ status: refreshing ? 401 : 400, json: { error: 'invalid refresh token' } })
        return
      }
      if (!refreshing) {
        validRefresh = 'logged-out'
        await route.fulfill({
          headers: { 'Set-Cookie': 'refresh_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' },
          json: { status: 'logged out' },
        })
        return
      }
    } else if (pathname === '/api/account/me') {
      accountRequests++
      if (!accessToken || request.headers().authorization !== `Bearer ${accessToken}`) {
        await route.fulfill({ status: 401, json: { error: 'invalid or expired token' } })
        return
      }
      await route.fulfill({ json: { full_name: fullName } })
      return
    } else if (pathname === '/api/users/me') {
      if (!accessToken || request.headers().authorization !== `Bearer ${accessToken}`) {
        await route.fulfill({ status: 401, json: { error: 'invalid or expired token' } })
        return
      }
      await route.fulfill({ json: {
        user_id: '9ab37424-ce64-4904-a5fb-7c63fb166c4e',
        profile_completed: false,
        created_at: '2026-12-10T09:00:00Z',
        workout_score: 0,
        workout_score_available: true,
      } })
      return
    } else if (pathname !== '/api/login' || !postWithCSRF) {
      await route.fulfill({ status: 404, json: { error: 'unexpected request' } })
      return
    }

    issued++
    accessToken = `access-${issued}`
    validRefresh = `refresh-${issued}`
    await route.fulfill({
      headers: { 'Set-Cookie': `refresh_token=${validRefresh}; Path=/; HttpOnly; SameSite=Lax` },
      json: { access_token: accessToken, token_type: 'Bearer' },
    })
  })

  return {
    refreshRequests: () => refreshRequests,
    accountRequests: () => accountRequests,
    expireSession: () => { validRefresh = 'expired-on-server' },
  }
}

async function signIn(page: Page) {
  await page.getByLabel('Электронная почта').fill('maria@example.com')
  await page.getByLabel('Пароль', { exact: true }).fill('test-password')
  await page.getByRole('button', { name: 'Войти', exact: true }).click()
}

test('вход и перезагрузка сохраняют доступ к запрошенной странице', async ({ page }) => {
  const gateway = await mockGateway(page)
  await page.goto('/app/profile')
  await expect(page).toHaveURL(/\/app\/login$/)
  await expect(page.getByRole('heading', { name: 'Профиль' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Solo Leveling' })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Solo Leveling' })).toBeFocused()
  await page.keyboard.press('Tab')
  const email = page.getByLabel('Электронная почта')
  await expect(email).toBeFocused()
  await expect(email).toHaveCSS('outline-style', 'solid')
  await email.fill('maria@example.com')
  await page.keyboard.press('Tab')
  const password = page.getByLabel('Пароль', { exact: true })
  await expect(password).toBeFocused()
  await password.fill('test-password')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Показать' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(password).toBeFocused()
  await page.keyboard.press('Enter')

  await expect(page).toHaveURL(/\/app\/profile$/)
  await expect(page.getByText(fullName, { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Очки за тренировки' }).getByText('0', { exact: true })).toBeVisible()
  expect(gateway.refreshRequests()).toBe(1)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Профиль' })).toBeVisible()
  await expect(page.getByText(fullName, { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Очки за тренировки' }).getByText('0', { exact: true })).toBeVisible()
  expect(gateway.refreshRequests()).toBe(2)
  expect(gateway.accountRequests()).toBe(2)
})

test('после перехода по ссылке фокус и прокрутка переходят к новому экрану', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await mockGateway(page)
  const workout = {
    status: 'planned', workout_score: 0, intensity: null, is_deleted: false,
    created_at: '2026-12-10T09:00:00Z',
  }
  const workouts = Array.from({ length: 10 }, (_, index) => ({ ...workout, id: `test-workout-${index}` }))
  const lastId = 'test-workout-9'
  await page.route('**/api/workouts', (route) => route.fulfill({ json: workouts }))
  await page.route(`**/api/workouts/${lastId}`, (route) => route.fulfill({ json: { ...workout, id: lastId } }))
  await page.route(`**/api/workouts/${lastId}/exercises`, (route) => route.fulfill({ json: [] }))
  await page.route('**/api/exercises', (route) => route.fulfill({ json: [] }))
  await page.goto('/app/login')
  await signIn(page)

  const nav = page.getByRole('navigation', { name: 'Основная навигация' })
  await nav.getByRole('link', { name: 'Тренировки' }).press('Enter')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Тренировки', level: 1 })).toBeVisible()
  await expect(main).toBeFocused()
  const create = main.getByRole('button', { name: 'Создать тренировку' })
  await expect(create).toBeEnabled()
  await page.keyboard.press('Tab')
  await expect(create).toBeFocused()

  const lastWorkout = main.locator(`a[href="/app/workouts/${lastId}"]`)
  await lastWorkout.focus()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`/app/workouts/${lastId}`)
  await expect(main.getByRole('heading', { name: 'Тренировка', level: 1 })).toBeInViewport()
  await expect(main).toBeFocused()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('после истечения сессии открывается вход', async ({ page }) => {
  const gateway = await mockGateway(page)
  await page.goto('/app/login')
  await signIn(page)
  await expect(page).toHaveURL(/\/app\/leaderboard$/)
  await expect(page.getByText(fullName, { exact: true })).toBeVisible()

  gateway.expireSession()
  await page.reload()

  await expect(page).toHaveURL(/\/app\/login$/)
  await expect(page.getByRole('heading', { name: 'Вход в приложение' })).toBeVisible()
  await expect(page.getByText(fullName, { exact: true })).toHaveCount(0)
  expect(gateway.accountRequests()).toBe(1)
})

test('после сетевого сбоя восстановление можно повторить', async ({ page, context, baseURL }) => {
  await mockGateway(page)
  await context.addCookies([{ name: 'refresh_token', value: 'refresh-existing', url: baseURL!, httpOnly: true }])
  await page.route('**/api/refresh', (route) => route.abort(), { times: 1 })

  await page.goto('/app/profile')
  await expect(page.getByRole('alert')).toHaveText('Проверьте соединение и попробуйте ещё раз.')
  await expect(page.getByRole('heading', { name: 'Профиль' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Повторить' }).click()

  await expect(page).toHaveURL(/\/app\/profile$/)
  await expect(page.getByText(fullName, { exact: true })).toBeVisible()
})

test('выход удаляет cookie и закрывает доступ к защищённой странице', async ({ page, context }) => {
  await mockGateway(page)
  await page.goto('/app/login')
  await signIn(page)
  await expect(page.getByText(fullName, { exact: true })).toBeVisible()
  expect((await context.cookies()).some(({ name }) => name === 'refresh_token')).toBe(true)

  const [avatar, name, button] = await page.locator('.app-account-avatar, .app-account-name, .app-account-logout').evaluateAll(
    (elements) => elements.map((element) => {
      const { top, left, bottom, height } = element.getBoundingClientRect()
      return { top, left, bottom, center: top + height / 2 }
    }),
  )
  expect(name.center).toBeCloseTo(avatar.center, 0)
  expect(button.top).toBeGreaterThan(avatar.bottom)
  expect(button.top).toBeGreaterThan(name.bottom)
  expect(button.left).toBeCloseTo(avatar.left, 0)

  const logoutButton = page.getByRole('button', { name: 'Выйти из аккаунта', exact: true })
  await expect(logoutButton).toHaveText('Выйти из аккаунта')
  await logoutButton.click()
  await expect(page).toHaveURL(/\/app\/login$/)
  await expect(page.getByText(fullName, { exact: true })).toHaveCount(0)
  expect((await context.cookies()).some(({ name }) => name === 'refresh_token')).toBe(false)

  await page.goto('/app/profile')
  await expect(page).toHaveURL(/\/app\/login$/)
  await expect(page.getByRole('heading', { name: 'Вход в приложение' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Профиль' })).toHaveCount(0)
})

test('на телефоне блок аккаунта находится после содержимого всех разделов', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 874 })
  await mockGateway(page)
  await page.route('**/api/habits', (route) => route.fulfill({ json: [] }))
  await page.route('**/api/workouts', (route) => route.fulfill({ json: [] }))
  await page.goto('/app/login')
  await signIn(page)

  const footer = page.getByRole('contentinfo')
  const nav = page.getByRole('navigation', { name: 'Основная навигация' })
  const logout = page.getByRole('button', { name: 'Выйти из аккаунта' })
  await expect(footer.getByText(fullName, { exact: true })).toBeVisible()

  for (const section of ['Рейтинг', 'Тренировки', 'Привычки', 'Упражнения', 'Профиль']) {
    await nav.getByRole('link', { name: section, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: section })).toBeVisible()
    await expect(footer.getByRole('button', { name: 'Выйти из аккаунта' })).toBeVisible()
    await expect(logout).toHaveCount(1)

    const main = await page.getByRole('main').boundingBox()
    const account = await footer.boundingBox()
    expect(account!.y).toBeGreaterThanOrEqual(main!.y + main!.height)
    expect(account!.y + account!.height).toBeGreaterThanOrEqual(874)
  }

  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(footer).toHaveCount(0)
  await expect(page.getByRole('banner').getByRole('button', { name: 'Выйти из аккаунта' })).toBeVisible()

  await page.setViewportSize({ width: 402, height: 874 })
  await footer.getByRole('button', { name: 'Выйти из аккаунта' }).click()
  await expect(page).toHaveURL(/\/app\/login$/)
})

test('при ошибке выхода сессия очищается локально и запрос можно повторить', async ({ page, context }) => {
  await mockGateway(page)
  await page.route('**/api/logout', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto('/app/login')
  await signIn(page)
  await expect(page.getByText(fullName, { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Выйти из аккаунта', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/login$/)
  await expect(page.getByRole('alert')).toHaveText('Сервер не подтвердил выход из аккаунта.')
  await expect(page.getByText(fullName, { exact: true })).toHaveCount(0)
  expect((await context.cookies()).some(({ name }) => name === 'refresh_token')).toBe(true)

  await page.getByRole('button', { name: 'Повторить выход' }).click()
  await expect(page.getByRole('heading', { name: 'Вход в приложение' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect((await context.cookies()).some(({ name }) => name === 'refresh_token')).toBe(false)
})
