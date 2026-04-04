import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { Database } from 'bun:sqlite';
import { initializeDatabase } from '../../src/database/index.js';

describe('Projects API', () => {
  let db: Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    // 使用内存数据库
    db = initializeDatabase(':memory:');
    app = createApp(db);
  });

  afterEach(() => {
    db.close();
  });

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
});