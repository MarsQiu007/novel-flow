import { Router, Request, Response } from 'express';
import { Database } from 'bun:sqlite';
import { Project, CreateProjectInput } from '../models/Project.js';
import { Server } from 'socket.io';
import { WorkflowRepository } from '../workflow/WorkflowRepository.js';
import { validateAgentRuntime } from '../workflow/StepExecutor.js';

export function createProjectsRouter(db: Database, io?: Server): Router {
  const router = Router();
  const workflowRepository = new WorkflowRepository(db);

  // GET /api/projects - 获取所有项目列表
  router.get('/', (req: Request, res: Response) => {
    try {
      const projects = db.prepare(`
        SELECT * FROM novel_projects
        ORDER BY created_at DESC
      `).all() as any[];

      res.json(projects.map((project) => {
        const formatted = formatProject(project);
        const latestWorkflow = workflowRepository.getLatestWorkflowStatus(formatted.id);
        if (latestWorkflow) {
          return {
            ...formatted,
            workflowStatus: latestWorkflow.status,
            workflowStep: latestWorkflow.step,
            workflowProgress: latestWorkflow.progress,
            workflowReason: latestWorkflow.reason,
            workflowUpdatedAt: latestWorkflow.updatedAt
          };
        }
        return formatted;
      }));
    } catch (error) {
      console.error('Error fetching projects:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // POST /api/projects - 创建项目并启动工作流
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

      const workflowValidation = workflowRepository.validateWorkflowModelConfig();
      if (!workflowValidation.valid) {
        return res.status(400).json({
          error: workflowValidation.reason || '工作流模型配置无效，请先完成模型设置'
        });
      }

      const runtimeValidation = validateAgentRuntime();
      if (!runtimeValidation.valid) {
        return res.status(500).json({
          error: runtimeValidation.reason || 'Agent 运行环境不可用，请检查服务端配置'
        });
      }

      // 计算章节数（基于目标字数，每章约3000-5000字）
      const chapterCount = Math.ceil(input.targetWordCount / 4000);

      const now = Date.now();
      const stmt = db.prepare(`
        INSERT INTO novel_projects (
          name, genre, target_word_count_min, target_word_count_max,
          target_word_count_optimal, user_input, output_directory, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const result = stmt.run(
        input.name,
        input.genre,
        wordCountRange.min,
        wordCountRange.max,
        input.targetWordCount,
        input.userInput,
        input.outputDirectory || './novels',  // Default output directory
        now,
        now
      );

      const projectId = Number(result.lastInsertRowid) as number;
      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(projectId) as any;

      // 启动工作流（如果有WebSocket服务器）
      if (io) {
        console.log(`[Projects] Starting workflow for project ${projectId}`);

        // 动态导入WorkflowEngine避免循环依赖
        import('../workflow/StepExecutor.js').then(({ StepExecutor }) => {
          // 清除Agent缓存，避免使用过期的测试结果
          StepExecutor.clearCache();
        });

        import('../workflow/WorkflowEngine.js').then(({ WorkflowEngine }) => {
          const engine = new WorkflowEngine(db, io);

          const workflowInput = {
            projectId: projectId,
            userInput: input.userInput,
            genre: input.genre,
            targetWordCount: input.targetWordCount,
            chapterCount: chapterCount,
            outputDirectory: input.outputDirectory
          };

          engine.executeWorkflow(workflowInput).then((result: any) => {
            console.log(`[Projects] Workflow completed for project ${projectId}:`, result);
          }).catch((error: any) => {
            console.error(`[Projects] Workflow failed for project ${projectId}:`, error);
          });
        }).catch((error: any) => {
          console.error('[Projects] Failed to load WorkflowEngine:', error);
        });
      } else {
        console.warn('[Projects] No WebSocket server, workflow not started');
      }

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

      const formatted = formatProject(project);
      const latestWorkflow = workflowRepository.getLatestWorkflowStatus(formatted.id);
      if (latestWorkflow) {
        return res.json({
          ...formatted,
          workflowStatus: latestWorkflow.status,
          workflowStep: latestWorkflow.step,
          workflowProgress: latestWorkflow.progress,
          workflowReason: latestWorkflow.reason,
          workflowUpdatedAt: latestWorkflow.updatedAt
        });
      }

      res.json(formatted);
    } catch (error) {
      console.error('Error fetching project:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // DELETE /api/projects/:id - 删除项目
  router.delete('/:id', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);

      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      // 检查项目是否存在
      const project = db.prepare('SELECT id FROM novel_projects WHERE id = ?').get(id);
      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }

      // 删除项目（会级联删除相关数据）
      db.prepare('DELETE FROM novel_projects WHERE id = ?').run(id);

      res.json({ success: true, message: 'Project deleted' });
    } catch (error) {
      console.error('Error deleting project:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/projects/:id/outline - 获取项目大纲
  router.get('/:id/outline', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      const outline = db.prepare('SELECT * FROM outlines WHERE project_id = ?').get(id) as any;
      if (!outline) {
        return res.status(404).json({ error: 'Outline not found' });
      }

      res.json({
        id: outline.id,
        projectId: outline.project_id,
        mainPlot: outline.main_plot,
        worldSetting: outline.world_setting,
        agentType: outline.agent_type,
        volumeCount: outline.volume_count,
        totalChapters: outline.total_chapters,
        wordCount: outline.word_count,
        qualityScore: outline.quality_score,
        generationTimestamp: outline.generation_timestamp
      });
    } catch (error) {
      console.error('Error fetching outline:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/projects/:id/characters - 获取项目人物
  router.get('/:id/characters', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      const characters = db.prepare('SELECT * FROM characters WHERE project_id = ?').all(id) as any[];
      res.json(characters.map(c => ({
        id: c.id,
        projectId: c.project_id,
        characterType: c.character_type,
        name: c.name,
        profile: c.profile,
        relationships: c.relationships,
        growthTrajectory: c.growth_trajectory,
        qualityScore: c.quality_score,
        generationTimestamp: c.generation_timestamp
      })));
    } catch (error) {
      console.error('Error fetching characters:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/projects/:id/chapters - 获取项目章节列表
  router.get('/:id/chapters', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      const chapters = db.prepare(`
        SELECT
          c.id,
          c.volume_id,
          c.chapter_number,
          c.name,
          c.target_word_count_min,
          c.target_word_count_max,
          c.actual_word_count,
          c.phase,
          c.status,
          v.volume_number
        FROM chapters c
        JOIN volumes v ON c.volume_id = v.id
        WHERE v.project_id = ?
        ORDER BY v.volume_number, c.chapter_number
      `).all(id) as any[];

      res.json(chapters.map(c => ({
        id: c.id,
        volumeId: c.volume_id,
        volumeNumber: c.volume_number,
        chapterNumber: c.chapter_number,
        name: c.name,
        targetWordCountMin: c.target_word_count_min,
        targetWordCountMax: c.target_word_count_max,
        actualWordCount: c.actual_word_count,
        phase: c.phase,
        status: c.status
      })));
    } catch (error) {
      console.error('Error fetching chapters:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /api/projects/:id/volumes - 获取项目卷列表
  router.get('/:id/volumes', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }

      const volumes = db.prepare(`
        SELECT * FROM volumes WHERE project_id = ? ORDER BY volume_number
      `).all(id) as any[];

      res.json(volumes.map(v => ({
        id: v.id,
        projectId: v.project_id,
        volumeNumber: v.volume_number,
        name: v.name,
        targetWordCountMin: v.target_word_count_min,
        targetWordCountMax: v.target_word_count_max,
        actualWordCount: v.actual_word_count,
        chapterCount: v.chapter_count,
        status: v.status
      })));
    } catch (error) {
      console.error('Error fetching volumes:', error);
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
