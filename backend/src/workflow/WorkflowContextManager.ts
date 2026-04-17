import type { Database } from 'bun:sqlite'
import type { WorkflowCheckpoint, WorkflowNodeId, WorkflowInstance } from './runtime.js'

export type ConsistentContext = {
  outlineCheckpoint: WorkflowCheckpoint | null
  characterCheckpoint: WorkflowCheckpoint | null
  volumeCheckpoint: WorkflowCheckpoint | null
  chapterCheckpoint: WorkflowCheckpoint | null
  latestCheckpoint: WorkflowCheckpoint | null
  versionConsistent: boolean
  versionIssues: string[]
}

export type VersionValidationResult = {
  consistent: boolean
  issues: string[]
}

export class WorkflowContextManager {
  private static readonly CHECKPOINT_DEPENDENCIES: Record<WorkflowNodeId, WorkflowNodeId[]> = {
    'A': [],
    'B': ['A'],
    'C': ['A'],
    'D': ['A', 'B', 'C'],
    'E': ['A', 'C', 'D'],
    'F': ['A', 'C', 'D', 'E'],
    'G': ['A', 'C', 'D', 'E'],
    'H': ['A', 'C', 'D', 'E'],
  }

  constructor(private readonly db: Database) {}

  getConsistentContext(nodeId: WorkflowNodeId, instanceId: number): ConsistentContext {
    const outlineCheckpoint = this.getLatestStableCheckpointForNode(instanceId, 'A')
    const characterCheckpoint = this.getLatestStableCheckpointForNode(instanceId, 'C')
    const volumeCheckpoint = this.getLatestStableCheckpointForNode(instanceId, 'D')
    const chapterCheckpoint = this.getLatestStableCheckpointForNode(instanceId, 'E')
    const latestCheckpoint = this.getLatestStableCheckpoint(instanceId)

    const relevantCheckpoints = this.collectRelevantCheckpoints(nodeId, {
      outlineCheckpoint,
      characterCheckpoint,
      volumeCheckpoint,
      chapterCheckpoint,
      latestCheckpoint,
    })

    const versionValidation = this.validateContextVersion(relevantCheckpoints)

    return {
      outlineCheckpoint,
      characterCheckpoint,
      volumeCheckpoint,
      chapterCheckpoint,
      latestCheckpoint,
      versionConsistent: versionValidation.consistent,
      versionIssues: versionValidation.issues,
    }
  }

  validateContextVersion(checkpoints: WorkflowCheckpoint[]): VersionValidationResult {
    if (checkpoints.length <= 1) {
      return { consistent: true, issues: [] }
    }

    const issues: string[] = []
    const checkpointIds = checkpoints.map(cp => cp.id)
    const maxId = Math.max(...checkpointIds)
    const minId = Math.min(...checkpointIds)

    if (maxId - minId > 10) {
      issues.push(
        `检查点版本跨度过大（ID 范围: ${minId}-${maxId}），可能存在上下文不一致`,
      )
    }

    const createdAts = checkpoints.map(cp => cp.createdAt)
    const maxTime = Math.max(...createdAts)
    const minTime = Math.min(...createdAts)
    const timeSpanMs = maxTime - minTime

    if (timeSpanMs > 30 * 60 * 1000) {
      issues.push(
        `检查点时间跨度过大（${Math.round(timeSpanMs / 60000)} 分钟），建议重新同步上下文`,
      )
    }

    const nodeVersions = new Map<WorkflowNodeId, number>()
    for (const cp of checkpoints) {
      const existing = nodeVersions.get(cp.nodeId)
      if (existing !== undefined && existing !== cp.id) {
        issues.push(
          `节点 ${cp.nodeId} 存在多个检查点版本（ID: ${existing} vs ${cp.id}）`,
        )
      }
      nodeVersions.set(cp.nodeId, cp.id)
    }

    return {
      consistent: issues.length === 0,
      issues,
    }
  }

  private collectRelevantCheckpoints(
    nodeId: WorkflowNodeId,
    allCheckpoints: Omit<ConsistentContext, 'versionConsistent' | 'versionIssues'>,
  ): WorkflowCheckpoint[] {
    const dependencies = WorkflowContextManager.CHECKPOINT_DEPENDENCIES[nodeId] ?? []
    const relevant: WorkflowCheckpoint[] = []

    for (const depNodeId of dependencies) {
      const checkpoint = this.getCheckpointForNode(depNodeId, allCheckpoints)
      if (checkpoint) {
        relevant.push(checkpoint)
      }
    }

    if (allCheckpoints.latestCheckpoint) {
      relevant.push(allCheckpoints.latestCheckpoint)
    }

    return relevant
  }

  private getCheckpointForNode(
    nodeId: WorkflowNodeId,
    checkpoints: Omit<ConsistentContext, 'versionConsistent' | 'versionIssues'>,
  ): WorkflowCheckpoint | null {
    switch (nodeId) {
      case 'A': return checkpoints.outlineCheckpoint
      case 'C': return checkpoints.characterCheckpoint
      case 'D': return checkpoints.volumeCheckpoint
      case 'E': return checkpoints.chapterCheckpoint
      default: return checkpoints.latestCheckpoint
    }
  }

  private getLatestStableCheckpoint(instanceId: number): WorkflowCheckpoint | null {
    const row = this.db.prepare(`
      SELECT * FROM workflow_checkpoints
      WHERE instance_id = ? AND stable = 1
      ORDER BY id DESC
      LIMIT 1
    `).get(instanceId) as any

    if (!row) return null

    return {
      id: row.id,
      nodeId: row.node_id,
      stable: !!row.stable,
      version: row.version ?? 1,
      artifact: JSON.parse(row.snapshot_json),
      inputSnapshot: {},
      contextSnapshot: JSON.parse(row.loop_context_json),
      createdAt: row.created_at,
    }
  }

  private getLatestStableCheckpointForNode(instanceId: number, nodeId: WorkflowNodeId): WorkflowCheckpoint | null {
    const row = this.db.prepare(`
      SELECT * FROM workflow_checkpoints
      WHERE instance_id = ? AND node_id = ? AND stable = 1
      ORDER BY id DESC
      LIMIT 1
    `).get(instanceId, nodeId) as any

    if (!row) return null

    return {
      id: row.id,
      nodeId: row.node_id,
      stable: !!row.stable,
      version: row.version ?? 1,
      artifact: JSON.parse(row.snapshot_json),
      inputSnapshot: {},
      contextSnapshot: JSON.parse(row.loop_context_json),
      createdAt: row.created_at,
    }
  }
}
