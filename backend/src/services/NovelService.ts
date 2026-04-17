import { Database } from 'bun:sqlite'
import { CreateNovelInput } from '../models/Workflow.js'
import { isValidChapterWordCountRange, resolveChapterWordCountRange } from '../workflow/chapterWordCount.js'
import { WorkflowInstanceRepository } from '../workflow/WorkflowInstanceRepository.js'
import { WorkflowRepository } from '../workflow/WorkflowRepository.js'
import { validateAgentRuntime } from '../workflow/StepExecutor.js'

/**
 * NovelService handles the novel creation workflow and status queries.
 * Routes delegate validation and workflow orchestration to this service.
 */
export class NovelService {
  private db: Database
  private instanceRepository: WorkflowInstanceRepository
  private workflowRepository: WorkflowRepository

  constructor(db: Database) {
    this.db = db
    this.instanceRepository = new WorkflowInstanceRepository(db)
    this.workflowRepository = new WorkflowRepository(db)
  }

  /**
   * Start the novel creation workflow.
   * Validates input, checks environment, and delegates to the orchestrator callback.
   *
   * Returns the projectId on success.
   * Throws ValidationError or ConflictError on failure.
   */
  startNovelCreation(
    input: CreateNovelInput,
    opts: { onStartWorkflow: (input: CreateNovelInput) => void }
  ): { projectId: number } {
    // Validate required fields
    if (!input.projectId || !input.userInput || !input.genre || !input.targetWordCount || !input.chapterCount) {
      throw new ValidationError('Missing required fields: projectId, userInput, genre, targetWordCount, chapterCount')
    }

    if (typeof input.projectId !== 'number' || input.projectId <= 0) {
      throw new ValidationError('projectId must be a positive number')
    }
    if (typeof input.targetWordCount !== 'number' || input.targetWordCount <= 0) {
      throw new ValidationError('targetWordCount must be a positive number')
    }
    if (typeof input.chapterCount !== 'number' || input.chapterCount <= 0) {
      throw new ValidationError('chapterCount must be a positive number')
    }
    if (
      (input.chapterWordCountMin != null || input.chapterWordCountMax != null) &&
      !isValidChapterWordCountRange({
        chapterWordCountMin: input.chapterWordCountMin,
        chapterWordCountMax: input.chapterWordCountMax,
      })
    ) {
      throw new ValidationError(
        'chapterWordCountMin and chapterWordCountMax must be positive integers and min cannot exceed max'
      )
    }

    // Resolve chapter word count range
    const chapterWordCountRange = resolveChapterWordCountRange(input)
    const normalizedInput: CreateNovelInput = {
      ...input,
      chapterWordCountMin: chapterWordCountRange.min,
      chapterWordCountMax: chapterWordCountRange.max,
    }

    // Validate workflow model config
    const workflowValidation = this.workflowRepository.validateWorkflowModelConfig()
    if (!workflowValidation.valid) {
      throw new ValidationError(workflowValidation.reason || '工作流模型配置无效，请先完成模型设置')
    }

    // Validate agent runtime
    const runtimeValidation = validateAgentRuntime()
    if (!runtimeValidation.valid) {
      throw new RuntimeError(runtimeValidation.reason || 'Agent 运行环境不可用，请检查服务端配置')
    }

    // Start workflow via orchestrator callback
    try {
      opts.onStartWorkflow(normalizedInput)
    } catch (error) {
      if (error instanceof Error && error.message.includes('当前项目已有工作流正在执行')) {
        throw new ConflictError(error.message)
      }
      throw error
    }

    return { projectId: input.projectId }
  }

  /**
   * Get the workflow status for a project.
   * Returns detailed status including completed steps and rollback history.
   */
  getWorkflowStatus(projectId: number): WorkflowStatusDto {
    if (isNaN(projectId) || projectId <= 0) {
      throw new ValidationError('Invalid project ID')
    }

    const project = this.db.prepare('SELECT id, status, updated_at FROM novel_projects WHERE id = ?').get(projectId) as any
    if (!project) {
      throw new NotFoundError('Project not found')
    }

    const instance = this.instanceRepository.getInstanceByProjectId(projectId)
    if (!instance) {
      return {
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
        rollbackHistory: [],
      }
    }

    const eventRows = this.db.prepare(`
      SELECT payload_json FROM workflow_events
      WHERE instance_id = ? AND event_type = 'node_completed'
      ORDER BY id ASC
    `).all(instance.id) as Array<{ payload_json: string }>

    const rollbackRows = this.db.prepare(`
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

    return {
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
    }
  }
}

// --- DTOs ---

export interface WorkflowStatusDto {
  projectId: number
  currentStep: string
  currentStepNumber: number
  status: string
  completedSteps: string[]
  progress: number
  currentVolumeNumber: number | null
  currentChapterNumber: number | null
  currentVolumeChapterTarget: number | null
  totalVolumes: number | null
  totalChaptersGenerated: number | null
  totalChaptersTarget: number | null
  totalIterations: number
  rollbackCount: number
  lastQualityScore: number | null
  lastUpdated: number | null
  rollbackHistory: Array<{
    fromStep: string
    toStep: string
    reason: string
    rollbackAt: number
  }>
}

// --- Custom errors ---

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConflictError'
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotFoundError'
  }
}

export class RuntimeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RuntimeError'
  }
}

// --- Utilities ---

function nodeIdToStep(nodeId: string): number {
  const map: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8 }
  return map[nodeId] || 0
}

function workflowProgressByNode(nodeId: string): number {
  const map: Record<string, number> = { A: 12, B: 25, C: 37, D: 50, E: 62, F: 75, G: 87, H: 100 }
  return map[nodeId] || 0
}
