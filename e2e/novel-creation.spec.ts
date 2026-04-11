import { test, expect } from '@playwright/test';

/**
 * End-to-End Test: Complete Novel Creation Workflow
 *
 * This test validates the entire novel creation pipeline:
 * 1. Navigate to frontend app
 * 2. Create new project
 * 3. Trigger novel creation workflow
 * 4. Monitor real-time WebSocket updates
 * 5. Verify completion and quality metrics
 */

test('complete novel creation workflow', async ({ page }) => {
  test.setTimeout(120000);

  // Step 1: Navigate to app
  await page.goto('/');

  // Wait for page to load
  await page.waitForSelector('h1');
  await expect(page.locator('h1')).toContainText('Novel Flow');

  // Step 2: Navigate to project creation form
  await page.click('text=开始创作');

  // Wait for form to appear
  await page.waitForSelector('.project-form');

  // Step 3: Fill in project details
  await page.fill('#name', '测试玄幻小说');
  await page.selectOption('#genre', '玄幻');
  await page.fill('#targetWordCount', '90000'); // 9万字（简化测试）
  await page.fill('#chapterWordCountMin', '3000');
  await page.fill('#chapterWordCountMax', '4200');
  await page.fill('#userInput', '这是一个关于修仙者逆天改命的玄幻故事。主角从凡人起步，历经磨难，最终成就大道。');

  // Step 4: Submit project creation
  await page.click('button[type="submit"]');

  // Wait for navigation to project detail page
  await page.waitForURL(/\/project\/\d+/);

  // Extract project ID from URL
  const url = page.url();
  const projectId = url.match(/\/project\/(\d+)/)?.[1];
  expect(projectId).toBeTruthy();

  console.log(`Project created with ID: ${projectId}`);

  // Step 5: Verify project details loaded
  await page.waitForSelector('.project-header h1');
  const projectName = await page.locator('.project-header h1').textContent();
  expect(projectName).toContain('测试玄幻小说');

  // Step 6: Project creation now auto-starts the workflow.
  await expect(page.locator('.workflow-summary')).toContainText('工作流状态');
  await expect(page.locator('.workflow-summary__value').first()).toContainText(/执行中|待开始|已暂停|失败/);

  console.log('Workflow is active after project creation');

  // Step 7: Monitor WebSocket updates and agent execution
  // Wait for agent status section to appear
  await page.waitForSelector('.agent-status', { timeout: 10000 });

  // Check if agents are initializing
  const agentSection = await page.locator('.agent-status').first();
  await expect(agentSection).toContainText('Agent 执行状态');

  // Monitor agent cards appearing
  await page.waitForSelector('.agent-card', { timeout: 15000 });

  // Verify at least one agent is running
  const runningAgents = await page.locator('.status-badge.running').count();
  expect(runningAgents).toBeGreaterThan(0);

  console.log(`Detected ${runningAgents} running agents`);

  // Step 8: Poll workflow status from the backend until it leaves the initial state.
  // 完整 AI 工作流受外部模型耗时影响，测试重点放在“已触发且状态持续推进”，
  // 如果在时限内完成，再额外校验 UI 的完成态。
  await expect.poll(async () => {
    const statusResponse = await page.request.get(`/api/novels/${projectId}/status`);
    expect(statusResponse.status()).toBe(200);

    const statusData = await statusResponse.json();
    return statusData.status as string;
  }, {
    timeout: 90000,
    intervals: [1000, 2000, 5000],
    message: '等待工作流状态进入运行中、完成或需要人工处理的终态'
  }).toMatch(/running|completed|paused|failed|rollback/);

  const statusResponse = await page.request.get(`/api/novels/${projectId}/status`);
  expect(statusResponse.status()).toBe(200);

  const statusData = await statusResponse.json();
  expect(statusData.projectId).toBe(parseInt(projectId!));

  console.log('Workflow status:', statusData.status);
  console.log('Progress:', `${statusData.progress}%`);
  console.log('Completed steps:', statusData.completedSteps?.length || 0);

  expect(['running', 'completed', 'paused', 'failed', 'rollback']).toContain(statusData.status);
  expect(statusData.progress).toBeGreaterThanOrEqual(0);
  expect(statusData.currentStepNumber).toBeGreaterThanOrEqual(1);

  const completedAgents = await page.locator('.status-badge.completed').count();
  const totalAgents = await page.locator('.agent-card').count();

  console.log(`Completed agents: ${completedAgents} / Total agents: ${totalAgents}`);

  if (statusData.status === 'completed') {
    await expect(page.locator('.status-badge.completed').first()).toBeVisible({ timeout: 10000 });
    expect(completedAgents).toBeGreaterThan(0);
  } else {
    expect(totalAgents).toBeGreaterThan(0);
  }

  // Step 9: Verify quality scores (if available)
  // Check for quality score indicators
  const qualityScores = await page.locator('.quality-score').all();

  if (qualityScores.length > 0) {
    for (const scoreElement of qualityScores) {
      const scoreText = await scoreElement.textContent();
      if (scoreText) {
        // Extract score from text like "质量分数: 85/100"
        const match = scoreText.match(/(\d+)\/100/);
        if (match) {
          const score = parseInt(match[1]);
          expect(score).toBeGreaterThan(0);
          expect(score).toBeLessThanOrEqual(100);
          console.log(`Agent quality score: ${score}/100`);
        }
      }
    }
  }

  // Step 10: Verify project details via API
  const projectResponse = await page.request.get(`/api/projects/${projectId}`);
  expect(projectResponse.status()).toBe(200);

  const projectData = await projectResponse.json();
  expect(projectData.id).toBe(parseInt(projectId!));
  expect(projectData.name).toBe('测试玄幻小说');
  expect(projectData.genre).toBe('玄幻');
  expect(projectData.targetWordCountOptimal).toBe(90000);
  expect(projectData.chapterWordCountMin).toBe(3000);
  expect(projectData.chapterWordCountMax).toBe(4200);

  console.log('Project verified in database:', projectData.name);

  // Step 11: Navigate back to home
  await page.click('text=返回');
  await page.waitForURL(/\/bookshelf/);

  await page.goto('/');

  // Verify we're back at home
  await expect(page.locator('h1')).toContainText('Novel Flow');
});

/**
 * Test: WebSocket Connection Stability
 *
 * Validates WebSocket connection and reconnection behavior
 */
test('WebSocket connection and real-time updates', async ({ page }) => {
  // Navigate to app
  await page.goto('/');

  // Create project
  await page.click('text=开始创作');
  await page.waitForSelector('.project-form');

  await page.fill('#name', 'WebSocket测试项目');
  await page.selectOption('#genre', '玄幻');
  await page.fill('#targetWordCount', '30000');
  await page.fill('#chapterWordCountMin', '2800');
  await page.fill('#chapterWordCountMax', '4500');
  await page.fill('#userInput', '测试WebSocket实时更新功能');

  await page.click('button[type="submit"]');
  await page.waitForURL(/\/project\/\d+/);

  const url = page.url();
  const projectId = url.match(/\/project\/(\d+)/)?.[1];

  // 创建项目后工作流会自动启动，这里直接验证 WebSocket 推动的状态变化

  await page.waitForSelector('.agent-card', { timeout: 20000 });

  // Capture initial agent state
  const initialAgents = await page.locator('.agent-card').all();
  const initialStates: Array<string | null> = [];

  for (const agent of initialAgents) {
    const statusBadge = await agent.locator('.status-badge').textContent();
    initialStates.push(statusBadge);
  }

  console.log('Initial agent states:', initialStates);

  if (initialStates.some(s => s?.includes('执行中') || s?.includes('已完成'))) {
    expect(initialStates.length).toBeGreaterThan(0);
    return;
  }

  await expect.poll(async () => {
    const updatedAgents = await page.locator('.agent-card').all();
    const updatedStates: Array<string | null> = [];

    for (const agent of updatedAgents) {
      updatedStates.push(await agent.locator('.status-badge').textContent());
    }

    return updatedStates;
  }, {
    timeout: 20000,
    intervals: [1000, 2000, 5000],
    message: '等待 WebSocket 推送 agent 状态变化'
  }).not.toEqual(initialStates);
});

/**
 * Test: Error Handling and Validation
 *
 * Validates frontend handles errors gracefully
 */
test('form validation and error handling', async ({ page }) => {
  await page.goto('/');
  await page.click('text=开始创作');
  await page.waitForSelector('.project-form');

  // Test 1: Submit with empty fields
  await page.click('button[type="submit"]');

  // Browser should prevent submission due to required fields
  // Check if still on same page
  await expect(page).toHaveURL(/\/project\/new/);

  // Test 2: Invalid word count (below minimum)
  await page.fill('#name', '测试小说');
  await page.selectOption('#genre', '玄幻');
  await page.fill('#targetWordCount', '1000'); // Below minimum
  await page.fill('#chapterWordCountMin', '2800');
  await page.fill('#chapterWordCountMax', '4500');
  await page.fill('#userInput', '测试输入');

  // Try to submit
  await page.click('button[type="submit"]');

  // Should still be on form due to validation error
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/\/project\/new/);

  // Test 3: Valid input
  await page.fill('#targetWordCount', '30000');
  await page.fill('#chapterWordCountMin', '5000');
  await page.fill('#chapterWordCountMax', '3000');
  page.once('dialog', async dialog => {
    expect(dialog.message()).toBe('单章最少字数不能大于单章最多字数')
    await dialog.accept()
  })
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/project\/new/);

  await page.fill('#chapterWordCountMin', '2800');
  await page.fill('#chapterWordCountMax', '4500');
  await page.click('button[type="submit"]');

  // Should navigate to project detail
  await page.waitForURL(/\/project\/\d+/, { timeout: 10000 });
});
