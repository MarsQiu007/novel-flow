import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';
import { Project, CreateProjectInput } from '../models/Project.js';

export function createProjectsRouter(db: Database): Router {
  const router = Router();

  // POST /api/projects - 创建项目
  router.post('/', (req: Request, res: Response) => {
    try {
      const input = req.body as CreateProjectInput;

      // 验证输入
      if (!input.name || !input.genre || !input.targetWordCount || !input.userInput) {
        return res.status(400).json({
          error: 'Missing required fields: name, genre, targetWordCount, userInput'
        });
      }

      // 计算字数区间
      const wordCountRange = calculateWordCountRange(input.targetWordCount);

      const now = Date.now();
      const stmt = db.prepare(`
        INSERT INTO novel_projects (
          name, genre, target_word_count_min, target_word_count_max,
          target_word_count_optimal, user_input, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const result = stmt.run(
        input.name,
        input.genre,
        wordCountRange.min,
        wordCountRange.max,
        input.targetWordCount,
        input.userInput,
        now,
        now
      );

      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(result.lastInsertRowid) as any;

      res.status(201).json(formatProject(project));
    } catch (error) {
      console.error('Error creating project:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/projects/:id - 获取项目
  router.get('/:id', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(id) as any;

      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }

      res.json(formatProject(project));
    } catch (error) {
      console.error('Error fetching project:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

// 辅助函数：计算字数区间（±15%）
function calculateWordCountRange(target: number): { min: number; max: number } {
  return {
    min: Math.floor(target * 0.85),
    max: Math.floor(target * 1.15)
  };
}

// 辅助函数：格式化项目输出（数据库列名 -> TypeScript属性名）
function formatProject(row: any): Project {
  return {
    id: row.id,
    name: row.name,
    genre: row.genre,
    targetWordCountMin: row.target_word_count_min,
    targetWordCountMax: row.target_word_count_max,
    targetWordCountOptimal: row.target_word_count_optimal,
    actualWordCount: row.actual_word_count,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    userInput: row.user_input,
    outputDirectory: row.output_directory
  };
}