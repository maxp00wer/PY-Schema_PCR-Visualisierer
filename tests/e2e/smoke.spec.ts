import { expect, test } from '@playwright/test'

test('app shell loads with empty state', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Schema-Lupe')
  await expect(page.getByRole('heading', { name: 'Schema-Lupe' })).toBeVisible()
  await expect(page.getByText('RPDASC00-Export hierher ziehen')).toBeVisible()
})

test('theme toggle switches to dark mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).not.toHaveClass(/dark/)
  await page.getByRole('button', { name: /Farbmodus wechseln/ }).click() // system → light
  await page.getByRole('button', { name: /Farbmodus wechseln/ }).click() // light → dark
  await expect(html).toHaveClass(/dark/)
})
