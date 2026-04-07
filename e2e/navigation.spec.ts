import { test, expect } from '@playwright/test'
import { goHome } from './helpers'

test.describe('Navigation', () => {
  test('home page loads with title', async ({ page }) => {
    await goHome(page)
  })

  test('navigate to bookshelf', async ({ page }) => {
    await page.goto('/bookshelf')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('body')).not.toContainText('Cannot GET')
  })

  test('navigate to settings', async ({ page }) => {
    await page.goto('/settings')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('body')).not.toContainText('Cannot GET')
  })

  test('navigate to new project form', async ({ page }) => {
    await page.goto('/project/new')
    await page.waitForSelector('.project-form')
  })

  test('navigate from home to project creation', async ({ page }) => {
    await goHome(page)
    await page.click('text=开始创作')
    await expect(page).toHaveURL(/\/project\/new/)
  })
})
