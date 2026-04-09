import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import request from 'supertest';
import { Database } from 'bun:sqlite';
import { Server } from 'socket.io';
import { createApp } from '../../src/app.js';
import { initializeDatabase } from '../../src/database/index.js';
import { createNovelsRouter } from '../../src/routes/novels.js';
import { obfuscateApiKey } from '../../src/workflow/StepExecutor.js';
import { WorkflowEngine } from '../../src/workflow/WorkflowEngine.js';

describe('Novels API', () => {
  let db: Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = initializeDatabase(':memory:');
    app = createApp(db);

    const io = {
      to: () => ({
        emit: () => undefined,
      }),
    } as unknown as Server;

    app.use('/api/novels', createNovelsRouter(db, io));
  });

  afterEach(() => {
    delete process.env.AGENTS_PYTHON;
    db.close();
  });

  function seedEnabledModelConfig(modelName: string = 'test-model') {
    const modelConfig = JSON.stringify({
      outlineModel: modelName,
      characterModel: modelName,
      contentModel: modelName,
      qualityModel: modelName,
    });

    db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)')
      .run('models', modelConfig, Date.now());

    db.prepare(`
      INSERT INTO available_models (
        model_name,
        model_provider,
        api_endpoint,
        api_key_ref,
        max_context_tokens,
        cost_per_1k_tokens,
        status,
        usage_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      modelName,
      'test-provider',
      'https://test.api/v1',
      obfuscateApiKey('test-api-key'),
      128000,
      0.01,
      'available',
      0,
    );
  }

  test('缺少必要字段时返回 400', async () => {
    const response = await request(app)
      .post('/api/novels/create')
      .send({
        projectId: 1,
        genre: 'fantasy',
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('Missing required fields');
  });

  test('未配置工作流模型时返回 400 和明确原因', async () => {
    const response = await request(app)
      .post('/api/novels/create')
      .send({
        projectId: 1,
        userInput: '一个关于龙与魔法的故事',
        genre: 'fantasy',
        targetWordCount: 120000,
        chapterCount: 30,
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('未配置模型映射，请先在设置页面配置模型');
  });

  test('模型映射存在但模型未启用时返回 400', async () => {
    const modelConfig = JSON.stringify({
      outlineModel: 'test-model',
      characterModel: 'test-model',
      contentModel: 'test-model',
      qualityModel: 'test-model',
    });

    db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)')
      .run('models', modelConfig, Date.now());

    db.prepare(`
      INSERT INTO available_models (
        model_name,
        model_provider,
        api_endpoint,
        api_key_ref,
        max_context_tokens,
        cost_per_1k_tokens,
        status,
        usage_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'test-model',
      'test-provider',
      'https://test.api/v1',
      obfuscateApiKey('test-api-key'),
      128000,
      0.01,
      'disabled',
      0,
    );

    const response = await request(app)
      .post('/api/novels/create')
      .send({
        projectId: 1,
        userInput: '一个关于龙与魔法的故事',
        genre: 'fantasy',
        targetWordCount: 120000,
        chapterCount: 30,
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('以下模型未在可用模型中启用：test-model、test-model、test-model、test-model');
  });

  test('模型配置有效时返回 202 并启动工作流', async () => {
    seedEnabledModelConfig();

    const originalExecuteWorkflow = WorkflowEngine.prototype.executeWorkflow;
    const executeWorkflowCalls: Array<unknown> = [];

    WorkflowEngine.prototype.executeWorkflow = async function mockedExecuteWorkflow(input) {
      executeWorkflowCalls.push(input);
      return {
        success: true,
        stepsCompleted: 13,
        totalIterations: 13,
        rollbackCount: 0,
        finalQuality: 90,
      };
    };

    try {
      const response = await request(app)
        .post('/api/novels/create')
        .send({
          projectId: 7,
          userInput: '一个关于龙与魔法的故事',
          genre: 'fantasy',
          targetWordCount: 120000,
          chapterCount: 30,
        });

      expect(response.status).toBe(202);
      expect(response.body).toEqual({
        projectId: 7,
        status: 'running',
        message: 'Novel creation workflow started successfully. Monitor progress via WebSocket.',
      });
      expect(executeWorkflowCalls).toHaveLength(1);
      expect(executeWorkflowCalls[0]).toEqual({
        projectId: 7,
        userInput: '一个关于龙与魔法的故事',
        genre: 'fantasy',
        targetWordCount: 120000,
        chapterCount: 30,
      });
    } finally {
      WorkflowEngine.prototype.executeWorkflow = originalExecuteWorkflow;
    }
  });

  test('Agent Python 运行时缺失时返回 500 和明确原因', async () => {
    seedEnabledModelConfig();
    process.env.AGENTS_PYTHON = '/tmp/non-existent-agent-python';

    const response = await request(app)
      .post('/api/novels/create')
      .send({
        projectId: 9,
        userInput: '一个关于龙与魔法的故事',
        genre: 'fantasy',
        targetWordCount: 120000,
        chapterCount: 30,
      });

    expect(response.status).toBe(500);
    expect(response.body.error).toBe('未找到可执行的 Agent Python 运行时：/tmp/non-existent-agent-python');
  });
});
