import { Router, Request, Response } from 'express'
import { Database } from 'bun:sqlite'
import { Project, CreateProjectInput } from '../models/Project.js'
import { Server } from 'socket.io'
import { WorkflowOrchestrator } from '../workflow/WorkflowOrchestrator.js'
import { WorkflowInstanceRepository } from '../workflow/WorkflowInstanceRepository.js'
import { WorkflowRepository } from '../workflow/WorkflowRepository.js'
import { validateAgentRuntime } from '../workflow/StepExecutor.js'
import type { RevisionPlan } from '../workflow/revisionPlanner.js'
import type { WorkflowPatch, WorkflowRevisionContext } from '../workflow/runtime.js'
import {
  estimateChapterCount,
  isValidChapterWordCountRange,
  resolveChapterWordCountRange,
} from '../workflow/chapterWordCount.js'

export function createProjectsRouter(db: Database, io?: Server): Router {
  const router = Router()
  const instanceRepository = new WorkflowInstanceRepository(db)
  const workflowRepository = new WorkflowRepository(db)
  const orchestrator = io ? new WorkflowOrchestrator(db, io) : null

  router.get('/', (_req: Request, res: Response) => {
    try {
      const projects = db.prepare(`SELECT * FROM novel_projects ORDER BY created_at DESC`).all() as any[]
      res.json(projects.map((row) => enrichProject(formatProject(row), instanceRepository)))
    } catch (error) {
      console.error('Error fetching projects:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.post('/', (req: Request, res: Response) => {
    try {
      const input = req.body as CreateProjectInput
      if (!input.name || !input.genre || !input.targetWordCount || !input.userInput) {
        return res.status(400).json({ error: 'Missing required fields: name, genre, targetWordCount, userInput' })
      }

      if (typeof input.targetWordCount !== 'number' || input.targetWordCount <= 0) {
        return res.status(400).json({ error: 'targetWordCount must be a positive number' })
      }

      if ((input.chapterWordCountMin != null || input.chapterWordCountMax != null)
        && !isValidChapterWordCountRange({
          chapterWordCountMin: input.chapterWordCountMin,
          chapterWordCountMax: input.chapterWordCountMax,
        })) {
        return res.status(400).json({ error: 'chapterWordCountMin and chapterWordCountMax must be positive integers and min cannot exceed max' })
      }

      const wordCountRange = calculateWordCountRange(input.targetWordCount)
      const chapterWordCountRange = resolveChapterWordCountRange(input)
      const chapterCount = estimateChapterCount(input.targetWordCount, chapterWordCountRange)
      const now = Date.now()

      const workflowValidation = workflowRepository.validateWorkflowModelConfig()
      if (!workflowValidation.valid) {
        return res.status(400).json({
          error: workflowValidation.reason || '工作流模型配置无效，请先完成模型设置'
        })
      }

      const runtimeValidation = validateAgentRuntime()
      if (!runtimeValidation.valid) {
        return res.status(500).json({
          error: runtimeValidation.reason || 'Agent 运行环境不可用，请检查服务端配置'
        })
      }

      const stmt = db.prepare(`
        INSERT INTO novel_projects (
          name, genre, target_word_count_min, target_word_count_max,
          target_word_count_optimal, chapter_word_count_min, chapter_word_count_max,
          user_input, output_directory, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)

      const result = stmt.run(
        input.name,
        input.genre,
        wordCountRange.min,
        wordCountRange.max,
        input.targetWordCount,
        chapterWordCountRange.min,
        chapterWordCountRange.max,
        input.userInput,
        input.outputDirectory || './novels',
        now,
        now
      )

      const projectId = Number(result.lastInsertRowid)
      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(projectId) as any

      if (orchestrator) {
        orchestrator.start({
          projectId,
          userInput: input.userInput,
          genre: input.genre,
          targetWordCount: input.targetWordCount,
          chapterCount,
          chapterWordCountMin: chapterWordCountRange.min,
          chapterWordCountMax: chapterWordCountRange.max,
          outputDirectory: input.outputDirectory,
        })
      }

      res.status(201).json(enrichProject(formatProject(project), instanceRepository))
    } catch (error) {
      console.error('Error creating project:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const project = db.prepare('SELECT * FROM novel_projects WHERE id = ?').get(id) as any
      if (!project) {
        return res.status(404).json({ error: 'Project not found' })
      }

      res.json(enrichProject(formatProject(project), instanceRepository))
    } catch (error) {
      console.error('Error fetching project:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.delete('/:id', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const project = db.prepare('SELECT id FROM novel_projects WHERE id = ?').get(id)
      if (!project) {
        return res.status(404).json({ error: 'Project not found' })
      }

      db.prepare('DELETE FROM novel_projects WHERE id = ?').run(id)
      res.json({ success: true, message: 'Project deleted' })
    } catch (error) {
      console.error('Error deleting project:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id/workflow', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const instance = instanceRepository.getInstanceByProjectId(id)
      if (!instance) {
        return res.status(404).json({ error: 'Workflow instance not found' })
      }

      res.json(instance)
    } catch (error) {
      console.error('Error fetching workflow:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.post('/:id/workflow/pause', (req: Request, res: Response) => {
    if (!orchestrator) {
      return res.status(503).json({ error: 'Workflow orchestrator unavailable' })
    }

    const id = parseInt(req.params.id)
    orchestrator.pause(id, req.body?.reason || '用户请求暂停').then((instance) => res.json(instance)).catch((error) => {
      console.error('Error pausing workflow:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    })
  })

  router.post('/:id/workflow/resume', (req: Request, res: Response) => {
    if (!orchestrator) {
      return res.status(503).json({ error: 'Workflow orchestrator unavailable' })
    }

    const id = parseInt(req.params.id)
    orchestrator.resume(id).then((instance) => res.json(instance)).catch((error) => {
      console.error('Error resuming workflow:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    })
  })

  router.post('/:id/workflow/patch', (req: Request, res: Response) => {
    if (!orchestrator) {
      return res.status(503).json({ error: 'Workflow orchestrator unavailable' })
    }

    const id = parseInt(req.params.id)
    orchestrator.patch(id, req.body).then((instance) => res.json(instance)).catch((error) => {
      console.error('Error applying workflow patch:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    })
  })

  router.post('/:id/workflow/apply-revision-plan', (req: Request, res: Response) => {
    if (!orchestrator) {
      return res.status(503).json({ error: 'Workflow orchestrator unavailable' })
    }

    const id = parseInt(req.params.id)
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid project ID' })
    }

    const plan = (req.body?.plan ?? req.body) as RevisionPlan | undefined
    if (!plan || typeof plan !== 'object' || !plan.targetNodeId || !plan.reason) {
      return res.status(400).json({ error: 'Invalid revision plan payload' })
    }

    const instance = instanceRepository.getInstanceByProjectId(id)
    if (!instance) {
      return res.status(404).json({ error: 'Workflow instance not found' })
    }

    const now = Date.now()
    const revisionContext: WorkflowRevisionContext = {
      summary: plan.summary,
      userRequest: plan.userRequest,
      changeType: plan.changeType,
      targetNodeId: plan.targetNodeId,
      affectedChapterNumbers: plan.impact?.affectedChapterNumbers ?? [],
      affectedCharacterNames: plan.impact?.affectedCharacterNames ?? [],
      startVolumeNumber: plan.startVolumeNumber,
      startChapterNumber: plan.startChapterNumber,
      endChapterNumber: plan.endChapterNumber,
      reason: plan.reason,
      generatedAt: now,
    }

    db.prepare(`
      INSERT INTO human_interventions (
        project_id,
        chapter_id,
        agent_type,
        intervention_type,
        intervention_content,
        intervention_reason,
        intervention_timestamp,
        applied
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      null,
      'RevisionPlannerAgent',
      'revision_plan',
      JSON.stringify(plan),
      plan.reason,
      now,
      1,
    )

    const patchPayload: WorkflowPatch = {
      targetCheckpointId: typeof req.body?.targetCheckpointId === 'number' ? req.body.targetCheckpointId : undefined,
      targetNodeId: plan.targetNodeId,
      patchType: plan.execution?.patchType ?? 'replan_branch',
      payload: {
        revisionContext,
        startVolumeNumber: plan.startVolumeNumber,
        startChapterNumber: plan.startChapterNumber,
        endChapterNumber: plan.endChapterNumber,
      },
      reason: plan.reason,
    }

    orchestrator.patch(id, patchPayload).then((updatedInstance) => {
      res.json({
        success: true,
        revisionPlan: plan,
        instance: updatedInstance,
      })
    }).catch((error) => {
      console.error('Error applying revision plan:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    })
  })

  router.get('/:id/outline', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const outline = db.prepare('SELECT * FROM outlines WHERE project_id = ?').get(id) as any
      if (!outline) {
        return res.status(404).json({ error: 'Outline not found' })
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
      })
    } catch (error) {
      console.error('Error fetching outline:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id/characters', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const characters = db.prepare('SELECT * FROM characters WHERE project_id = ?').all(id) as any[]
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
      })))
    } catch (error) {
      console.error('Error fetching characters:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id/chapters', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const chapters = db.prepare(`
        SELECT
          c.id,
          c.volume_id,
          c.chapter_number,
          c.name,
          c.summary,
          c.opening_style,
          c.key_events_json,
          c.state_summary,
          c.state_key_events_json,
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
      `).all(id) as any[]

      res.json(chapters.map(c => ({
        id: c.id,
        volumeId: c.volume_id,
        volumeNumber: c.volume_number,
        chapterNumber: c.chapter_number,
        name: c.name,
        summary: c.summary,
        openingStyle: c.opening_style,
        keyEvents: parseChapterKeyEvents(c.key_events_json),
        stateSummary: c.state_summary,
        stateKeyEvents: parseChapterKeyEvents(c.state_key_events_json),
        targetWordCountMin: c.target_word_count_min,
        targetWordCountMax: c.target_word_count_max,
        actualWordCount: c.actual_word_count,
        phase: c.phase,
        status: c.status
      })))
    } catch (error) {
      console.error('Error fetching chapters:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  router.get('/:id/volumes', (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id)
      if (isNaN(id)) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const volumes = db.prepare('SELECT * FROM volumes WHERE project_id = ? ORDER BY volume_number').all(id) as any[]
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
      })))
    } catch (error) {
      console.error('Error fetching volumes:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  return router
}

function calculateWordCountRange(target: number): { min: number; max: number } {
  return { min: Math.floor(target * 0.85), max: Math.floor(target * 1.15) }
}

function parseChapterKeyEvents(raw: unknown): string[] {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return []
  }

  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed
      .map((item) => String(item ?? '').trim())
      .filter((item) => item.length > 0)
  } catch {
    return []
  }
}

function formatProject(row: any): Project {
  return {
    id: row.id,
    name: row.name,
    genre: row.genre,
    targetWordCountMin: row.target_word_count_min,
    targetWordCountMax: row.target_word_count_max,
    targetWordCountOptimal: row.target_word_count_optimal,
    chapterWordCountMin: row.chapter_word_count_min,
    chapterWordCountMax: row.chapter_word_count_max,
    actualWordCount: row.actual_word_count,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    userInput: row.user_input,
    outputDirectory: row.output_directory,
  }
}

function enrichProject(project: Project, instanceRepository: WorkflowInstanceRepository): Project {
  const instance = instanceRepository.getInstanceByProjectId(project.id)
  if (!instance) return project
  return {
    ...project,
    workflowStatus: instance.status,
    workflowStep: nodeIdToNumber(instance.currentNodeId),
    workflowProgress: workflowProgressByNode(instance.currentNodeId),
    workflowReason: instance.lastReason || undefined,
    workflowUpdatedAt: instance.updatedAt,
  }
}

function nodeIdToNumber(nodeId: string): number {
  const map: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8 }
  return map[nodeId] || 0
}

function workflowProgressByNode(nodeId: string): number {
  const map: Record<string, number> = { A: 12, B: 25, C: 37, D: 50, E: 62, F: 75, G: 87, H: 100 }
  return map[nodeId] || 0
}
