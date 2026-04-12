import { Router, Request, Response } from 'express'
import { Database } from 'bun:sqlite'
import { Server } from 'socket.io'
import { WorkflowOrchestrator } from '../workflow/WorkflowOrchestrator.js'
import { WorkflowInstanceRepository } from '../workflow/WorkflowInstanceRepository.js'
import { WorkflowRepository } from '../workflow/WorkflowRepository.js'
import { validateAgentRuntime } from '../workflow/StepExecutor.js'
import { CreateNovelInput } from '../models/Workflow.js'
import {
  isValidChapterWordCountRange,
  resolveChapterWordCountRange,
} from '../workflow/chapterWordCount.js'

export function createNovelsRouter(db: Database, io: Server): Router {
  const router = Router()
  const orchestrator = new WorkflowOrchestrator(db, io)
  const instanceRepository = new WorkflowInstanceRepository(db)
  const workflowRepository = new WorkflowRepository(db)

  /**
   * POST /api/novels/create - Start novel creation workflow
   *
   * Accepts CreateNovelInput and initializes WorkflowOrchestrator to execute the full workflow.
   * The workflow runs asynchronously and broadcasts status updates via WebSocket.
   *
   * Request body:
   * - projectId: number (required)
   * - userInput: string (required)
   * - genre: string (required)
   * - targetWordCount: number (required)
   * - chapterCount: number (required)
   *
   * Response:
   * - projectId: number
   * - status: 'running'
   * - message: string
   */
  router.post('/create', async (req: Request, res: Response) => {
    try {
      const input = req.body as CreateNovelInput

      // Validate required fields
      if (!input.projectId || !input.userInput || !input.genre || !input.targetWordCount || !input.chapterCount) {
        return res.status(400).json({
          error: 'Missing required fields: projectId, userInput, genre, targetWordCount, chapterCount'
        })
      }

      // Validate numeric fields
      if (typeof input.projectId !== 'number' || input.projectId <= 0) {
        return res.status(400).json({ error: 'projectId must be a positive number' })
      }
      if (typeof input.targetWordCount !== 'number' || input.targetWordCount <= 0) {
        return res.status(400).json({ error: 'targetWordCount must be a positive number' })
      }
      if (typeof input.chapterCount !== 'number' || input.chapterCount <= 0) {
        return res.status(400).json({ error: 'chapterCount must be a positive number' })
      }
      if ((input.chapterWordCountMin != null || input.chapterWordCountMax != null)
        && !isValidChapterWordCountRange({
          chapterWordCountMin: input.chapterWordCountMin,
          chapterWordCountMax: input.chapterWordCountMax,
        })) {
        return res.status(400).json({ error: 'chapterWordCountMin and chapterWordCountMax must be positive integers and min cannot exceed max' })
      }

      const chapterWordCountRange = resolveChapterWordCountRange(input)
      input.chapterWordCountMin = chapterWordCountRange.min
      input.chapterWordCountMax = chapterWordCountRange.max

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

      try {
        orchestrator.start(input)
      } catch (error) {
        if (error instanceof Error && error.message.includes('当前项目已有工作流正在执行')) {
          return res.status(409).json({ error: error.message })
        }

        throw error
      }

      res.status(202).json({
        projectId: input.projectId,
        status: 'running',
        message: 'Novel creation workflow started successfully. Monitor progress via WebSocket.'
      })
    } catch (error) {
      console.error('Error starting novel creation workflow:', error)
      res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
    }
  })

  /**
   * GET /api/novels/:id/status - Get workflow status
   *
   * Queries workflow_steps table to return current progress and completed steps.
   *
   * Response:
   * - projectId: number
   * - currentStep: string (step name)
   * - currentStepNumber: number
   * - status: WorkflowStatus
   * - completedSteps: array of completed step names
   * - progress: number (percentage)
   * - lastQualityScore: number | null
   * - lastUpdated: number (timestamp)
   */
  router.get('/:id/status', (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id)

      if (isNaN(projectId) || projectId <= 0) {
        return res.status(400).json({ error: 'Invalid project ID' })
      }

      const project = db.prepare('SELECT id, status FROM novel_projects WHERE id = ?').get(projectId) as any
      if (!project) {
        return res.status(404).json({ error: 'Project not found' })
      }

      const instance = instanceRepository.getInstanceByProjectId(projectId)
      if (!instance) {
        return res.json({
          projectId,
          currentStep: 'Not Started',
          currentStepNumber: 0,
          status: project.status === 'completed' ? 'completed' : 'pending',
          completedSteps: [],
          progress: 0,
          totalIterations: 0,
          rollbackCount: 0,
          lastQualityScore: null,
          lastUpdated: project.updated_at ?? null,
          rollbackHistory: []
        })
      }

      const eventRows = db.prepare(`
        SELECT payload_json FROM workflow_events
        WHERE instance_id = ? AND event_type = 'node_completed'
        ORDER BY id ASC
      `).all(instance.id) as Array<{ payload_json: string }>

      const rollbackRows = db.prepare(`
        SELECT payload_json, created_at FROM workflow_events
        WHERE instance_id = ? AND event_type = 'workflow:rollback'
        ORDER BY id DESC
        LIMIT 5
      `).all(instance.id) as Array<{ payload_json: string; created_at: number }>

      const completedSteps = eventRows.map((row) => JSON.parse(row.payload_json)).map((payload) => payload.nodeId as string)
      const rollbackHistory = rollbackRows.map((row) => {
        const payload = JSON.parse(row.payload_json)
        return {
          fromStep: payload.nodeId,
          toStep: payload.rollbackTarget,
          reason: payload.reason,
          rollbackAt: row.created_at,
        }
      })

      res.json({
        projectId,
        currentStep: instance.currentNodeId,
        currentStepNumber: nodeIdToStep(instance.currentNodeId),
        status: instance.status,
        completedSteps,
        progress: workflowProgressByNode(instance.currentNodeId),
        currentVolumeNumber: instance.workflowContext?.currentVolumeNumber ?? null,
        currentChapterNumber: instance.workflowContext?.currentChapterNumber ?? null,
        currentVolumeChapterTarget: instance.workflowContext?.currentVolumeChapterTarget ?? null,
        totalVolumes: instance.workflowContext?.totalVolumes ?? null,
        totalChaptersGenerated: instance.workflowContext?.totalChaptersGenerated ?? null,
        totalChaptersTarget: instance.workflowContext?.totalChaptersTarget ?? null,
        totalIterations: eventRows.length,
        rollbackCount: rollbackHistory.length,
        lastQualityScore: null,
        lastUpdated: instance.updatedAt,
        rollbackHistory,
      })
    } catch (error) {
      console.error('Error fetching workflow status:', error)
      res.status(500).json({ error: 'Internal server error' })
    }
  })

  return router
}

function nodeIdToStep(nodeId: string): number {
  const map: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8 }
  return map[nodeId] || 0
}

function workflowProgressByNode(nodeId: string): number {
  const map: Record<string, number> = { A: 12, B: 25, C: 37, D: 50, E: 62, F: 75, G: 87, H: 100 }
  return map[nodeId] || 0
}
