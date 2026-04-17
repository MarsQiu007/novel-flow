import type { CreateNovelInput } from '../models/Workflow.js'
import {
  type WorkflowInstance,
  type WorkflowNodeId,
  type WorkflowCheckpoint,
  type WorkflowRevisionContext,
  type WorkflowRuntimeContext,
  type JudgeDecision,
} from './runtime.js'
import { WorkflowOrchestratorBase } from './WorkflowOrchestratorCore.js'
import * as NodeHelpers from './WorkflowNodeHelpers.js'

/**
 * Mixin: Context building and management.
 * Adds restoreWorkflowContext, advanceWorkflowContext, buildContextSnapshot,
 * createInputFromWorkflowContext, resolvePatchCheckpoint, and related helpers.
 */
export class WorkflowContextBuilder extends WorkflowOrchestratorBase {
  protected resolvePatchCheckpoint(instance: WorkflowInstance, patch: { targetCheckpointId?: number; targetNodeId: WorkflowNodeId }): WorkflowCheckpoint | null {
    if (typeof patch.targetCheckpointId === 'number') {
      return this.instanceRepository.getCheckpointById(instance.id, patch.targetCheckpointId)
    }

    return this.instanceRepository.getLatestStableCheckpointForNode(instance.id, patch.targetNodeId)
      ?? this.instanceRepository.getLatestStableCheckpoint(instance.id)
  }

  protected createInputFromWorkflowContext(context: WorkflowRuntimeContext): CreateNovelInput {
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

  protected restoreWorkflowContext(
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

  protected buildContextSnapshot(nodeId: WorkflowNodeId, _input: CreateNovelInput, instance: WorkflowInstance) {
    const context: { chapterNumber?: number; volumeNumber?: number; cycleName?: string } = {}
    if (nodeId === 'D') {
      context.volumeNumber = Math.max(1, instance.workflowContext.currentVolumeNumber)
      context.chapterNumber = 1
      context.cycleName = 'volume'
    }
    if (nodeId === 'E' || nodeId === 'F' || nodeId === 'G' || nodeId === 'H') {
      context.volumeNumber = Math.max(1, instance.workflowContext.currentVolumeNumber)
      context.chapterNumber = Math.max(1, instance.workflowContext.currentChapterNumber)
      context.cycleName = 'chapter'
    }
    return context
  }

  protected advanceWorkflowContext(instance: { workflowContext: WorkflowRuntimeContext }, nodeId: WorkflowNodeId, output?: unknown) {
    const next = { ...instance.workflowContext }
    const payload = this.asRecord(output)

    if (nodeId === 'D') {
      const plannedVolumes = Number(payload?.volume_count || (Array.isArray(payload?.volumes) ? payload.volumes.length : 0))
      if (Number.isFinite(plannedVolumes) && plannedVolumes > 0) {
        next.totalVolumes = plannedVolumes
        next.chaptersPerVolume = Math.max(1, Math.ceil(next.totalChaptersTarget / plannedVolumes))
        next.currentVolumeNumber = Math.min(next.currentVolumeNumber, plannedVolumes)
      }
      next.currentChapterNumber = 1
      next.currentVolumeChapterTarget = Math.max(1, next.chaptersPerVolume)
    }

    if (nodeId === 'E') {
      const chapterCount = Number(payload?.chapter_count || (Array.isArray(payload?.chapters) ? payload.chapters.length : 0))
      if (Number.isFinite(chapterCount) && chapterCount > 0) {
        next.currentVolumeChapterTarget = chapterCount
      }
    }

    if (nodeId === 'H') {
      next.totalChaptersGenerated += 1
      const volumeTarget = Math.max(1, next.currentVolumeChapterTarget)
      const hasMoreChapters = next.totalChaptersGenerated < next.totalChaptersTarget
      const finishedCurrentVolume = next.currentChapterNumber >= volumeTarget

      if (finishedCurrentVolume && hasMoreChapters) {
        if (next.currentVolumeNumber < next.totalVolumes) {
          next.currentVolumeNumber = Math.min(Math.max(1, next.totalVolumes), next.currentVolumeNumber + 1)
          next.currentChapterNumber = 1
          next.currentVolumeChapterTarget = Math.max(1, next.chaptersPerVolume)
        } else {
          next.currentChapterNumber += 1
          next.currentVolumeChapterTarget = Math.max(
            next.currentVolumeChapterTarget,
            next.chaptersPerVolume,
            next.currentChapterNumber,
          )
        }
      } else if (hasMoreChapters) {
        next.currentChapterNumber += 1
      }
    }

    return next
  }

  protected resolveInitialVolumeCount(targetWordCount: number, chapterCount: number): number {
    const heuristicVolumeCount = Math.max(1, Math.ceil(targetWordCount / 300000))
    const chapterBoundedVolumeCount = Math.max(1, Math.floor(chapterCount / WorkflowOrchestratorBase.MIN_CHAPTERS_PER_VOLUME))
    return Math.min(heuristicVolumeCount, chapterBoundedVolumeCount || 1)
  }

  protected normalizeVolumePlanOutput(output: unknown, input: CreateNovelInput): unknown {
    const payload = this.asRecord(output)
    if (!payload) {
      return output
    }

    const allowedVolumeCount = this.resolveInitialVolumeCount(input.targetWordCount, input.chapterCount)
    const rawVolumes = Array.isArray(payload.volumes) ? payload.volumes : []
    const normalizedVolumes = (rawVolumes.length > 0 ? rawVolumes : [payload])
      .slice(0, allowedVolumeCount)
      .map((item, index) => {
        const record = this.asRecord(item) ?? {}
        return {
          ...record,
          volume_number: index + 1,
          title: record.title || record.name || `第${index + 1}卷`,
        }
      })

    return {
      ...payload,
      volume_count: normalizedVolumes.length,
      volumes: normalizedVolumes,
      total_word_count: input.targetWordCount,
    }
  }

  protected countGeneratedWords(text: string): number {
    const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length
    const englishWords = (text.match(/[a-zA-Z]+/g) || []).length
    return chineseChars + englishWords
  }

  protected buildGoalCardText(summary: string | null, keyEventsJson: string | null): string {
    const normalizedSummary = typeof summary === 'string' ? summary.trim() : ''
    const keyEvents = this.parseKeyEventsJson(keyEventsJson)

    return [
      normalizedSummary ? `摘要：${normalizedSummary}` : '',
      keyEvents.length > 0 ? `关键事件：${keyEvents.join('；')}` : '',
    ].filter(Boolean).join('\n')
  }

  protected parseKeyEventsJson(raw: string | null): string[] {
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

  protected evaluateChapterSimilarityDecision(
    projectId: number,
    workflowContext: { currentVolumeNumber: number; currentChapterNumber: number },
    output: unknown,
  ): JudgeDecision | null {
    return NodeHelpers.evaluateChapterSimilarityDecision(
      this.instanceRepository.db,
      this.asRecord.bind(this),
      NodeHelpers.extractChapterOpening,
      this.buildGoalCardText.bind(this),
      projectId,
      workflowContext,
      output,
    )
  }
}
