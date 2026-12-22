import { expect, test } from '@playwright/test'

const prizes = [
  { id: 'reload-100', name: 'LKR 100 Normal Reload', quantity: 3, remaining: 3, enabled: true },
  { id: 'reload-159', name: 'LKR 159 Data Reload', quantity: 2, remaining: 2, enabled: true },
  { id: 'chatgpt-business', name: 'ChatGPT Business Access', quantity: 1, remaining: 1, enabled: false },
]
const contest = {
  name: 'Christmas Spin & Win 2026',
  message: 'A little Christmas surprise for my WhatsApp friends. Spin your luck and win exciting gifts!',
  status: 'open',
  winningProbability: 0.1,
  remainingPrizes: 5,
  prizes,
  whatsappClaimNumber: '+94770000000',
}
const win = { outcome: 'win', prizeId: 'reload-159', prizeName: prizes[1].name, winningCode: 'XMAS-8K29P7' }
const date = '2026-12-23T10:15:00Z'
const dashboard = {
  contest,
  stats: {
    totalSpins: 42,
    winners: 2,
    remainingPrizes: 3,
    pendingClaims: 1,
    reloadBudget: 618,
    allocatedReloadValue: 259,
    deliveredReloadValue: 100,
  },
  recent: ['claim.delivered', 'claim.verified', 'contest.opened'].map((action, i) => ({
    username: 'Admin',
    action,
    target: i === 2 ? 'Christmas Spin & Win' : 'XMAS-7X42PQ',
    createdAt: date,
  })),
}

for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
  test('responsive giveaway and management ' + width, async ({ page }, info) => {
    test.setTimeout(45000)
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 })
    let state = 'open'
    await page.route('**/api/**', (route) => {
      const path = new URL(route.request().url()).pathname.slice(5)
      const data: Record<string, unknown> = {
        'contest/status': {
          ...contest,
          status: state === 'win' ? 'open' : state,
          closureReason: state === 'closed' ? 'deadline' : undefined,
        },
        'participant/session': { participantId: 'fixture' },
        'spin/result': state === 'win' ? win : null,
        'admin/dashboard': dashboard,
        'admin/settings': contest,
        'admin/prizes': prizes.map((p) => ({
          ...p,
          prizeId: p.id,
          type: 'digital',
          selectionWeight: 1,
          allocated: 0,
        })),
        'admin/winners': {
          total: 1,
          items: [
            {
              ...win,
              id: '1',
              participantRef: 'f2323a98',
              code: win.winningCode,
              spunAt: date,
              verifiedAt: date,
              claimStatus: 'claimed',
              deliveryStatus: 'pending',
            },
          ],
        },
      }
      return route.fulfill({ json: { data: data[path] } })
    })
    async function check(name: string) {
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      const clipped = await page
        .locator(
          '.wheel-frame, .wheel text, .spin-button, dialog, .winning-code, .whatsapp-button, .table-wrap, .admin-panel, .admin-sidebar nav, .row-actions button',
        )
        .evaluateAll((elements) =>
          elements
            .filter((el) => {
              const rect = el.getBoundingClientRect()
              // Rotation expands the invisible square around the circular SVG. Check its visible
              // frame against the viewport and each label against the frame instead.
              if (el.matches('.wheel text')) {
                const frame = el.closest('.wheel-frame')!.getBoundingClientRect()
                return (
                  rect.left < frame.left ||
                  rect.right > frame.right ||
                  rect.top < frame.top ||
                  rect.bottom > frame.bottom
                )
              }
              return (
                rect.width > 0 &&
                (rect.left < -1 ||
                  rect.right > innerWidth + 1 ||
                  (el instanceof HTMLElement &&
                    !el.matches('.wheel-frame') &&
                    el.scrollWidth > el.clientWidth + 1))
              )
            })
            .map((el) => el.tagName + ' ' + el.getAttribute('class')),
        )
      expect(clipped, name).toEqual([])
      if (
        info.project.name === 'chromium-desktop' &&
        process.env.CAPTURE === 'after' &&
        [390, 1440].includes(width) &&
        ['participant', 'winning', 'completed', 'admin'].includes(name)
      ) {
        await page.waitForTimeout(450)
        await page.screenshot({
          path: 'screenshots/' + process.env.CAPTURE + '/' + name + '-' + width + '.png',
          fullPage: name !== 'winning',
        })
      }
    }
    await page.goto('/')
    await expect(page.locator('.spin-button')).toBeEnabled()
    await check('participant')
    state = 'win'
    await page.reload()
    await expect(page.getByRole('dialog')).toContainText(win.winningCode)
    await check('winning')
    state = 'closed'
    await page.reload()
    await expect(page.locator('.closed-note')).toContainText(/wrap/i)
    await expect(page.locator('.closed-note')).not.toContainText(/have been won/i)
    await check('completed')
    await page.goto('/admin')
    await expect(page.getByText('Total spins')).toBeVisible()
    await check('admin')
    for (const [tab, selector] of [
      ['Prize inventory', '.inventory-count'],
      ['Winners & claims', 'td'],
      ['Contest settings', 'textarea'],
    ]) {
      await page.getByRole('button', { name: tab }).click()
      await expect(page.locator(selector).first()).toBeVisible()
      await check(tab)
    }
  })
}

test('animated landing preserves the final prize after exhaustion', async ({ page }) => {
  test.setTimeout(30000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  let spun = false
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/spin') spun = true
    const data =
      path === '/api/spin'
        ? win
        : path.endsWith('/session')
          ? { participantId: 'fixture' }
          : path.endsWith('/result')
            ? null
            : {
                ...contest,
                remainingPrizes: spun ? 0 : 1,
                status: spun ? 'closed' : 'open',
                closureReason: spun ? 'prizes_exhausted' : null,
                prizes: prizes.map((p) => ({ ...p, remaining: !spun && p.id === win.prizeId ? 1 : 0 })),
              }
    await route.fulfill({ json: { data } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Spin Your Luck' }).click()
  await expect(page.getByRole('dialog')).toContainText(win.winningCode, { timeout: 12000 })
  await expect(page.getByRole('link', { name: /claim via whatsapp/i })).toHaveAttribute(
    'href',
    /wa.me.*XMAS-8K29P7/,
  )
  await page.getByRole('button', { name: 'Close result' }).click()
  await expect(page.getByText('All claimed').first()).toBeVisible()
  const winner = page.locator('.wheel text').filter({ hasText: '159' })
  const bounds = await winner.boundingBox()
  const frame = await page.locator('.wheel-frame').boundingBox()
  expect(Math.abs(bounds!.x + bounds!.width / 2 - frame!.x - frame!.width / 2)).toBeLessThan(2)
  expect(bounds!.y).toBeLessThan(frame!.y + frame!.height / 3)
  await page.getByRole('button', { name: /view your result/i }).click()
  await expect(page.getByRole('dialog')).toContainText(win.winningCode)
})

test('network retry, paused contest and closure reasons', async ({ page }) => {
  let phase = 'offline'
  await page.route('**/api/**', (route) => {
    if (phase === 'offline') return route.fulfill({ status: 503, json: {} })
    const path = new URL(route.request().url()).pathname
    return route.fulfill({
      json: {
        data: path.endsWith('/session')
          ? { participantId: 'fixture' }
          : path.endsWith('/result')
            ? null
            : { ...contest, status: phase === 'paused' ? phase : 'closed', closureReason: phase },
      },
    })
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toBeVisible()
  phase = 'paused'
  await page.getByText('Retry').click()
  await expect(page.getByText('Contest paused')).toBeVisible()
  for (phase of ['manual', 'max_spins', 'prizes_exhausted']) {
    await page.reload()
    await expect(page.getByText("That's a Christmas Wrap!")).toBeVisible()
    await expect(page.getByText(/All prizes have been won/)).toHaveCount(phase === 'prizes_exhausted' ? 1 : 0)
  }
})
