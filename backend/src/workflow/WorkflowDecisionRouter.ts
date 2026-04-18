import type { CreateNovelInput } from '../models/Workflow.js'
import {
  type WorkflowInstance,
  type WorkflowNodeId,
  type JudgeDecision,
  type WorkflowDefinition,
  type WorkflowStatusPayload,
  getWorkflowNode,
  STANDARD_WORKFLOW_DEFINITION,
} from './runtime.js'
import { WorkflowNodeExecutor } from './WorkflowNodeExecutor.js'
import { WorkflowOrchestratorBase } from './WorkflowOrchestratorCore.js'

/**
 * Mixin: Decision routing and evaluation.
 * Adds routeDecision, evaluateNodeDecision, evaluateChapterWordCountDecision,
 * evaluateChapterSimilarityDecision, and broadcast.
 */
export class WorkflowDecisionRouter extends WorkflowNodeExecutor {

  protected broadcast(projectId: number, instance: WorkflowInstance, nodeId: WorkflowNodeId, status: WorkflowStatusPayload['status'], progress: number, reason?: string, checkpointId?: number | null, rollbackTarget?: WorkflowNodeId, validationIssues?: string[]): void {
    const payload: WorkflowStatusPayload = {
      projectId,
      instanceId: instance.id,
      nodeId,
      currentStep: this.calculateStep(nodeId),
      status,
      progress,
      currentVolumeNumber: instance.workflowContext.currentVolumeNumber,
      currentChapterNumber: instance.workflowContext.currentChapterNumber,
      currentVolumeChapterTarget: instance.workflowContext.currentVolumeChapterTarget,
      totalVolumes: instance.workflowContext.totalVolumes,
      totalChaptersGenerated: instance.workflowContext.totalChaptersGenerated,
      totalChaptersTarget: instance.workflowContext.totalChaptersTarget,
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

  protected async routeDecision(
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
      let finalOutput = output
      if (currentNodeId === 'D') {
        finalOutput = this.normalizeVolumePlanOutput(output, input)
      }
      if (currentNodeId === 'H') {
        const extractedState = await this.extractChapterState(stepInput, output)
        if (extractedState) {
          const outputRecord = this.asRecord(output) ?? {}
          finalOutput = {
            ...outputRecord,
            chapter_state: extractedState.chapter_state ?? extractedState.chapterState ?? extractedState,
          }
        }
      }

      await this.persistArtifacts(input, instance, currentNodeId, finalOutput)

      const checkpoint = this.instanceRepository.createCheckpoint(instance.id, {
        nodeId: currentNodeId,
        stable: true,
        artifact: finalOutput,
        inputSnapshot: stepInput,
        contextSnapshot: this.buildContextSnapshot(currentNodeId, input, instance),
        createdAt: Date.now()
      })

      const nextContext = this.advanceWorkflowContext(instance, currentNodeId, finalOutput)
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

      // 清理重试计数器
      this.retryCountMap.delete(`${instance.id}:${currentNodeId}`)

      if (updatedStatus === 'running') {
        await this.runInstance(instance.id, input, definition)
      }
      return
    }

    if (judgeDecision.decision === 'retry') {
      const key = `${instance.id}:${currentNodeId}`
      const currentCount = this.retryCountMap.get(key) || 0

      if (currentCount >= this.MAX_RETRY_COUNT) {
        this.retryCountMap.delete(key)
        this.instanceRepository.updateInstance(instance.id, {
          status: 'paused',
          lastJudgeDecision: judgeDecision,
          lastReason: '超过最大重试次数，请手动干预',
        })
        this.instanceRepository.updateProjectStatus(input.projectId, 'paused')
        await attemptRun('paused', '超过最大重试次数，请手动干预')
        return
      }

      this.retryCountMap.set(key, currentCount + 1)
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

      // 清理重试计数器
      this.retryCountMap.delete(`${instance.id}:${currentNodeId}`)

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

  protected evaluateNodeDecision(
    instance: WorkflowInstance,
    nodeId: WorkflowNodeId,
    output: unknown,
    allowedRollbackTargets: WorkflowNodeId[],
  ): JudgeDecision {
    const baseDecision = this.judgeGateway.evaluate(nodeId, output, allowedRollbackTargets)
    if (nodeId !== 'H') {
      return baseDecision
    }

    const retryDecisions = [
      this.evaluateChapterWordCountDecision(instance.workflowContext, output),
      this.evaluateChapterSimilarityDecision(instance.projectId, instance.workflowContext, output),
    ].filter((decision): decision is JudgeDecision => decision !== null)

    if (retryDecisions.length === 0) {
      return baseDecision
    }

    const [firstRetryDecision, ...remainingRetryDecisions] = retryDecisions
    const mergedRetryDecision = remainingRetryDecisions.reduce<JudgeDecision>((acc, decision) => ({
      decision: 'retry',
      reason: [acc.reason, decision.reason].filter(Boolean).join('；'),
      issues: [...(acc.issues ?? []), ...(decision.issues ?? [])],
      revisionNotes: [acc.revisionNotes, decision.revisionNotes].filter(Boolean).join(' '),
    }), firstRetryDecision)

    if (baseDecision.decision === 'pass') {
      return mergedRetryDecision
    }

    return {
      ...baseDecision,
      issues: [...(baseDecision.issues ?? []), ...(mergedRetryDecision.issues ?? [])],
      reason: `${baseDecision.reason}；${mergedRetryDecision.reason}`,
    }
  }

  protected evaluateChapterWordCountDecision(
    workflowContext: { initialInput: { chapterWordCountMin: number; chapterWordCountMax: number } },
    output: unknown,
  ): JudgeDecision | null {
    const payload = this.asRecord(output)
    const text = typeof payload?.chapter_text === 'string' ? payload.chapter_text : ''
    const generatedWordCount = Number(payload?.word_count || payload?.wordCount || this.countGeneratedWords(text))
    const minWordCount = workflowContext.initialInput.chapterWordCountMin
    const maxWordCount = workflowContext.initialInput.chapterWordCountMax

    if (!Number.isFinite(generatedWordCount) || generatedWordCount <= 0) {
      return {
        decision: 'retry',
        reason: '正文未生成有效字数，需要重新生成',
        issues: ['chapter_word_count_missing'],
        revisionNotes: '请输出完整正文，并确保正文内容不是空文本。',
      }
    }

    if (typeof minWordCount === 'number' && generatedWordCount < minWordCount - WorkflowOrchestratorBase.CHAPTER_WORD_COUNT_TOLERANCE) {
      return {
        decision: 'retry',
        reason: `正文长度不足（${generatedWordCount}/${minWordCount}）`,
        issues: [`chapter_word_count_too_short:${generatedWordCount}`],
        revisionNotes: `请扩展场景、冲突推进和结果展开，至少达到 ${minWordCount} 字。`,
      }
    }

    if (typeof maxWordCount === 'number' && generatedWordCount > maxWordCount + WorkflowOrchestratorBase.CHAPTER_WORD_COUNT_TOLERANCE) {
      return {
        decision: 'retry',
        reason: `正文长度超出上限（${generatedWordCount}/${maxWordCount}）`,
        issues: [`chapter_word_count_too_long:${generatedWordCount}`],
        revisionNotes: `请压缩冗余描写，确保正文不超过 ${maxWordCount} 字。`,
      }
    }

    return null
  }

  // Forward declarations for cross-module method calls
  protected declare extractChapterState: (stepInput: Record<string, unknown>, output: unknown) => Promise<Record<string, unknown> | null>
  protected declare normalizeVolumePlanOutput: (output: unknown, input: CreateNovelInput) => unknown
  protected declare buildContextSnapshot: (nodeId: WorkflowNodeId, input: CreateNovelInput, instance: WorkflowInstance) => { chapterNumber?: number; volumeNumber?: number; cycleName?: string }
  protected declare advanceWorkflowContext: (instance: { workflowContext: any }, nodeId: WorkflowNodeId, output?: unknown) => any
  protected declare getNextNode: (definition: WorkflowDefinition, nodeId: WorkflowNodeId, context: any) => WorkflowNodeId
  protected declare isWorkflowCompleted: (definition: WorkflowDefinition, nodeId: WorkflowNodeId, context: any) => boolean
  protected declare persistArtifacts: (input: CreateNovelInput, instance: WorkflowInstance, nodeId: WorkflowNodeId, output: unknown) => Promise<void>
  protected declare persistCompletion: (instanceId: number, nodeId: WorkflowNodeId, judgeDecision: JudgeDecision, checkpointId: number) => Promise<void>
  protected declare runInstance: (instanceId: number, input: CreateNovelInput, definition: WorkflowDefinition) => Promise<void>
  protected declare extractChapterOpening: (text: string) => string
  protected declare countGeneratedWords: (text: string) => number
  protected declare buildGoalCardText: (summary: string | null, keyEventsJson: string | null) => string
  protected declare calculateStep: (nodeId: WorkflowNodeId) => number
  protected declare calculateProgress: (nodeId: WorkflowNodeId) => number
}
