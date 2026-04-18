import type { Database } from 'bun:sqlite'
import type { Server } from 'socket.io'
import type { CreateNovelInput } from '../models/Workflow.js'
import { WorkflowBroadcaster } from './WorkflowBroadcaster.js'
import { AgentGateway } from './AgentGateway.js'
import { JudgeGateway } from './JudgeGateway.js'
import { WorkflowDefinitionRepository } from './WorkflowDefinitionRepository.js'
import { WorkflowInstanceRepository } from './WorkflowInstanceRepository.js'
import { WorkflowArtifactRepository } from './WorkflowArtifactRepository.js'
import { WorkflowContextManager } from './WorkflowContextManager.js'
import {
  type WorkflowInstance,
} from './runtime.js'

/**
 * Base class for WorkflowOrchestrator.
 * Contains constructor, properties, and shared utility methods.
 */
export class WorkflowOrchestratorBase {
  static readonly MIN_CHAPTERS_PER_VOLUME = 3
  /**
   * 最大重试次数，超过此次数后工作流将暂停等待手动干预
   */
  protected readonly MAX_RETRY_COUNT = 5
  /**
   * 记录每个节点的重试次数，key 格式: `${instanceId}:${nodeId}`
   */
  protected readonly retryCountMap = new Map<string, number>()
  /**
   * 章节正文相似度阈值
   * 基于 JPlag/Turnitin 实践值，0.15 表示允许 15% 的相似度
   * 低于 0.10 过于严格，高于 0.20 过于宽松
   */
  static readonly CHAPTER_TEXT_SIMILARITY_THRESHOLD = 0.15
  static readonly CHAPTER_GOAL_CARD_SIMILARITY_THRESHOLD = 0.72
  static readonly CHAPTER_OPENING_SIMILARITY_THRESHOLD = 0.4
  static readonly CHAPTER_WORD_COUNT_TOLERANCE = 0
  static readonly RECENT_CHAPTER_SIMILARITY_LIMIT = 3

  private static readonly runningProjectIds = new Set<number>()

  protected readonly broadcaster: WorkflowBroadcaster
  protected readonly agentGateway: AgentGateway
  protected readonly judgeGateway: JudgeGateway
  protected readonly definitionRepository: WorkflowDefinitionRepository
  protected readonly instanceRepository: WorkflowInstanceRepository
  protected readonly artifactRepository: WorkflowArtifactRepository
  protected readonly contextManager: WorkflowContextManager

  constructor(db: Database, io: Server) {
    this.broadcaster = new WorkflowBroadcaster(io)
    this.agentGateway = new AgentGateway(db)
    this.judgeGateway = new JudgeGateway()
    this.definitionRepository = new WorkflowDefinitionRepository(db)
    this.instanceRepository = new WorkflowInstanceRepository(db)
    this.artifactRepository = new WorkflowArtifactRepository(db)
    this.contextManager = new WorkflowContextManager(db)
  }

  protected static getRunningProjectIds(): Set<number> {
    return WorkflowOrchestratorBase.runningProjectIds
  }

  protected static hasRunningProject(projectId: number): boolean {
    return WorkflowOrchestratorBase.runningProjectIds.has(projectId)
  }

  protected static addRunningProject(projectId: number): void {
    WorkflowOrchestratorBase.runningProjectIds.add(projectId)
  }

  protected static removeRunningProject(projectId: number): void {
    WorkflowOrchestratorBase.runningProjectIds.delete(projectId)
  }

  protected asRecord(value: unknown): Record<string, any> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, any>
      : null
  }

  protected mustGetInstanceByProjectId(projectId: number): WorkflowInstance {
    const instance = this.instanceRepository.getInstanceByProjectId(projectId)
    if (!instance) throw new Error(`Workflow instance not found for project ${projectId}`)
    return instance
  }

  protected mustGetInstanceById(instanceId: number): WorkflowInstance {
    const instance = this.instanceRepository.getInstanceById(instanceId)
    if (!instance) throw new Error(`Workflow instance ${instanceId} not found`)
    return instance
  }

  protected async getNextAttemptNumber(instanceId: number, nodeId: string): Promise<number> {
    const row = this.instanceRepository.db.prepare(`
      SELECT MAX(attempt_no) AS max_attempt FROM workflow_node_runs WHERE instance_id = ? AND node_id = ?
    `).get(instanceId, nodeId) as any
    return (row?.max_attempt || 0) + 1
  }

  protected createPassDecision(reason: string) {
    return {
      decision: 'pass' as const,
      reason,
    }
  }
}
