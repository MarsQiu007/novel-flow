import type { Database } from 'bun:sqlite'
import type { Server } from 'socket.io'
import type { CreateNovelInput } from '../models/Workflow.js'
import {
  type JudgeDecision,
  type WorkflowDefinition,
  type WorkflowInstance,
  type WorkflowNodeId,
  type WorkflowPatch,
  type WorkflowStatusPayload,
  getWorkflowNode,
} from './runtime.js'
import { WorkflowOrchestratorBase } from './WorkflowOrchestratorCore.js'
import { WorkflowLoopManager } from './WorkflowLoopManager.js'

/**
 * Main WorkflowOrchestrator class.
 * Composes all split modules via inheritance chain:
 * WorkflowOrchestrator → WorkflowLoopManager → WorkflowDecisionRouter → WorkflowNodeExecutor → WorkflowContextBuilder → WorkflowOrchestratorBase
 */
export class WorkflowOrchestrator extends WorkflowLoopManager {
  // Re-export static constants for backward compatibility
  static readonly MIN_CHAPTERS_PER_VOLUME = WorkflowOrchestratorBase.MIN_CHAPTERS_PER_VOLUME
  static readonly CHAPTER_TEXT_SIMILARITY_THRESHOLD = WorkflowOrchestratorBase.CHAPTER_TEXT_SIMILARITY_THRESHOLD
  static readonly CHAPTER_GOAL_CARD_SIMILARITY_THRESHOLD = WorkflowOrchestratorBase.CHAPTER_GOAL_CARD_SIMILARITY_THRESHOLD
  static readonly CHAPTER_OPENING_SIMILARITY_THRESHOLD = WorkflowOrchestratorBase.CHAPTER_OPENING_SIMILARITY_THRESHOLD
  static readonly CHAPTER_WORD_COUNT_TOLERANCE = WorkflowOrchestratorBase.CHAPTER_WORD_COUNT_TOLERANCE
  static readonly RECENT_CHAPTER_SIMILARITY_LIMIT = WorkflowOrchestratorBase.RECENT_CHAPTER_SIMILARITY_LIMIT
  start(input: CreateNovelInput): { success: boolean; instance: WorkflowInstance } {
    const existingInstance = this.instanceRepository.getInstanceByProjectId(input.projectId)
    if (existingInstance) {
      if (existingInstance.status === 'running' || WorkflowOrchestratorBase.hasRunningProject(input.projectId)) {
        throw new Error('当前项目已有工作流正在执行，请等待当前步骤完成后再继续')
      }

      throw new Error('当前项目已存在工作流实例，请使用恢复或修补接口继续')
    }

    const chapterWordCountRange = {
      min: input.chapterWordCountMin ?? 2800,
      max: input.chapterWordCountMax ?? 4500,
    }
    const definition = this.definitionRepository.getActiveDefinition()
    this.instanceRepository.ensureTables()
    const initialVolumeCount = this.resolveInitialVolumeCount(input.targetWordCount, input.chapterCount)
    const initialChaptersPerVolume = Math.max(1, Math.ceil(input.chapterCount / initialVolumeCount))
    const workflowContext = {
      initialInput: {
        projectId: input.projectId,
        userInput: input.userInput,
        genre: input.genre,
        targetWordCount: input.targetWordCount,
        chapterCount: input.chapterCount,
        chapterWordCountMin: chapterWordCountRange.min,
        chapterWordCountMax: chapterWordCountRange.max,
        outputDirectory: input.outputDirectory,
      },
      totalVolumes: initialVolumeCount,
      chaptersPerVolume: initialChaptersPerVolume,
      totalChaptersTarget: input.chapterCount,
      totalChaptersGenerated: 0,
      currentVolumeNumber: 1,
      currentChapterNumber: 1,
      currentVolumeChapterTarget: initialChaptersPerVolume,
    }
    const instance = this.instanceRepository.createInstance(input.projectId, definition.id, definition.version, definition.entryNodeId, workflowContext)
    this.instanceRepository.updateProjectStatus(input.projectId, 'in_progress')

    this.launchInstance(instance.id, input, definition)

    return {
      success: true,
      instance
    }
  }

  private launchInstance(instanceId: number, input: CreateNovelInput, definition: WorkflowDefinition): void {
    if (WorkflowOrchestratorBase.hasRunningProject(input.projectId)) {
      return
    }

    WorkflowOrchestratorBase.addRunningProject(input.projectId)

    void this.runInstance(instanceId, input, definition)
      .finally(() => {
        WorkflowOrchestratorBase.removeRunningProject(input.projectId)
      })
  }

  async pause(projectId: number, reason = '用户请求暂停'): Promise<WorkflowInstance> {
    const instance = this.mustGetInstanceByProjectId(projectId)
    this.instanceRepository.updateInstance(instance.id, {
      status: 'paused',
      lastReason: reason,
    })

    const updated = this.mustGetInstanceByProjectId(projectId)
    this.broadcast(projectId, updated, updated.currentNodeId, 'paused', this.calculateProgress(updated.currentNodeId), reason)
    this.instanceRepository.updateProjectStatus(projectId, 'paused')
    return updated
  }

  async resume(projectId: number): Promise<WorkflowInstance> {
    if (WorkflowOrchestratorBase.hasRunningProject(projectId)) {
      throw new Error('当前项目已有工作流正在执行，请先等待当前执行结束')
    }

    const instance = this.mustGetInstanceByProjectId(projectId)
    
    // 验证工作流状态
    if (instance.status !== 'paused') {
      throw new Error(`只能恢复暂停状态的工作流，当前状态: ${instance.status}`)
    }

    const definition = this.definitionRepository.getActiveDefinition()
    
    // 尝试获取最新的 stable checkpoint
    const checkpoint = this.instanceRepository.getLatestStableCheckpoint(instance.id)
    
    let resumeNodeId: WorkflowNodeId
    let resumeCheckpointId: number | null
    let resumeReason: string
    let restoredContext: any
    
    if (checkpoint) {
      // 有 stable checkpoint，从 checkpoint 恢复
      resumeNodeId = checkpoint.nodeId
      resumeCheckpointId = checkpoint.id
      resumeReason = '从最后稳定检查点恢复'
      restoredContext = this.restoreWorkflowContext(instance.workflowContext, checkpoint, null)
    } else {
      // 没有 stable checkpoint，从当前节点恢复（新项目或从未成功完成任何节点）
      resumeNodeId = instance.currentNodeId
      resumeCheckpointId = instance.currentCheckpointId
      resumeReason = '从当前节点恢复（无稳定检查点）'
      restoredContext = instance.workflowContext
    }

    this.instanceRepository.updateInstance(instance.id, {
      status: 'running',
      currentNodeId: resumeNodeId,
      currentCheckpointId: resumeCheckpointId,
      lastReason: resumeReason,
      workflowContext: restoredContext,
    })

    const updated = this.mustGetInstanceByProjectId(projectId)
    this.broadcast(projectId, updated, resumeNodeId, 'running', this.calculateProgress(resumeNodeId), resumeReason, resumeCheckpointId)
    this.launchInstance(updated.id, this.createInputFromWorkflowContext(updated.workflowContext), definition)
    return updated
  }

  async patch(projectId: number, patch: WorkflowPatch): Promise<WorkflowInstance> {
    if (WorkflowOrchestratorBase.hasRunningProject(projectId)) {
      throw new Error('当前项目已有工作流正在执行，请先暂停后再应用修订')
    }

    const instance = this.mustGetInstanceByProjectId(projectId)
    const definition = this.definitionRepository.getActiveDefinition()
    const checkpoint = this.resolvePatchCheckpoint(instance, patch)
    if (!checkpoint) {
      throw new Error('No stable checkpoint available for patch')
    }

    const payload = this.asRecord(patch.payload)
    const nextContext = this.restoreWorkflowContext(instance.workflowContext, checkpoint, payload)

    this.instanceRepository.updateInstance(instance.id, {
      status: 'running',
      currentNodeId: patch.targetNodeId,
      currentCheckpointId: checkpoint.id,
      lastReason: patch.reason,
      workflowContext: nextContext,
    })

    const updated = this.mustGetInstanceByProjectId(projectId)
    this.broadcast(projectId, updated, patch.targetNodeId, 'running', this.calculateProgress(patch.targetNodeId), patch.reason, checkpoint.id)
    this.launchInstance(updated.id, this.createInputFromWorkflowContext(updated.workflowContext), definition)
    return updated
  }

  getInstance(projectId: number): WorkflowInstance {
    return this.mustGetInstanceByProjectId(projectId)
  }

  private async runInstance(instanceId: number, input: CreateNovelInput, definition: WorkflowDefinition): Promise<void> {
    const instance = this.mustGetInstanceById(instanceId)
    const currentNodeId = instance.currentNodeId

    if (instance.status === 'paused' || instance.status === 'failed' || instance.status === 'completed') {
      return
    }

    const node = getWorkflowNode(definition, currentNodeId)
    const stepInput = this.prepareNodeInput(currentNodeId, input, instance)

    try {
      const attemptNo = await this.getNextAttemptNumber(instance.id, currentNodeId)
      const runStart = Date.now()
      this.instanceRepository.createNodeRun(instance.id, {
        nodeId: currentNodeId,
        attemptNo,
        agentName: node.agentType,
        input: stepInput,
        output: null,
        judgeDecision: null,
        startedAt: runStart,
        status: 'running'
      })

      this.broadcast(input.projectId, instance, currentNodeId, 'running', this.calculateProgress(currentNodeId), '节点执行中')

      const agentResult = await this.agentGateway.execute(currentNodeId, stepInput)
      if (!agentResult.success) {
        const judgeDecision: JudgeDecision = { decision: 'retry', reason: agentResult.error || 'Agent 执行失败', issues: [agentResult.error || 'Agent 执行失败'] }
        await this.persistFailure(instance, currentNodeId, stepInput, agentResult, judgeDecision)
        await this.routeDecision(definition, input, instance, currentNodeId, judgeDecision, agentResult.output, stepInput)
        return
      }

      const judgeDecision: JudgeDecision = node.judgeEnabled
        ? this.evaluateNodeDecision(instance, currentNodeId, { 
            ...this.asRecord(agentResult.output) || {}, 
            qualityScore: agentResult.qualityScore 
          }, node.rollbackTargets)
        : this.createPassDecision('节点无需审核')

      await this.persistRun(instance, currentNodeId, stepInput, agentResult.output, judgeDecision)
      await this.routeDecision(definition, input, instance, currentNodeId, judgeDecision, agentResult.output, stepInput)
    } catch (error) {
      const judgeDecision: JudgeDecision = { decision: 'pause', reason: error instanceof Error ? error.message : 'Workflow execution error' }
      await this.persistFatal(instance, currentNodeId, stepInput, judgeDecision)
      this.instanceRepository.updateInstance(instance.id, {
        status: 'paused',
        lastJudgeDecision: judgeDecision,
        lastReason: judgeDecision.reason,
      })
      this.instanceRepository.updateProjectStatus(input.projectId, 'paused')
      const updated = this.mustGetInstanceById(instance.id)
      this.broadcast(input.projectId, updated, currentNodeId, 'paused', this.calculateProgress(currentNodeId), judgeDecision.reason)
    } finally {
      WorkflowOrchestratorBase.removeRunningProject(input.projectId)
    }
  }
}
