import { Page, expect } from '@playwright/test'

/**
 * Navigate to home and verify page loaded
 */
export async function goHome(page: Page) {
  await page.goto('/')
  // 验证页面加载：等待导航栏或主标题元素
  await page.waitForSelector('.home')
  // 验证关键导航元素存在
  await expect(page.locator('nav')).toBeVisible()
}

/**
 * Navigate to project creation form and fill minimal fields
 */
export async function fillProjectForm(page: Page, overrides: {
  name?: string
  genre?: string
  wordCount?: string
  chapterMinWordCount?: string
  chapterMaxWordCount?: string
  userInput?: string
} = {}) {
  // 使用导航栏的"新建"链接或"新建项目"按钮
  await page.click('text=新建')
  await page.waitForSelector('.project-form')

  await page.fill('#name', overrides.name ?? '测试小说')
  await page.selectOption('#genre', overrides.genre ?? '玄幻')
  await page.fill('#targetWordCount', overrides.wordCount ?? '30000')
  await page.fill('#chapterWordCountMin', overrides.chapterMinWordCount ?? '2800')
  await page.fill('#chapterWordCountMax', overrides.chapterMaxWordCount ?? '4500')
  await page.fill('#userInput', overrides.userInput ?? '这是一个测试故事。')
}

/**
 * Submit project form and wait for navigation to project detail.
 * Returns the project ID extracted from the URL.
 */
export async function submitProjectForm(page: Page): Promise<string> {
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/project\/\d+/, { timeout: 15000 })

  const url = page.url()
  const projectId = url.match(/\/project\/(\d+)/)?.[1]
  expect(projectId).toBeTruthy()
  return projectId!
}

/**
 * Create a project via the UI (combines goHome + fillProjectForm + submitProjectForm).
 * Returns the project ID.
 */
export async function createProjectViaUI(page: Page, overrides: {
  name?: string
  genre?: string
  wordCount?: string
  chapterMinWordCount?: string
  chapterMaxWordCount?: string
  userInput?: string
} = {}): Promise<string> {
  await goHome(page)
  await fillProjectForm(page, overrides)
  return submitProjectForm(page)
}

/**
 * Wait for a toast notification to appear.
 * Optionally filter by type and/or text content.
 */
export async function waitForToast(page: Page, options: {
  type?: 'success' | 'error' | 'warning' | 'info'
  textContains?: string
  timeout?: number
} = {}) {
  const selector = options.type
    ? `.toast.toast--${options.type}`
    : '.toast'

  const toast = page.locator(selector).first()
  await toast.waitFor({ timeout: options.timeout ?? 10000 })

  if (options.textContains) {
    await expect(toast).toContainText(options.textContains)
  }

  return toast
}
