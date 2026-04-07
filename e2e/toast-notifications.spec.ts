import { test, expect } from '@playwright/test'
import { createProjectViaUI } from './helpers'

test.describe('Toast Notifications', () => {
  test('toast container is mounted in DOM', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const container = page.locator('.toast-container')
    await expect(container).toBeAttached()
  })

  test('form validation prevents empty submission', async ({ page }) => {
    await page.goto('/project/new')
    await page.waitForSelector('.project-form')
    await page.click('button[type="submit"]')
    await expect(page).toHaveURL(/\/project\/new/)
  })

  test('successful project creation navigates to detail', async ({ page }) => {
    const projectId = await createProjectViaUI(page, {
      name: 'Toast测试项目',
      wordCount: '30000',
      userInput: '测试通知系统'
    })
    expect(Number(projectId)).toBeGreaterThan(0)
    await expect(page).toHaveURL(/\/project\/\d+/)
  })
})
