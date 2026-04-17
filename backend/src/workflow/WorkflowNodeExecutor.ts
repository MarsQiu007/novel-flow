import type { CreateNovelInput } from '../models/Workflow.js'
import {
  type WorkflowInstance,
  type WorkflowNodeId,
  type WorkflowRevisionContext,
  STANDARD_WORKFLOW_DEFINITION,
  getWorkflowNode,
} from './runtime.js'
import { resolveChapterWordCountRange, clampChapterWordCount } from './chapterWordCount.js'
import { summarizePreviousChapterText, buildStructuredPreviousContext } from './chapterNormalization.js'
import { WorkflowContextBuilder } from './WorkflowContextBuilder.js'
import * as NodeHelpers from './WorkflowNodeHelpers.js'

/**
 * Mixin: Node execution logic.
 * Adds prepareNodeInput, extractChapterState, and all persist* methods.
 */
export class WorkflowNodeExecutor extends WorkflowContextBuilder {
  protected async extractChapterState(stepInput: Record<string, unknown>, output: unknown): Promise<Record<string, unknown> | null> {
    const payload = this.asRecord(output)
    const chapterText = typeof payload?.chapter_text === 'string' ? payload.chapter_text : null
    if (!chapterText) return null
    const extractionResult = await this.agentGateway.executeAgentType('ChapterStateExtractor', {
      projectId: stepInput.projectId, chapterId: stepInput.chapterId, volumeNumber: stepInput.volumeNumber,
      chapterNumber: stepInput.chapterNumber, chapterText, chapter_text: chapterText,
    })
    if (!extractionResult.success) return null
    return this.asRecord(extractionResult.output)
  }

  protected prepareNodeInput(nodeId: WorkflowNodeId, input: CreateNovelInput, instance: WorkflowInstance): Record<string, unknown> {
    const base: Record<string, unknown> = {
      projectId: input.projectId, userInput: input.userInput, genre: input.genre,
      targetWordCount: input.targetWordCount, chapterCount: input.chapterCount,
      chapterWordCountMin: input.chapterWordCountMin, chapterWordCountMax: input.chapterWordCountMax,
      outputDirectory: input.outputDirectory,
    }
    const chapterWordCountRange = resolveChapterWordCountRange(input)
    const context = this.contextManager.getConsistentContext(nodeId, instance.id)
    const { outlineCheckpoint, characterCheckpoint, volumeCheckpoint, chapterCheckpoint, latestCheckpoint } = context
    if (!context.versionConsistent && context.versionIssues.length > 0) {
      console.warn(`[WorkflowContextManager] 上下文版本不一致:`, context.versionIssues)
    }
    const outlineArtifact = this.asRecord(outlineCheckpoint?.artifact)
    const characterArtifact = this.asRecord(characterCheckpoint?.artifact)
    const volumeArtifact = this.asRecord(volumeCheckpoint?.artifact)
    const chapterArtifact = this.asRecord(chapterCheckpoint?.artifact)

    if (nodeId === 'C' || nodeId === 'D') {
      if (typeof outlineArtifact?.outline === 'string') base.outline = outlineArtifact.outline
      if (typeof outlineArtifact?.world_setting === 'string') base.worldSetting = outlineArtifact.world_setting
    }

    if (nodeId === 'E') {
      const volumeNumber = Math.max(1, instance.workflowContext.currentVolumeNumber)
      const selectedVolume = NodeHelpers.getVolumeForNumber(this.asRecord.bind(this), volumeArtifact?.volumes, volumeNumber)
      const remainingChapters = Math.max(1, instance.workflowContext.totalChaptersTarget - instance.workflowContext.totalChaptersGenerated)
      const plannedChapterTarget = Math.max(1, Math.min(instance.workflowContext.chaptersPerVolume, remainingChapters))
      base.volumeNumber = volumeNumber
      base.wordCount = selectedVolume?.word_count ?? Math.ceil(input.targetWordCount / Math.max(1, instance.workflowContext.totalVolumes))
      base.volumeOutline = selectedVolume ?? volumeArtifact?.volumes?.[0] ?? volumeArtifact ?? null
      base.chapterCount = plannedChapterTarget
      base.remainingChapterCount = remainingChapters
    }

    if (nodeId === 'E' || nodeId === 'F' || nodeId === 'G' || nodeId === 'H') {
      if (latestCheckpoint) { base.checkpoint = latestCheckpoint.artifact; base.loopContext = latestCheckpoint.contextSnapshot }
    }

    if (nodeId === 'H') {
      const volumeNumber = Math.max(1, instance.workflowContext.currentVolumeNumber)
      const chapterNumber = Math.max(1, instance.workflowContext.currentChapterNumber)
      const selectedChapter = NodeHelpers.getChapterForNumber(this.asRecord.bind(this), chapterArtifact?.chapters, chapterNumber)
      const averageChapterTarget = clampChapterWordCount(Math.ceil(input.targetWordCount / Math.max(1, input.chapterCount)), chapterWordCountRange)
      const requestedChapterTarget = typeof selectedChapter?.word_count === 'number' ? clampChapterWordCount(selectedChapter.word_count, chapterWordCountRange) : averageChapterTarget
      const recentOpeningExamples = NodeHelpers.getRecentChapterOpenings(this.instanceRepository.db, NodeHelpers.extractChapterOpening, input.projectId, volumeNumber, chapterNumber)
      base.chapterOutline = NodeHelpers.formatChapterOutline(this.resolveOpeningStyleFallback.bind(this), selectedChapter)
      base.targetWordCount = requestedChapterTarget
      base.chapterWordCountMin = chapterWordCountRange.min
      base.chapterWordCountMax = chapterWordCountRange.max
      base.openingStyle = typeof selectedChapter?.opening_style === 'string' ? selectedChapter.opening_style : this.resolveOpeningStyleFallback(chapterNumber)
      base.recentOpenings = recentOpeningExamples
      base.characters = NodeHelpers.collectCharacters(characterArtifact)
      base.worldSetting = typeof outlineArtifact?.world_setting === 'string' ? outlineArtifact.world_setting : ''
      base.volumeNumber = volumeNumber
      base.chapterNumber = chapterNumber
      const previousChapterCheckpoint = this.instanceRepository.getLatestStableCheckpointForNode(instance.id, 'H')
      const previousChapterArtifact = this.asRecord(previousChapterCheckpoint?.artifact)
      
      // Build structured previous context (JSON format)
      if (typeof previousChapterArtifact?.chapter_text === 'string') {
        const chapterState = previousChapterArtifact.chapter_state && typeof previousChapterArtifact.chapter_state === 'object'
          ? previousChapterArtifact.chapter_state
          : null
        base.previousContext = buildStructuredPreviousContext(previousChapterArtifact.chapter_text, chapterState)
      }
      
      // Keep backward compatibility: also provide text summary
      if (typeof previousChapterArtifact?.chapter_text === 'string') {
        base.previousContextText = summarizePreviousChapterText(previousChapterArtifact.chapter_text)
      }
      
      // Keep chapter state for direct access
      if (previousChapterArtifact?.chapter_state && typeof previousChapterArtifact.chapter_state === 'object') {
        base.previousChapterState = previousChapterArtifact.chapter_state
      }
    }

    const revisionContext = instance.workflowContext.revisionContext
    if (revisionContext && NodeHelpers.shouldApplyRevisionContext(nodeId, instance, revisionContext)) {
      const revisionPrompt = NodeHelpers.formatRevisionPrompt(revisionContext)
      base.revisionContext = revisionContext
      base.userInput = `${String(base.userInput || '')}\n\n${revisionPrompt}`.trim()
      if (typeof base.outline === 'string') base.outline = `${base.outline}\n\n${revisionPrompt}`
      if (typeof base.worldSetting === 'string') base.worldSetting = `${base.worldSetting}\n\n${revisionPrompt}`
      if (typeof base.chapterOutline === 'string') base.chapterOutline = `${base.chapterOutline}\n\n${revisionPrompt}`
      // Handle both structured (object) and legacy (string) previousContext
      if (typeof base.previousContext === 'string' && base.previousContext.trim().length > 0) {
        base.previousContext = `${base.previousContext}\n\n${revisionPrompt}`
      } else if (base.previousContext && typeof base.previousContext === 'object') {
        // For structured context, add revision note to summary field
        const structuredContext = base.previousContext as Record<string, any>
        if (structuredContext.summary && structuredContext.summary !== '无') {
          structuredContext.summary = `${structuredContext.summary}\n\n${revisionPrompt}`
        }
        base.previousContext = structuredContext
      }
    }
    return base
  }

  protected async persistRun(instance: WorkflowInstance, nodeId: WorkflowNodeId, input: Record<string, unknown>, output: unknown, judgeDecision: { decision: string; reason: string; issues?: string[]; rollbackTarget?: WorkflowNodeId; revisionNotes?: string }): Promise<void> {
    const now = Date.now()
    this.instanceRepository.createNodeRun(instance.id, { nodeId, attemptNo: await this.getNextAttemptNumber(instance.id, nodeId), agentName: getWorkflowNode(STANDARD_WORKFLOW_DEFINITION, nodeId).agentType, input, output, judgeDecision, startedAt: now, completedAt: now, status: 'completed' })
    this.instanceRepository.updateInstance(instance.id, { lastJudgeDecision: judgeDecision, lastReason: judgeDecision.reason })
  }

  protected async persistFailure(instance: WorkflowInstance, nodeId: WorkflowNodeId, input: Record<string, unknown>, agentResult: any, judgeDecision: { decision: string; reason: string; issues?: string[]; rollbackTarget?: WorkflowNodeId; revisionNotes?: string }): Promise<void> {
    this.instanceRepository.createNodeRun(instance.id, { nodeId, attemptNo: await this.getNextAttemptNumber(instance.id, nodeId), agentName: getWorkflowNode(STANDARD_WORKFLOW_DEFINITION, nodeId).agentType, input, output: agentResult.output, judgeDecision, startedAt: Date.now(), completedAt: Date.now(), status: 'failed' })
    this.instanceRepository.updateInstance(instance.id, { lastJudgeDecision: judgeDecision, lastReason: judgeDecision.reason })
  }

  protected async persistFatal(instance: WorkflowInstance, nodeId: WorkflowNodeId, input: Record<string, unknown>, judgeDecision: { decision: string; reason: string; issues?: string[]; rollbackTarget?: WorkflowNodeId; revisionNotes?: string }): Promise<void> {
    this.instanceRepository.createNodeRun(instance.id, { nodeId, attemptNo: await this.getNextAttemptNumber(instance.id, nodeId), agentName: getWorkflowNode(STANDARD_WORKFLOW_DEFINITION, nodeId).agentType, input, output: null, judgeDecision, startedAt: Date.now(), completedAt: Date.now(), status: 'paused' })
  }

  protected async persistArtifacts(input: CreateNovelInput, instance: WorkflowInstance, nodeId: WorkflowNodeId, output: unknown): Promise<void> {
    const payload = this.asRecord(output)
    if (!payload) return
    const chapterWordCountRange = resolveChapterWordCountRange(input)
    if (nodeId === 'A') { this.artifactRepository.upsertOutline(input.projectId, payload, input.targetWordCount, input.chapterCount); return }
    if (nodeId === 'C') { this.artifactRepository.replaceCharacters(input.projectId, payload); return }
    if (nodeId === 'D') { this.artifactRepository.replaceVolumes(input.projectId, payload); return }
    if (nodeId === 'E') { this.artifactRepository.replaceChapters(input.projectId, Math.max(1, instance.workflowContext.currentVolumeNumber), payload, chapterWordCountRange); return }
    if (nodeId === 'H') {
      const volumeNumber = Math.max(1, instance.workflowContext.currentVolumeNumber)
      const chapterNumber = Math.max(1, instance.workflowContext.currentChapterNumber)
      const chapterId = NodeHelpers.getChapterId(this.instanceRepository.db, input.projectId, volumeNumber, chapterNumber)
      this.artifactRepository.saveChapterContent(input.projectId, volumeNumber, chapterNumber, payload)
      this.artifactRepository.saveChapterState(input.projectId, volumeNumber, chapterNumber, payload)
      this.broadcaster.broadcastChapterComplete(input.projectId, { projectId: input.projectId, chapterId, volumeNumber, chapterNumber, agentType: 'ContentGenerationAgent', timestamp: Date.now() })
    }
  }

  protected async persistCompletion(instanceId: number, nodeId: WorkflowNodeId, judgeDecision: { decision: string; reason: string; issues?: string[]; rollbackTarget?: WorkflowNodeId; revisionNotes?: string }, checkpointId: number): Promise<void> {
    this.instanceRepository.db.prepare(`INSERT INTO workflow_events (instance_id, event_type, payload_json, created_at) VALUES (?, ?, ?, ?)`).run(instanceId, 'node_completed', JSON.stringify({ nodeId, judgeDecision, checkpointId }), Date.now())
  }

  // Re-export helpers for test access
  protected getChapterId(projectId: number, volumeNumber: number, chapterNumber: number): number | null {
    return NodeHelpers.getChapterId(this.instanceRepository.db, projectId, volumeNumber, chapterNumber)
  }
  protected getVolumeForNumber(volumes: unknown, volumeNumber: number): Record<string, any> | null {
    return NodeHelpers.getVolumeForNumber(this.asRecord.bind(this), volumes, volumeNumber)
  }
  protected getChapterForNumber(chapters: unknown, chapterNumber: number): Record<string, any> | null {
    return NodeHelpers.getChapterForNumber(this.asRecord.bind(this), chapters, chapterNumber)
  }
  protected formatChapterOutline(chapter: Record<string, any> | null): string {
    return NodeHelpers.formatChapterOutline(this.resolveOpeningStyleFallback.bind(this), chapter)
  }
  protected shouldApplyRevisionContext(nodeId: WorkflowNodeId, instance: WorkflowInstance, revisionContext: WorkflowRevisionContext): boolean {
    return NodeHelpers.shouldApplyRevisionContext(nodeId, instance, revisionContext)
  }
  protected formatRevisionPrompt(revisionContext: WorkflowRevisionContext): string {
    return NodeHelpers.formatRevisionPrompt(revisionContext)
  }
  protected collectCharacters(characterArtifact: Record<string, any> | null): Array<Record<string, any>> {
    return NodeHelpers.collectCharacters(characterArtifact)
  }
  protected getRecentChapterOpenings(projectId: number, volumeNumber: number, chapterNumber: number): string[] {
    return NodeHelpers.getRecentChapterOpenings(this.instanceRepository.db, NodeHelpers.extractChapterOpening, projectId, volumeNumber, chapterNumber)
  }
  protected extractChapterOpening(text: string): string {
    return NodeHelpers.extractChapterOpening(text)
  }
  protected resolveOpeningStyleFallback(chapterNumber: number): string {
    return NodeHelpers.resolveOpeningStyleFallback(chapterNumber)
  }
}
