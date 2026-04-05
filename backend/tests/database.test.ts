import { test, expect, describe, beforeAll, afterAll, afterEach } from 'bun:test';
import { Database } from 'bun:sqlite';
import { initializeDatabase } from '../src/database/index.js';
import fs from 'fs';
import path from 'path';

describe('Database Initialization', () => {
  const testDbPath = './data/test-novel-flow.db';

  beforeAll(() => {
    const dataDir = path.dirname(testDbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
  });

  afterEach(() => {
    // Ensure any open database connections are closed
  });

  afterAll(() => {
    // Cleanup test database
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  test('should initialize database with all 22 tables', () => {
    const db = initializeDatabase(testDbPath);

    try {
      const tables = db.prepare(`
        SELECT name FROM sqlite_master
        WHERE type='table'
        ORDER BY name
      `).all() as Array<{ name: string }>;

      const tableNames = tables.map(t => t.name);

      // Core tables
      expect(tableNames).toContain('novel_projects');
      expect(tableNames).toContain('volumes');
      expect(tableNames).toContain('chapters');
      expect(tableNames).toContain('outlines');
      expect(tableNames).toContain('characters');
      expect(tableNames).toContain('chapter_contents');

      // Agent memory tables
      expect(tableNames).toContain('agent_outputs');
      expect(tableNames).toContain('iteration_history');
      expect(tableNames).toContain('rollback_history');
      expect(tableNames).toContain('agent_success_cases');
      expect(tableNames).toContain('agent_failed_cases');
      expect(tableNames).toContain('skill_evolution_history');

      // Config tables
      expect(tableNames).toContain('token_usage_stats');
      expect(tableNames).toContain('prompt_templates');
      expect(tableNames).toContain('context_building_history');
      expect(tableNames).toContain('human_interventions');
      expect(tableNames).toContain('agent_configs');
      expect(tableNames).toContain('available_models');
      expect(tableNames).toContain('evolution_reports');
      expect(tableNames).toContain('volume_contents');

      // Workflow control tables
      expect(tableNames).toContain('workflow_steps');
      expect(tableNames).toContain('validation_results');
    } finally {
      db.close();
    }
  });

  test('should create a novel project', () => {
    const db = initializeDatabase(testDbPath);

    try {
      const stmt = db.prepare(`
        INSERT INTO novel_projects (
          name, genre, target_word_count_min, target_word_count_max,
          target_word_count_optimal, user_input, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const now = Date.now();
      const result = stmt.run(
        '测试小说',
        '都市异能',
        1000000,
        1500000,
        1200000,
        '主角觉醒超能力',
        now,
        now
      );

      expect(result.lastInsertRowid).toBeGreaterThan(0);

      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(result.lastInsertRowid) as any;

      expect(project.name).toBe('测试小说');
      expect(project.genre).toBe('都市异能');
    } finally {
      db.close();
    }
  });
});