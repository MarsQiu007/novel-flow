import type { Database } from 'bun:sqlite'
import type { Server } from 'socket.io'
import type { CreateNovelInput } from '../models/Workflow.js'
import { WorkflowBroadcaster } from './WorkflowBroadcaster.js'
import { AgentGateway } from './AgentGateway.js'
import { JudgeGateway } from './JudgeGateway.js'
import { WorkflowDefinitionRepository } from './WorkflowDefinitionRepository.js'
import { WorkflowInstanceRepository } from './WorkflowInstanceRepository.js'
import { WorkflowArtifactRepository } from './WorkflowArtifactRepository.js'
import {
  STANDARD_WORKFLOW_DEFINITION,
  type JudgeDecision,
  type WorkflowDefinition,
  type WorkflowCheckpoint,
  type WorkflowNodeId,
  type WorkflowInstance,
  type WorkflowPatch,
  type WorkflowRevisionContext,
  type WorkflowRuntimeContext,
  type WorkflowStatusPayload,
  getWorkflowNode,
} from './runtime.js'
import {
  clampChapterWordCount,
  resolveChapterWordCountRange,
} from './chapterWordCount.js'

type WorkflowRunResult = {
  success: boolean
  instance: WorkflowInstance
}

export class WorkflowOrchestrator {
  private static readonly runningProjectIds = new Set<number>()
  private readonly broadcaster: WorkflowBroadcaster
  private readonly agentGateway: AgentGateway
  private readonly judgeGateway: JudgeGateway
  private readonly definitionRepository: WorkflowDefinitionRepository
  private readonly instanceRepository: WorkflowInstanceRepository
  private readonly artifactRepository: WorkflowArtifactRepository

  constructor(db: Database, io: Server) {
    this.broadcaster = new WorkflowBroadcaster(io)
    this.agentGateway = new AgentGateway(db)
    this.judgeGateway = new JudgeGateway()
    this.definitionRepository = new WorkflowDefinitionRepository(db)
    this.instanceRepository = new WorkflowInstanceRepository(db)
    this.artifactRepository = new WorkflowArtifactRepository(db)
  }

  start(input: CreateNovelInput): WorkflowRunResult {
    const existingInstance = this.instanceRepository.getInstanceByProjectId(input.projectId)
    if (existingInstance) {
      if (existingInstance.status === 'running' || WorkflowOrchestrator.runningProjectIds.has(input.projectId)) {
        throw new Error('当前项目已有工作流正在执行，请等待当前步骤完成后再继续')
      }

      throw new Error('当前项目已存在工作流实例，请使用恢复或修补接口继续')
    }

    const chapterWordCountRange = resolveChapterWordCountRange(input)
    const definition = this.definitionRepository.getActiveDefinition()
    this.instanceRepository.ensureTables()
    const workflowContext: WorkflowRuntimeContext = {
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
      totalVolumes: Math.max(1, Math.ceil(input.targetWordCount / 300000)),
      chaptersPerVolume: Math.max(1, Math.ceil(input.chapterCount / Math.max(1, Math.ceil(input.targetWordCount / 300000)))),
      totalChaptersTarget: input.chapterCount,
      totalChaptersGenerated: 0,
      currentVolumeNumber: 1,
      currentChapterNumber: 1,
      currentVolumeChapterTarget: Math.max(1, Math.ceil(input.chapterCount / Math.max(1, Math.ceil(input.targetWordCount / 300000)))),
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
    if (WorkflowOrchestrator.runningProjectIds.has(input.projectId)) {
      return
    }

    WorkflowOrchestrator.runningProjectIds.add(input.projectId)

    void this.runInstance(instanceId, input, definition)
      .finally(() => {
        WorkflowOrchestrator.runningProjectIds.delete(input.projectId)
      })
  }

  async pause(projectId: number, reason = '用户请求暂停'): Promise<WorkflowInstance> {
    const instance = this.mustGetInstanceByProjectId(projectId)
    this.instanceRepository.updateInstance(instance.id, {
      status: 'paused',
      lastReason: reason,
    })

    const updated = this.mustGetInstanceByProjectId(projectId)
    this.broadcast(projectId, updated, updated.currentNodeId, 'paused', 0, reason)
    this.instanceRepository.updateProjectStatus(projectId, 'paused')
    return updated
  }

  async resume(projectId: number): Promise<WorkflowInstance> {
    if (WorkflowOrchestrator.runningProjectIds.has(projectId)) {
      throw new Error('当前项目已有工作流正在执行，请先等待当前执行结束')
    }

    const instance = this.mustGetInstanceByProjectId(projectId)
    const checkpoint = this.instanceRepository.getLatestStableCheckpoint(instance.id)
    if (!checkpoint) {
      throw new Error('No stable checkpoint available for resume')
    }

    const definition = this.definitionRepository.getActiveDefinition()
    const restoredContext = this.restoreWorkflowContext(instance.workflowContext, checkpoint, null)

    this.instanceRepository.updateInstance(instance.id, {
      status: 'running',
      currentNodeId: checkpoint.nodeId,
      currentCheckpointId: checkpoint.id,
      lastReason: '从最后稳定检查点恢复',
      workflowContext: restoredContext,
    })

    const updated = this.mustGetInstanceByProjectId(projectId)
    this.broadcast(projectId, updated, checkpoint.nodeId, 'running', this.calculateProgress(checkpoint.nodeId), '从最后稳定检查点恢复', checkpoint.id)
    this.launchInstance(updated.id, this.createInputFromWorkflowContext(updated.workflowContext), definition)
    return updated
  }

  async patch(projectId: number, patch: WorkflowPatch): Promise<WorkflowInstance> {
    if (WorkflowOrchestrator.runningProjectIds.has(projectId)) {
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
        ? this.judgeGateway.evaluate(currentNodeId, agentResult.output, node.rollbackTargets)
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
    }
  }

  private async routeDecision(
    definition: WorkflowDefinition,
    input: CreateNovelInput,
    instance: WorkflowInstance,
    currentNodeId: WorkflowNodeId,
    judgeDecision: JudgeDecision,
    output: unknown,
    stepInput: Record<string, unknown>,
  ): Promise<void> {
    const node = getWorkflowNode(definition, currentNodeId)
    const attemptRun = async (status: 'running' | 'completed' | 'failed' | 'paused' | 'rollback', reason?: string, rollbackTarget?: WorkflowNodeId) => {
      const nextInstance = this.mustGetInstanceById(instance.id)
      this.broadcast(input.projectId, nextInstance, currentNodeId, status, this.calculateProgress(currentNodeId), reason, nextInstance.currentCheckpointId, rollbackTarget, judgeDecision.issues)
    }

    if (judgeDecision.decision === 'pass') {
      await this.persistArtifacts(input, instance, currentNodeId, output)

      const checkpoint = this.instanceRepository.createCheckpoint(instance.id, {
        nodeId: currentNodeId,
        stable: true,
        artifact: output,
        inputSnapshot: stepInput,
        contextSnapshot: this.buildContextSnapshot(currentNodeId, input, instance),
        createdAt: Date.now()
      })

      const nextContext = this.advanceWorkflowContext(instance, currentNodeId)
      const nextNodeId = this.getNextNode(definition, currentNodeId, nextContext)
      const updatedStatus = this.isWorkflowCompleted(definition, currentNodeId, nextContext)
        ? 'completed'
        : 'running'

      this.instanceRepository.updateInstance(instance.id, {
        status: updatedStatus,
        currentCheckpointId: checkpoint.id,
        lastJudgeDecision: judgeDecision,
        lastReason: judgeDecision.reason,
        currentNodeId: nextNodeId,
        workflowContext: nextContext,
      })

      if (updatedStatus === 'completed') {
        this.instanceRepository.updateProjectStatus(input.projectId, 'completed')
      }

      await this.persistCompletion(instance.id, currentNodeId, judgeDecision, checkpoint.id)
      await attemptRun(updatedStatus, judgeDecision.reason)

      if (updatedStatus === 'running') {
        await this.runInstance(instance.id, input, definition)
      }
      return
    }

    if (judgeDecision.decision === 'retry') {
      this.instanceRepository.updateInstance(instance.id, {
        status: 'running',
        lastJudgeDecision: judgeDecision,
        lastReason: judgeDecision.reason,
      })
      await attemptRun('running', judgeDecision.reason)
      await this.runInstance(instance.id, input, definition)
      return
    }

    if (judgeDecision.decision === 'rollback') {
      const rollbackTarget = judgeDecision.rollbackTarget && node.rollbackTargets.includes(judgeDecision.rollbackTarget)
        ? judgeDecision.rollbackTarget
        : node.rollbackTargets[0]

      if (!rollbackTarget) {
        this.instanceRepository.updateInstance(instance.id, {
          status: 'paused',
          lastJudgeDecision: judgeDecision,
          lastReason: '没有可用的回退目标',
        })
        this.instanceRepository.updateProjectStatus(input.projectId, 'paused')
        await attemptRun('paused', '没有可用的回退目标')
        return
      }

      this.instanceRepository.updateInstance(instance.id, {
        status: 'running',
        currentNodeId: rollbackTarget,
        lastJudgeDecision: judgeDecision,
        lastReason: judgeDecision.reason,
      })
      const updated = this.mustGetInstanceById(instance.id)
      this.broadcast(input.projectId, updated, currentNodeId, 'rollback', this.calculateProgress(rollbackTarget), judgeDecision.reason, updated.currentCheckpointId, rollbackTarget, judgeDecision.issues)
      await this.runInstance(instance.id, input, definition)
      return
    }

    this.instanceRepository.updateInstance(instance.id, {
      status: 'paused',
      lastJudgeDecision: judgeDecision,
      lastReason: judgeDecision.reason,
    })
    this.instanceRepository.updateProjectStatus(input.projectId, 'paused')
    const updated = this.mustGetInstanceById(instance.id)
    this.broadcast(input.projectId, updated, currentNodeId, 'paused', this.calculateProgress(currentNodeId), judgeDecision.reason, updated.currentCheckpointId, undefined, judgeDecision.issues)
  }

  private async persistRun(instance: WorkflowInstance, nodeId: WorkflowNodeId, input: Record<string, unknown>, output: unknown, judgeDecision: JudgeDecision): Promise<void> {
    const now = Date.now()
    this.instanceRepository.createNodeRun(instance.id, {
      nodeId,
      attemptNo: await this.getNextAttemptNumber(instance.id, nodeId),
      agentName: getWorkflowNode(STANDARD_WORKFLOW_DEFINITION, nodeId).agentType,
      input,
      output,
      judgeDecision,
      startedAt: now,
      completedAt: now,
      status: 'completed'
    })
    this.instanceRepository.updateInstance(instance.id, {
      lastJudgeDecision: judgeDecision,
      lastReason: judgeDecision.reason,
    })
  }

  private async persistCompletion(instanceId: number, nodeId: WorkflowNodeId, judgeDecision: JudgeDecision, checkpointId: number): Promise<void> {
    this.instanceRepository.db.prepare(`
      INSERT INTO workflow_events (instance_id, event_type, payload_json, created_at)
      VALUES (?, ?, ?, ?)
    `).run(instanceId, 'node_completed', JSON.stringify({ nodeId, judgeDecision, checkpointId }), Date.now())
  }

  private async persistArtifacts(
    input: CreateNovelInput,
    instance: WorkflowInstance,
    nodeId: WorkflowNodeId,
    output: unknown,
  ): Promise<void> {
    const payload = this.asRecord(output)
    if (!payload) return
    const chapterWordCountRange = resolveChapterWordCountRange(input)

    if (nodeId === 'A') {
      this.artifactRepository.upsertOutline(
        input.projectId,
        payload,
        input.targetWordCount,
        input.chapterCount,
      )
      return
    }

    if (nodeId === 'C') {
      this.artifactRepository.replaceCharacters(input.projectId, payload)
      return
    }

    if (nodeId === 'D') {
      this.artifactRepository.replaceVolumes(input.projectId, payload)
      return
    }

    if (nodeId === 'E') {
      const volumeNumber = Math.max(1, instance.workflowContext.currentVolumeNumber - 1)
      this.artifactRepository.replaceChapters(input.projectId, volumeNumber, payload, chapterWordCountRange)
      return
    }

    if (nodeId === 'H') {
      const volumeNumber = Math.max(1, instance.workflowContext.currentVolumeNumber - 1)
      const chapterNumber = Math.max(1, instance.workflowContext.currentChapterNumber)
      const chapterId = this.getChapterId(input.projectId, volumeNumber, chapterNumber)
      this.artifactRepository.saveChapterContent(
        input.projectId,
        volumeNumber,
        chapterNumber,
        payload,
      )
      this.broadcaster.broadcastChapterComplete(input.projectId, {
        projectId: input.projectId,
        chapterId,
        volumeNumber,
        chapterNumber,
        agentType: 'ContentGenerationAgent',
        timestamp: Date.now(),
      })
    }
  }

  private async persistFailure(instance: WorkflowInstance, nodeId: WorkflowNodeId, input: Record<string, unknown>, agentResult: any, judgeDecision: JudgeDecision): Promise<void> {
    this.instanceRepository.createNodeRun(instance.id, {
      nodeId,
      attemptNo: await this.getNextAttemptNumber(instance.id, nodeId),
      agentName: getWorkflowNode(STANDARD_WORKFLOW_DEFINITION, nodeId).agentType,
      input,
      output: agentResult.output,
      judgeDecision,
      startedAt: Date.now(),
      completedAt: Date.now(),
      status: 'failed'
    })
    this.instanceRepository.updateInstance(instance.id, {
      lastJudgeDecision: judgeDecision,
      lastReason: judgeDecision.reason,
    })
  }

  private async persistFatal(instance: WorkflowInstance, nodeId: WorkflowNodeId, input: Record<string, unknown>, judgeDecision: JudgeDecision): Promise<void> {
    this.instanceRepository.createNodeRun(instance.id, {
      nodeId,
      attemptNo: await this.getNextAttemptNumber(instance.id, nodeId),
      agentName: getWorkflowNode(STANDARD_WORKFLOW_DEFINITION, nodeId).agentType,
      input,
      output: null,
      judgeDecision,
      startedAt: Date.now(),
      completedAt: Date.now(),
      status: 'paused'
    })
  }

  private broadcast(projectId: number, instance: WorkflowInstance, nodeId: WorkflowNodeId, status: WorkflowStatusPayload['status'], progress: number, reason?: string, checkpointId?: number | null, rollbackTarget?: WorkflowNodeId, validationIssues?: string[]): void {
    const payload: WorkflowStatusPayload = {
      projectId,
      instanceId: instance.id,
      nodeId,
      currentStep: this.calculateStep(nodeId),
      status,
      progress,
      reason,
      checkpointId: checkpointId ?? instance.currentCheckpointId,
      rollbackTarget,
      validationIssues,
      updatedAt: Date.now(),
    }

    this.broadcaster.broadcastStatus(projectId, payload)
    this.instanceRepository.db.prepare(`
      INSERT INTO workflow_events (instance_id, event_type, payload_json, created_at)
      VALUES (?, ?, ?, ?)
    `).run(instance.id, `workflow:${status}`, JSON.stringify(payload), Date.now())
  }

  private prepareNodeInput(nodeId: WorkflowNodeId, input: CreateNovelInput, instance: WorkflowInstance): Record<string, unknown> {
    const base: Record<string, unknown> = {
      projectId: input.projectId,
      userInput: input.userInput,
      genre: input.genre,
      targetWordCount: input.targetWordCount,
      chapterCount: input.chapterCount,
      chapterWordCountMin: input.chapterWordCountMin,
      chapterWordCountMax: input.chapterWordCountMax,
      outputDirectory: input.outputDirectory,
    }
    const chapterWordCountRange = resolveChapterWordCountRange(input)

    const outlineCheckpoint = this.instanceRepository.getLatestStableCheckpointForNode(instance.id, 'A')
    const characterCheckpoint = this.instanceRepository.getLatestStableCheckpointForNode(instance.id, 'C')
    const volumeCheckpoint = this.instanceRepository.getLatestStableCheckpointForNode(instance.id, 'D')
    const chapterCheckpoint = this.instanceRepository.getLatestStableCheckpointForNode(instance.id, 'E')
    const latestCheckpoint = this.instanceRepository.getLatestStableCheckpoint(instance.id)

    const outlineArtifact = this.asRecord(outlineCheckpoint?.artifact)
    const characterArtifact = this.asRecord(characterCheckpoint?.artifact)
    const volumeArtifact = this.asRecord(volumeCheckpoint?.artifact)
    const chapterArtifact = this.asRecord(chapterCheckpoint?.artifact)

    if (nodeId === 'C' || nodeId === 'D') {
      if (typeof outlineArtifact?.outline === 'string') {
        base.outline = outlineArtifact.outline
      }
      if (typeof outlineArtifact?.world_setting === 'string') {
        base.worldSetting = outlineArtifact.world_setting
      }
    }

    if (nodeId === 'E') {
      const volumeNumber = Math.max(1, instance.workflowContext.currentVolumeNumber - 1)
      const selectedVolume = this.getVolumeForNumber(volumeArtifact?.volumes, volumeNumber)
      base.volumeNumber = volumeNumber
      base.wordCount = selectedVolume?.word_count ?? Math.ceil(input.targetWordCount / Math.max(1, instance.workflowContext.totalVolumes))
      base.volumeOutline = selectedVolume ?? volumeArtifact?.volumes?.[0] ?? volumeArtifact ?? null
    }

    if (nodeId === 'E' || nodeId === 'F' || nodeId === 'G' || nodeId === 'H') {
      if (latestCheckpoint) {
        base.checkpoint = latestCheckpoint.artifact
        base.loopContext = latestCheckpoint.contextSnapshot
      }
    }

    if (nodeId === 'H') {
      const chapterNumber = Math.max(1, instance.workflowContext.currentChapterNumber)
      const selectedChapter = this.getChapterForNumber(chapterArtifact?.chapters, chapterNumber)
      const averageChapterTarget = clampChapterWordCount(
        Math.ceil(input.targetWordCount / Math.max(1, input.chapterCount)),
        chapterWordCountRange,
      )
      const requestedChapterTarget = typeof selectedChapter?.word_count === 'number'
        ? clampChapterWordCount(selectedChapter.word_count, chapterWordCountRange)
        : averageChapterTarget
      base.chapterOutline = this.formatChapterOutline(selectedChapter)
      base.targetWordCount = requestedChapterTarget
      base.chapterWordCountMin = chapterWordCountRange.min
      base.chapterWordCountMax = chapterWordCountRange.max
      base.characters = this.collectCharacters(characterArtifact)
      base.worldSetting = typeof outlineArtifact?.world_setting === 'string' ? outlineArtifact.world_setting : ''

      const previousChapterCheckpoint = this.instanceRepository.getLatestStableCheckpointForNode(instance.id, 'H')
      const previousChapterArtifact = this.asRecord(previousChapterCheckpoint?.artifact)
      if (typeof previousChapterArtifact?.chapter_text === 'string') {
        base.previousContext = previousChapterArtifact.chapter_text.slice(-1200)
      }
    }

    const revisionContext = instance.workflowContext.revisionContext
    if (revisionContext && this.shouldApplyRevisionContext(nodeId, instance, revisionContext)) {
      const revisionPrompt = this.formatRevisionPrompt(revisionContext)
      base.revisionContext = revisionContext
      base.userInput = `${String(base.userInput || '')}\n\n${revisionPrompt}`.trim()

      if (typeof base.outline === 'string') {
        base.outline = `${base.outline}\n\n${revisionPrompt}`
      }

      if (typeof base.worldSetting === 'string') {
        base.worldSetting = `${base.worldSetting}\n\n${revisionPrompt}`
      }

      if (typeof base.chapterOutline === 'string') {
        base.chapterOutline = `${base.chapterOutline}\n\n${revisionPrompt}`
      }

      if (typeof base.previousContext === 'string' && base.previousContext.trim().length > 0) {
        base.previousContext = `${base.previousContext}\n\n${revisionPrompt}`
      }
    }

    return base
  }

  private resolvePatchCheckpoint(instance: WorkflowInstance, patch: WorkflowPatch): WorkflowCheckpoint | null {
    if (typeof patch.targetCheckpointId === 'number') {
      return this.instanceRepository.getCheckpointById(instance.id, patch.targetCheckpointId)
    }

    return this.instanceRepository.getLatestStableCheckpointForNode(instance.id, patch.targetNodeId)
      ?? this.instanceRepository.getLatestStableCheckpoint(instance.id)
  }

  private createInputFromWorkflowContext(context: WorkflowRuntimeContext): CreateNovelInput {
    return {
      projectId: context.initialInput.projectId,
      userInput: context.initialInput.userInput,
      genre: context.initialInput.genre,
      targetWordCount: context.initialInput.targetWordCount,
      chapterCount: context.initialInput.chapterCount,
      chapterWordCountMin: context.initialInput.chapterWordCountMin,
      chapterWordCountMax: context.initialInput.chapterWordCountMax,
      outputDirectory: context.initialInput.outputDirectory,
    }
  }

  private restoreWorkflowContext(
    currentContext: WorkflowRuntimeContext,
    checkpoint: WorkflowCheckpoint,
    payload: Record<string, unknown> | null,
  ): WorkflowRuntimeContext {
    const nextContext: WorkflowRuntimeContext = {
      ...currentContext,
    }

    if (typeof checkpoint.contextSnapshot.volumeNumber === 'number') {
      nextContext.currentVolumeNumber = checkpoint.contextSnapshot.volumeNumber
    }

    if (typeof checkpoint.contextSnapshot.chapterNumber === 'number') {
      nextContext.currentChapterNumber = checkpoint.contextSnapshot.chapterNumber
    }

    if (typeof payload?.startVolumeNumber === 'number') {
      nextContext.currentVolumeNumber = Math.max(1, Number(payload.startVolumeNumber))
    }

    if (typeof payload?.startChapterNumber === 'number') {
      nextContext.currentChapterNumber = Math.max(1, Number(payload.startChapterNumber))
    }

    if (payload?.revisionContext && typeof payload.revisionContext === 'object') {
      nextContext.revisionContext = payload.revisionContext as WorkflowRevisionContext
    }

    return nextContext
  }

  private shouldApplyRevisionContext(
    nodeId: WorkflowNodeId,
    instance: WorkflowInstance,
    revisionContext: WorkflowRevisionContext,
  ): boolean {
    if (revisionContext.targetNodeId === 'A' || revisionContext.targetNodeId === 'B' || revisionContext.targetNodeId === 'C' || revisionContext.targetNodeId === 'D') {
      return true
    }

    if (!['E', 'F', 'G', 'H'].includes(nodeId)) {
      return true
    }

    const currentChapterNumber = instance.workflowContext.currentChapterNumber
    const affectedChapterNumbers = revisionContext.affectedChapterNumbers ?? []
    if (affectedChapterNumbers.length === 0) {
      return true
    }

    return affectedChapterNumbers.includes(currentChapterNumber)
      || (typeof revisionContext.startChapterNumber === 'number' && currentChapterNumber >= revisionContext.startChapterNumber)
  }

  private formatRevisionPrompt(revisionContext: WorkflowRevisionContext): string {
    const affectedChapters = revisionContext.affectedChapterNumbers?.length
      ? `受影响章节：第 ${revisionContext.affectedChapterNumbers.join('、')} 章。`
      : '请结合已有章节与设定判断受影响范围。'
    const affectedCharacters = revisionContext.affectedCharacterNames?.length
      ? `重点角色：${revisionContext.affectedCharacterNames.join('、')}。`
      : ''

    return [
      '【本轮修订要求】',
      revisionContext.summary,
      `用户原始请求：${revisionContext.userRequest}`,
      affectedChapters,
      affectedCharacters,
      '生成时必须优先遵循这轮修订要求，并保持前后设定与情节连贯。',
    ].filter(Boolean).join('\n')
  }

  private asRecord(value: unknown): Record<string, any> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, any>
      : null
  }

  private getVolumeForNumber(volumes: unknown, volumeNumber: number): Record<string, any> | null {
    if (!Array.isArray(volumes)) return null
    const exact = volumes.find((item) => this.asRecord(item)?.volume_number === volumeNumber)
    if (exact) return this.asRecord(exact)
    return this.asRecord(volumes[volumeNumber - 1])
  }

  private getChapterForNumber(chapters: unknown, chapterNumber: number): Record<string, any> | null {
    if (!Array.isArray(chapters)) return null
    const exact = chapters.find((item) => this.asRecord(item)?.chapter_number === chapterNumber)
    if (exact) return this.asRecord(exact)
    return this.asRecord(chapters[chapterNumber - 1])
  }

  private formatChapterOutline(chapter: Record<string, any> | null): string {
    if (!chapter) return '待补充章节纲要'

    const title = typeof chapter.title === 'string' ? chapter.title : '未命名章节'
    const summary = typeof chapter.summary === 'string' ? chapter.summary : '待补充摘要'
    const events = Array.isArray(chapter.key_events) ? chapter.key_events.join('；') : '待补充关键事件'
    const wordCount = typeof chapter.word_count === 'number' ? chapter.word_count : '待定'

    return `标题：${title}\n摘要：${summary}\n关键事件：${events}\n建议字数：${wordCount}`
  }

  private collectCharacters(characterArtifact: Record<string, any> | null): Array<Record<string, any>> {
    if (!characterArtifact) return []

    const mainCharacters = Array.isArray(characterArtifact.main_characters) ? characterArtifact.main_characters : []
    const supportingCharacters = Array.isArray(characterArtifact.supporting_characters) ? characterArtifact.supporting_characters : []
    return [...mainCharacters, ...supportingCharacters].filter((item) => item && typeof item === 'object') as Array<Record<string, any>>
  }

  private getChapterId(projectId: number, volumeNumber: number, chapterNumber: number): number | null {
    const row = this.instanceRepository.db.prepare(`
      SELECT c.id
      FROM chapters c
      JOIN volumes v ON v.id = c.volume_id
      WHERE v.project_id = ? AND v.volume_number = ? AND c.chapter_number = ?
      LIMIT 1
    `).get(projectId, volumeNumber, chapterNumber) as { id: number } | undefined

    return row?.id ?? null
  }

  private buildContextSnapshot(nodeId: WorkflowNodeId, _input: CreateNovelInput, instance: WorkflowInstance) {
    const context: { chapterNumber?: number; volumeNumber?: number; cycleName?: string } = {}
    if (nodeId === 'D') context.volumeNumber = 1
    if (nodeId === 'E' || nodeId === 'F' || nodeId === 'G' || nodeId === 'H') {
      context.volumeNumber = Math.max(1, instance.currentLoopStack.find((item) => item.loopId === 'volume_loop')?.iteration || 1)
      context.chapterNumber = Math.max(1, instance.currentLoopStack.find((item) => item.loopId === 'chapter_loop')?.iteration || 1)
    }
    return context
  }

  private advanceWorkflowContext(instance: WorkflowInstance, nodeId: WorkflowNodeId) {
    const next = { ...instance.workflowContext }

    if (nodeId === 'D') {
      next.currentVolumeNumber += 1
      next.currentChapterNumber = 1
    }

    if (nodeId === 'H') {
      next.totalChaptersGenerated += 1
      next.currentChapterNumber += 1
    }

    return next
  }

  private getNextNode(_definition: WorkflowDefinition, nodeId: WorkflowNodeId, context: WorkflowInstance['workflowContext']): WorkflowNodeId {
    if (nodeId === 'A') return 'B'
    if (nodeId === 'B') return 'C'
    if (nodeId === 'C') return 'D'
    if (nodeId === 'D') return 'E'
    if (nodeId === 'E') return 'F'
    if (nodeId === 'F') return 'G'
    if (nodeId === 'G') return 'H'
    if (context.totalChaptersGenerated >= context.totalChaptersTarget) {
      return 'H'
    }
    return context.currentChapterNumber > context.currentVolumeChapterTarget ? 'D' : 'E'
  }

  private isWorkflowCompleted(_definition: WorkflowDefinition, nodeId: WorkflowNodeId, context: WorkflowInstance['workflowContext']): boolean {
    return nodeId === 'H' && context.totalChaptersGenerated >= context.totalChaptersTarget
  }

  private calculateProgress(nodeId: WorkflowNodeId): number {
    const order: WorkflowNodeId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    const index = order.indexOf(nodeId)
    return Math.max(0, Math.min(100, Math.round(((index + 1) / order.length) * 100)))
  }

  private calculateStep(nodeId: WorkflowNodeId): number {
    const order: WorkflowNodeId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    const index = order.indexOf(nodeId)
    return index >= 0 ? index + 1 : 0
  }

  private createPassDecision(reason: string): JudgeDecision {
    return {
      decision: 'pass',
      reason,
    }
  }

  private mustGetInstanceByProjectId(projectId: number): WorkflowInstance {
    const instance = this.instanceRepository.getInstanceByProjectId(projectId)
    if (!instance) throw new Error(`Workflow instance not found for project ${projectId}`)
    return instance
  }

  private mustGetInstanceById(instanceId: number): WorkflowInstance {
    const instance = this.instanceRepository.getInstanceById(instanceId)
    if (!instance) throw new Error(`Workflow instance ${instanceId} not found`)
    return instance
  }

  private async getNextAttemptNumber(instanceId: number, nodeId: WorkflowNodeId): Promise<number> {
    const row = this.instanceRepository.db.prepare(`
      SELECT MAX(attempt_no) AS max_attempt FROM workflow_node_runs WHERE instance_id = ? AND node_id = ?
    `).get(instanceId, nodeId) as any
    return (row?.max_attempt || 0) + 1
  }
}
