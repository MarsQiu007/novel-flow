import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createProjectsRouter } from '../../src/routes/projects.js';
import { Database } from 'bun:sqlite';
import { initializeDatabase } from '../../src/database/index.js';
import { obfuscateApiKey } from '../../src/workflow/StepExecutor.js';

describe('Projects API', () => {
  let db: Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    // 使用内存数据库
    db = initializeDatabase(':memory:');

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
      FinalApprovalAgent: 'test-model'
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
      'available',
      0
    );

    app = createApp(db);
    // 挂载 projects 路由（createApp 不自动挂载，需手动注册）
    const projectsRouter = createProjectsRouter(db);
    app.use('/api/projects', projectsRouter);
  });

  afterEach(() => {
    delete process.env.AGENTS_PYTHON;
    db.close();
  });

  function createTestProject(): number {
    const now = Date.now();
    const result = db.prepare(`
      INSERT INTO novel_projects (name, genre, target_word_count_min, target_word_count_max,
        target_word_count_optimal, chapter_word_count_min, chapter_word_count_max, user_input, output_directory, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('测试小说', '都市异能', 1020000, 1380000, 1200000, 2800, 4500, '主角觉醒超能力', './novels', now, now);
    return Number(result.lastInsertRowid);
  }

  describe('POST /api/projects', () => {
    test('should create a new project', async () => {
      const response = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说',
          genre: '都市异能',
          targetWordCount: 1200000,
          userInput: '主角觉醒超能力'
        });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('id');
      expect(response.body.name).toBe('测试小说');
      expect(response.body.genre).toBe('都市异能');
      expect(response.body.targetWordCountOptimal).toBe(1200000);
      expect(response.body.chapterWordCountMin).toBe(2800);
      expect(response.body.chapterWordCountMax).toBe(4500);
    });

    test('should create a project with explicit chapter word count range', async () => {
      const response = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说',
          genre: '都市异能',
          targetWordCount: 1200000,
          chapterWordCountMin: 3200,
          chapterWordCountMax: 4800,
          userInput: '主角觉醒超能力'
        });

      expect(response.status).toBe(201);
      expect(response.body.chapterWordCountMin).toBe(3200);
      expect(response.body.chapterWordCountMax).toBe(4800);
    });

    test('should return 400 for invalid chapter word count range', async () => {
      const response = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说',
          genre: '都市异能',
          targetWordCount: 1200000,
          chapterWordCountMin: 5000,
          chapterWordCountMax: 3000,
          userInput: '主角觉醒超能力'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('chapterWordCountMin and chapterWordCountMax');
    });

    test('should return 400 for invalid input', async () => {
      const response = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说'
          // 缺少必要字段
        });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    test('should return 500 when agent runtime is unavailable', async () => {
      process.env.AGENTS_PYTHON = '/tmp/non-existent-agent-python';

      const response = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说',
          genre: '都市异能',
          targetWordCount: 1200000,
          userInput: '主角觉醒超能力'
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('未找到可执行的 Agent Python 运行时：/tmp/non-existent-agent-python');
    });
  });

  describe('GET /api/projects/:id', () => {
    test('should return a project', async () => {
      // 先创建项目
      const createResponse = await request(app)
        .post('/api/projects')
        .send({
          name: '测试小说',
          genre: '都市异能',
          targetWordCount: 1200000,
          userInput: '主角觉醒超能力'
        });

      const projectId = createResponse.body.id;

      // 查询项目
      const response = await request(app)
        .get(`/api/projects/${projectId}`);

      expect(response.status).toBe(200);
      expect(response.body.name).toBe('测试小说');
      expect(response.body.genre).toBe('都市异能');
      expect(response.body.chapterWordCountMin).toBe(2800);
      expect(response.body.chapterWordCountMax).toBe(4500);
    });

    test('should return 404 for non-existent project', async () => {
      const response = await request(app)
        .get('/api/projects/9999');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
    });

    test('should return 400 for invalid project ID', async () => {
      const response = await request(app)
        .get('/api/projects/invalid');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /api/projects/:id/outline', () => {
    test('should return 404 when project has no outline', async () => {
      const projectId = createTestProject();

      const response = await request(app)
        .get(`/api/projects/${projectId}/outline`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Outline not found');
    });

    test('should return outline when it exists', async () => {
      const projectId = createTestProject();

      const now = Date.now();
      db.prepare(`
        INSERT INTO outlines (project_id, main_plot, world_setting, agent_type,
          volume_count, total_chapters, word_count, quality_score, generation_timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(projectId, '主角觉醒后拯救世界', '现代都市加超能力', 'OutlineAgent',
        3, 30, 1200000, 85, now);

      const response = await request(app)
        .get(`/api/projects/${projectId}/outline`);

      expect(response.status).toBe(200);
      expect(response.body.projectId).toBe(projectId);
      expect(response.body.mainPlot).toBe('主角觉醒后拯救世界');
      expect(response.body.worldSetting).toBe('现代都市加超能力');
      expect(response.body.volumeCount).toBe(3);
      expect(response.body.totalChapters).toBe(30);
      expect(response.body.qualityScore).toBe(85);
    });

    test('should return 400 for invalid project ID', async () => {
      const response = await request(app)
        .get('/api/projects/invalid/outline');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid project ID');
    });
  });

  describe('GET /api/projects/:id/characters', () => {
    test('should return empty array when project has no characters', async () => {
      const projectId = createTestProject();

      const response = await request(app)
        .get(`/api/projects/${projectId}/characters`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    test('should return characters when they exist', async () => {
      const projectId = createTestProject();

      const now = Date.now();
      db.prepare(`
        INSERT INTO characters (project_id, character_type, name, profile,
          relationships, quality_score, generation_timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(projectId, 'protagonist', '林风', '天赋异禀的年轻人',
        '师傅：张老', 90, now);

      db.prepare(`
        INSERT INTO characters (project_id, character_type, name, profile,
          relationships, quality_score, generation_timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(projectId, 'antagonist', '暗影', '神秘的反派',
        null, 80, now);

      const response = await request(app)
        .get(`/api/projects/${projectId}/characters`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(2);
      expect(response.body[0].name).toBe('林风');
      expect(response.body[0].characterType).toBe('protagonist');
      expect(response.body[1].name).toBe('暗影');
    });

    test('should return 400 for invalid project ID', async () => {
      const response = await request(app)
        .get('/api/projects/invalid/characters');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid project ID');
    });
  });

  describe('GET /api/projects/:id/chapters', () => {
    test('should return empty array when project has no chapters', async () => {
      const projectId = createTestProject();

      const response = await request(app)
        .get(`/api/projects/${projectId}/chapters`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    test('should return chapters ordered by volume and chapter number', async () => {
      const projectId = createTestProject();

      const now = Date.now();
      const volResult = db.prepare(`
        INSERT INTO volumes (project_id, volume_number, name, target_word_count_min,
          target_word_count_max, chapter_count, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(projectId, 1, '第一卷：觉醒', 300000, 400000, 10, now);
      const volumeId = Number(volResult.lastInsertRowid);

      db.prepare(`
        INSERT INTO chapters (volume_id, chapter_number, name, target_word_count_min,
          target_word_count_max, phase, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(volumeId, 1, '异变', 3000, 5000, 'opening', 'completed', now);

      db.prepare(`
        INSERT INTO chapters (volume_id, chapter_number, name, target_word_count_min,
          target_word_count_max, phase, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(volumeId, 2, '觉醒', 3000, 5000, 'opening', 'planned', now);

      const response = await request(app)
        .get(`/api/projects/${projectId}/chapters`);

      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(2);
      expect(response.body[0].chapterNumber).toBe(1);
      expect(response.body[0].name).toBe('异变');
      expect(response.body[0].volumeNumber).toBe(1);
      expect(response.body[0].status).toBe('completed');
      expect(response.body[1].chapterNumber).toBe(2);
      expect(response.body[1].name).toBe('觉醒');
    });

    test('should expose chapter goal card fields when they exist', async () => {
      const projectId = createTestProject();

      const now = Date.now();
      const volResult = db.prepare(`
        INSERT INTO volumes (project_id, volume_number, name, target_word_count_min,
          target_word_count_max, chapter_count, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(projectId, 1, '第一卷：觉醒', 300000, 400000, 10, now);
      const volumeId = Number(volResult.lastInsertRowid);

      db.prepare(`
        INSERT INTO chapters (volume_id, chapter_number, name, summary, opening_style, key_events_json, state_summary, state_key_events_json, target_word_count_min,
          target_word_count_max, phase, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        volumeId,
        1,
        '异变',
        '主角第一次察觉世界异常',
        'action_hook',
        JSON.stringify(['发现异常', '决定追查真相']),
        '主角已确认钟楼事件并被迫追查',
        JSON.stringify(['接受异常现实', '决定继续追查']),
        3000,
        5000,
        'opening',
        'completed',
        now,
      );

      const response = await request(app)
        .get(`/api/projects/${projectId}/chapters`);

      expect(response.status).toBe(200);
      expect(response.body[0].summary).toBe('主角第一次察觉世界异常');
      expect(response.body[0].openingStyle).toBe('action_hook');
      expect(response.body[0].keyEvents).toEqual(['发现异常', '决定追查真相']);
      expect(response.body[0].stateSummary).toBe('主角已确认钟楼事件并被迫追查');
      expect(response.body[0].stateKeyEvents).toEqual(['接受异常现实', '决定继续追查']);
    });

    test('should return 400 for invalid project ID', async () => {
      const response = await request(app)
        .get('/api/projects/invalid/chapters');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid project ID');
    });
  });

  describe('POST /api/projects/:id/workflow/apply-revision-plan', () => {
    test('should return 503 when orchestrator is unavailable', async () => {
      const projectId = createTestProject();

      const response = await request(app)
        .post(`/api/projects/${projectId}/workflow/apply-revision-plan`)
        .send({
          plan: {
            summary: '测试修订计划',
            userRequest: '修改主角设定',
            changeType: 'character',
            scope: 'project',
            targetNodeId: 'C',
            reason: '测试原因',
            impact: {
              affectedChapterNumbers: [],
              affectedCharacterNames: ['林风']
            },
            execution: {
              patchType: 'replan_branch',
              steps: ['重新生成人物卡']
            }
          }
        });

      expect(response.status).toBe(503);
      expect(response.body.error).toBe('Workflow orchestrator unavailable');
    });
  });

  describe('DELETE /api/projects/:id', () => {
    test('should delete an existing project', async () => {
      const projectId = createTestProject();

      const response = await request(app)
        .delete(`/api/projects/${projectId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const check = await request(app)
        .get(`/api/projects/${projectId}`);
      expect(check.status).toBe(404);
    });

    test('should return 404 for non-existent project', async () => {
      const response = await request(app)
        .delete('/api/projects/9999');

      expect(response.status).toBe(404);
    });

    test('should return 400 for invalid project ID', async () => {
      const response = await request(app)
        .delete('/api/projects/invalid');

      expect(response.status).toBe(400);
    });
  });
});
