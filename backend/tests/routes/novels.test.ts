import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import request from 'supertest';
import { Database } from 'bun:sqlite';
import { Server } from 'socket.io';
import { createApp } from '../../src/app.js';
import { initializeDatabase } from '../../src/database/index.js';
import { createNovelsRouter } from '../../src/routes/novels.js';
import { obfuscateApiKey } from '../../src/workflow/StepExecutor.js';
import { WorkflowOrchestrator } from '../../src/workflow/WorkflowOrchestrator.js';
import { WorkflowInstanceRepository } from '../../src/workflow/WorkflowInstanceRepository.js';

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
      OutlineAgent: modelName,
      FactionDesignAgent: modelName,
      CharacterAgent: modelName,
      VolumeOutlineAgent: modelName,
      ChapterOutlineAgent: modelName,
      WorldRefreshAgent: modelName,
      CharacterRefreshAgent: modelName,
      ContentGenerationAgent: modelName,
      PlotOptimizationAgent: modelName,
      StyleConsistencyAgent: modelName,
      CharacterConsistencyAgent: modelName,
      PolishAgent: modelName,
      ReaderAgent: modelName,
      FinalApprovalAgent: modelName,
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
      OutlineAgent: 'test-model',
      FactionDesignAgent: 'test-model',
      CharacterAgent: 'test-model',
      VolumeOutlineAgent: 'test-model',
      ChapterOutlineAgent: 'test-model',
      WorldRefreshAgent: 'test-model',
      CharacterRefreshAgent: 'test-model',
      ContentGenerationAgent: 'test-model',
      PlotOptimizationAgent: 'test-model',
      StyleConsistencyAgent: 'test-model',
      CharacterConsistencyAgent: 'test-model',
      PolishAgent: 'test-model',
      ReaderAgent: 'test-model',
      FinalApprovalAgent: 'test-model',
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
    expect(response.body.error).toBe('以下模型未在可用模型中启用：test-model、test-model、test-model、test-model、test-model、test-model、test-model、test-model、test-model、test-model、test-model、test-model、test-model、test-model');
  });

  test('模型配置有效时返回 202 并启动工作流', async () => {
    seedEnabledModelConfig();

    const originalStart = WorkflowOrchestrator.prototype.start;
    const startCalls: Array<unknown> = [];

    WorkflowOrchestrator.prototype.start = function mockedStart(input) {
      startCalls.push(input);
      return {
        success: true,
        instance: {
          id: 1,
          projectId: input.projectId,
          definitionId: 'standard',
          version: 1,
          status: 'running',
          currentNodeId: 'A',
          currentLoopStack: [],
          workflowContext: {
            initialInput: input,
            totalVolumes: 1,
            chaptersPerVolume: input.chapterCount,
            totalChaptersTarget: input.chapterCount,
            totalChaptersGenerated: 0,
            currentVolumeNumber: 1,
            currentChapterNumber: 1,
            currentVolumeChapterTarget: input.chapterCount,
          },
          currentCheckpointId: null,
          lastJudgeDecision: null,
          lastReason: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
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
      expect(startCalls).toHaveLength(1);
      expect(startCalls[0]).toEqual({
        projectId: 7,
        userInput: '一个关于龙与魔法的故事',
        genre: 'fantasy',
        targetWordCount: 120000,
        chapterCount: 30,
        chapterWordCountMin: 2800,
        chapterWordCountMax: 4500,
      });
    } finally {
      WorkflowOrchestrator.prototype.start = originalStart;
    }
  });

  test('章节字数范围非法时返回 400', async () => {
    seedEnabledModelConfig();

    const response = await request(app)
      .post('/api/novels/create')
      .send({
        projectId: 7,
        userInput: '一个关于龙与魔法的故事',
        genre: 'fantasy',
        targetWordCount: 120000,
        chapterCount: 30,
        chapterWordCountMin: 5000,
        chapterWordCountMax: 3000,
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('chapterWordCountMin and chapterWordCountMax');
  });

  test('模型配置有效时透传显式章节字数范围', async () => {
    seedEnabledModelConfig();

    const originalStart = WorkflowOrchestrator.prototype.start;
    const startCalls: Array<unknown> = [];

    WorkflowOrchestrator.prototype.start = function mockedStart(input) {
      startCalls.push(input);
      return {
        success: true,
        instance: {
          id: 1,
          projectId: input.projectId,
          definitionId: 'standard',
          version: 1,
          status: 'running',
          currentNodeId: 'A',
          currentLoopStack: [],
          workflowContext: {
            initialInput: input,
            totalVolumes: 1,
            chaptersPerVolume: input.chapterCount,
            totalChaptersTarget: input.chapterCount,
            totalChaptersGenerated: 0,
            currentVolumeNumber: 1,
            currentChapterNumber: 1,
            currentVolumeChapterTarget: input.chapterCount,
          },
          currentCheckpointId: null,
          lastJudgeDecision: null,
          lastReason: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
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
          chapterWordCountMin: 3200,
          chapterWordCountMax: 4800,
        });

      expect(response.status).toBe(202);
      expect(startCalls).toHaveLength(1);
      expect(startCalls[0]).toEqual({
        projectId: 7,
        userInput: '一个关于龙与魔法的故事',
        genre: 'fantasy',
        targetWordCount: 120000,
        chapterCount: 30,
        chapterWordCountMin: 3200,
        chapterWordCountMax: 4800,
      });
    } finally {
      WorkflowOrchestrator.prototype.start = originalStart;
    }
  });

  test('同一项目已有运行中的工作流时返回 409', async () => {
    seedEnabledModelConfig();
    new WorkflowInstanceRepository(db).ensureTables();

    db.prepare(`
      INSERT INTO workflow_instances (
        project_id, definition_id, version, status, current_node_id,
        current_loop_stack_json, workflow_context_json, current_checkpoint_id,
        last_judge_decision_json, last_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      100,
      'standard',
      1,
      'running',
      'A',
      JSON.stringify([]),
      JSON.stringify({}),
      null,
      null,
      null,
      Date.now(),
      Date.now(),
    );

    const response = await request(app)
      .post('/api/novels/create')
      .send({
        projectId: 100,
        userInput: '一个已经在运行中的故事',
        genre: 'fantasy',
        targetWordCount: 120000,
        chapterCount: 30,
      });

    expect(response.status).toBe(409);
    expect(response.body.error).toBe('当前项目已有工作流正在执行，请等待当前步骤完成后再继续');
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

  test('获取工作流状态时返回已完成步骤和回滚历史', async () => {
    const now = Date.now();
    new WorkflowInstanceRepository(db).ensureTables();

    db.prepare(`
      INSERT INTO novel_projects (
        id, name, genre, target_word_count_min, target_word_count_max,
        target_word_count_optimal, chapter_word_count_min, chapter_word_count_max,
        actual_word_count, status, created_at, updated_at, user_input, output_directory
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      42,
      '状态查询测试项目',
      'fantasy',
      80000,
      120000,
      100000,
      2800,
      4500,
      12000,
      'paused',
      now,
      now,
      '测试工作流状态聚合',
      './novels',
    );

    db.prepare(`
      INSERT INTO workflow_instances (
        project_id, definition_id, version, status, current_node_id,
        current_loop_stack_json, workflow_context_json, current_checkpoint_id,
        last_judge_decision_json, last_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      42,
      'standard',
      1,
      'paused',
      'B',
      JSON.stringify([]),
      JSON.stringify({}),
      3,
      null,
      'Max iterations exceeded',
      now,
      now,
    );

    const instanceId = db.query('SELECT id FROM workflow_instances WHERE project_id = 42').get() as { id: number };

    db.prepare(`
      INSERT INTO workflow_events (instance_id, event_type, payload_json, created_at)
      VALUES (?, ?, ?, ?)
    `).run(
      instanceId.id,
      'node_completed',
      JSON.stringify({ nodeId: 'A', checkpointId: 3 }),
      now,
    );

    db.prepare(`
      INSERT INTO workflow_events (instance_id, event_type, payload_json, created_at)
      VALUES (?, ?, ?, ?)
    `).run(
      instanceId.id,
      'workflow:rollback',
      JSON.stringify({ nodeId: 'B', rollbackTarget: 'A', reason: '质量校验未通过' }),
      now + 1,
    );

    const response = await request(app).get('/api/novels/42/status');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      projectId: 42,
      currentStep: 'B',
      currentStepNumber: 2,
      status: 'paused',
      completedSteps: ['A'],
      progress: 25,
      rollbackCount: 1,
    });
    expect(response.body.rollbackHistory).toEqual([
      {
        fromStep: 'B',
        toStep: 'A',
        reason: '质量校验未通过',
        rollbackAt: now + 1,
      },
    ]);
  });
});
