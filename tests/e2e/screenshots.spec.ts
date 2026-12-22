import { expect, test } from '@playwright/test'

test('capture public landing page reference', async ({ page }, testInfo) => {
  await page.route('**/api/contest/status', (route) => route.fulfill({ json: { data: { name: 'Christmas Spin & Win 2026', status: 'open', message: 'A little Christmas surprise for my WhatsApp friends.', remainingPrizes: 5, prizes: [{ id: 'chatgpt-business', name: 'ChatGPT Business Access', quantity: 1, remaining: 1, enabled: false }, { id: 'reload-100', name: 'LKR 100 Normal Reload', quantity: 3, remaining: 3, enabled: true }, { id: 'reload-159', name: 'LKR 159 Data Reload', quantity: 2, remaining: 2, enabled: true }] } } }))
  await page.route('**/api/participant/session', (route) => route.fulfill({ json: { data: { participantReady: true, participantId: '5f0130bd-1327-4e31-b020-c045efbc9350' } } }))
  await page.route('**/api/spin/result', (route) => route.fulfill({ json: { data: null } }))
  await page.goto('/')
  await expect(page.getByRole('button', { name: /SPIN YOUR LUCK/i })).toBeVisible()
  await page.screenshot({ path: `screenshots/christmas-spin-${testInfo.project.name}.png`, fullPage: true })
})
