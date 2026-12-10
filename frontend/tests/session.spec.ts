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

    if (pathname === '/api/refresh') {
      refreshRequests++
      const cookie = (await request.headerValue('cookie')) ?? ''
      if (!postWithCSRF) {
        await route.fulfill({ status: 403, json: { error: 'invalid CSRF protection header' } })
        return
      }
      if (!cookie.split('; ').includes(`refresh_token=${validRefresh}`)) {
        await route.fulfill({ status: 401, json: { error: 'invalid refresh token' } })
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
  await signIn(page)

  await expect(page).toHaveURL(/\/app\/profile$/)
  await expect(page.getByText(fullName, { exact: true })).toBeVisible()
  expect(gateway.refreshRequests()).toBe(1)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Профиль' })).toBeVisible()
  await expect(page.getByText(fullName, { exact: true })).toBeVisible()
  expect(gateway.refreshRequests()).toBe(2)
  expect(gateway.accountRequests()).toBe(2)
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
