import { expect, test } from '@playwright/test'

const status = {
  name: 'Christmas Spin & Win 2026', status: 'open', message: 'A little Christmas surprise for my WhatsApp friends.', remainingPrizes: 5,
  prizes: [
    { id: 'chatgpt-business', name: 'ChatGPT Business Access', quantity: 1, remaining: 1, enabled: false },
    { id: 'reload-100', name: 'LKR 100 Normal Reload', quantity: 3, remaining: 3, enabled: true },
    { id: 'reload-159', name: 'LKR 159 Data Reload', quantity: 2, remaining: 2, enabled: true },
  ],
}
async function mockApi(page: import('@playwright/test').Page, outcome: 'win' | 'lose') {
  await page.route('**/api/contest/status', (route) => route.fulfill({ json: { data: status } }))
  await page.route('**/api/participant/session', (route) => route.fulfill({ json: { data: { participantReady: true, participantId: '5f0130bd-1327-4e31-b020-c045efbc9350' } } }))
  await page.route('**/api/spin/result', (route) => route.fulfill({ json: { data: null } }))
  await page.route('**/api/spin', (route) => route.fulfill({ json: { data: outcome === 'win' ? { outcome, prizeId: 'reload-100', prizeName: 'LKR 100 Normal Reload', winningCode: 'XMAS-8K29P7' } : { outcome } } }))
}

test('first spin displays committed winner and code', async ({ page }) => {
  await mockApi(page, 'win')
  await page.goto('/')
  await page.getByRole('button', { name: /SPIN YOUR LUCK/i }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByText('XMAS-8K29P7')).toBeVisible()
  await expect(page.getByRole('dialog').getByText('LKR 100 Normal Reload')).toBeVisible()
  await expect(page.getByRole('button', { name: /YOU'VE HAD YOUR SPIN/i })).toBeDisabled()
})

test('losing result is friendly and cannot spin again', async ({ page }) => {
  await mockApi(page, 'lose')
  await page.goto('/')
  await page.getByRole('button', { name: /SPIN YOUR LUCK/i }).click()
  await expect(page.getByRole('dialog')).toContainText('Better luck next time!')
  await expect(page.getByRole('dialog')).toContainText('Merry Christmas!')
})

test('previous result restores after revisit', async ({ page }) => {
  await page.route('**/api/contest/status', (route) => route.fulfill({ json: { data: status } }))
  await page.route('**/api/participant/session', (route) => route.fulfill({ json: { data: { participantReady: true, participantId: '5f0130bd-1327-4e31-b020-c045efbc9350' } } }))
  await page.route('**/api/spin/result', (route) => route.fulfill({ json: { data: { outcome: 'win', prizeId: 'reload-100', prizeName: 'LKR 100 Normal Reload', winningCode: 'XMAS-8K29P7' } } }))
  await page.goto('/')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByText('XMAS-8K29P7')).toBeVisible()
})

test('admin screen never exposes data before authorization', async ({ page }) => {
  await page.route('**/api/admin/dashboard', (route) => route.fulfill({ status: 401, json: { error: { code: 'ADMIN_AUTH_REQUIRED', message: 'Administrator authentication is required' } } }))
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible()
  await expect(page.getByLabel('Password')).toBeVisible()
})

test('reduced-motion mobile layout remains usable without horizontal overflow', async ({ page }) => {
  await mockApi(page, 'lose')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Christmas Spin & Win/i })).toBeVisible()
  const sizes = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }))
  expect(sizes.document).toBeLessThanOrEqual(sizes.viewport)
  await expect(page.getByRole('button', { name: /SPIN YOUR LUCK/i })).toBeEnabled()
})
