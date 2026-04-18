import { Database } from 'bun:sqlite'
import type { WorkflowCheckpoint, WorkflowInstance, WorkflowNodeId, WorkflowAttemptInput, JudgeDecision, WorkflowRuntimeContext } from './runtime.js'

export class WorkflowInstanceRepository {
  constructor(public readonly db: Database) {}

  ensureTables(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_instances (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL UNIQUE,
        definition_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        status TEXT NOT NULL,
        current_node_id TEXT NOT NULL,
        current_loop_stack_json TEXT NOT NULL,
        workflow_context_json TEXT NOT NULL,
        current_checkpoint_id INTEGER,
        last_judge_decision_json TEXT,
        last_reason TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `)

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_node_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        instance_id INTEGER NOT NULL,
        node_id TEXT NOT NULL,
        attempt_no INTEGER NOT NULL,
        agent_name TEXT NOT NULL,
        input_json TEXT NOT NULL,
        output_json TEXT,
        judge_json TEXT,
        status TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        completed_at INTEGER,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (instance_id) REFERENCES workflow_instances(id) ON DELETE CASCADE
      );
    `)

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_checkpoints (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        instance_id INTEGER NOT NULL,
        node_id TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        snapshot_json TEXT NOT NULL,
        loop_context_json TEXT NOT NULL,
        stable INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (instance_id) REFERENCES workflow_instances(id) ON DELETE CASCADE
      );
    `)

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workflow_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        instance_id INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (instance_id) REFERENCES workflow_instances(id) ON DELETE CASCADE
      );
    `)
  }

  createInstance(projectId: number, definitionId: string, version: number, entryNodeId: WorkflowNodeId, workflowContext: WorkflowRuntimeContext): WorkflowInstance {
    this.ensureTables()

    const now = Date.now()
    this.db.prepare(`
      INSERT INTO workflow_instances (
        project_id, definition_id, version, status, current_node_id,
        current_loop_stack_json, workflow_context_json, current_checkpoint_id, last_judge_decision_json,
        last_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      projectId,
      definitionId,
      version,
      'running',
      entryNodeId,
      JSON.stringify([]),
      JSON.stringify(workflowContext),
      null,
      null,
      null,
      now,
      now
    )

    return this.getInstanceByProjectId(projectId)!
  }

  getInstanceByProjectId(projectId: number): WorkflowInstance | null {
    this.ensureTables()
    const row = this.db.prepare(`
      SELECT * FROM workflow_instances WHERE project_id = ? LIMIT 1
    `).get(projectId) as any

    if (!row) return null
    return this.mapInstance(row)
  }

  getInstanceById(instanceId: number): WorkflowInstance | null {
    this.ensureTables()
    const row = this.db.prepare('SELECT * FROM workflow_instances WHERE id = ?').get(instanceId) as any
    if (!row) return null
    return this.mapInstance(row)
  }

  updateInstance(instanceId: number, patch: Partial<Omit<WorkflowInstance, 'id' | 'projectId'>> & { lastJudgeDecision?: JudgeDecision | null; currentLoopStack?: Array<{ loopId: string; iteration: number }> }): void {
    this.ensureTables()
    const current = this.getInstanceById(instanceId)
    if (!current) {
      throw new Error(`Workflow instance ${instanceId} not found`)
    }

    const next = {
      ...current,
      ...patch,
      updatedAt: Date.now(),
      currentLoopStack: patch.currentLoopStack ?? current.currentLoopStack,
      lastJudgeDecision: Object.prototype.hasOwnProperty.call(patch, 'lastJudgeDecision') ? patch.lastJudgeDecision ?? null : current.lastJudgeDecision,
      workflowContext: patch.workflowContext ?? current.workflowContext,
    }

    this.db.prepare(`
      UPDATE workflow_instances
      SET definition_id = ?, version = ?, status = ?, current_node_id = ?, current_loop_stack_json = ?, workflow_context_json = ?, current_checkpoint_id = ?, last_judge_decision_json = ?, last_reason = ?, updated_at = ?
      WHERE id = ?
    `).run(
      next.definitionId,
      next.version,
      next.status,
      next.currentNodeId,
      JSON.stringify(next.currentLoopStack),
      JSON.stringify(next.workflowContext),
      next.currentCheckpointId,
      next.lastJudgeDecision ? JSON.stringify(next.lastJudgeDecision) : null,
      next.lastReason,
      next.updatedAt,
      instanceId
    )
  }

  createNodeRun(instanceId: number, run: WorkflowAttemptInput): number {
    this.ensureTables()
    const now = Date.now()
    const result = this.db.prepare(`
      INSERT INTO workflow_node_runs (
        instance_id, node_id, attempt_no, agent_name, input_json, output_json,
        judge_json, status, started_at, completed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      instanceId,
      run.nodeId,
      run.attemptNo,
      run.agentName,
      JSON.stringify(run.input),
      run.output ? JSON.stringify(run.output) : null,
      run.judgeDecision ? JSON.stringify(run.judgeDecision) : null,
      run.status,
      run.startedAt,
      run.completedAt || null,
      now
    )

    return Number(result.lastInsertRowid)
  }

  createCheckpoint(instanceId: number, checkpoint: Omit<WorkflowCheckpoint, 'id' | 'version'>): WorkflowCheckpoint {
    this.ensureTables()
    const now = Date.now()
    const snapshotJson = JSON.stringify(checkpoint.artifact === undefined ? null : checkpoint.artifact)
    const loopContextJson = JSON.stringify(checkpoint.contextSnapshot ?? {})

    // Auto-increment version based on latest checkpoint for this instance
    const latestVersionRow = this.db.prepare(`
      SELECT COALESCE(MAX(version), 0) as max_version FROM workflow_checkpoints WHERE instance_id = ?
    `).get(instanceId) as { max_version: number }
    const nextVersion = (latestVersionRow?.max_version ?? 0) + 1

    const result = this.db.prepare(`
      INSERT INTO workflow_checkpoints (
        instance_id, node_id, version, snapshot_json, loop_context_json, stable, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      instanceId,
      checkpoint.nodeId,
      nextVersion,
      snapshotJson,
      loopContextJson,
      checkpoint.stable ? 1 : 0,
      now
    )

    return {
      id: Number(result.lastInsertRowid),
      ...checkpoint,
      version: nextVersion,
      createdAt: now
    }
  }

  getLatestStableCheckpoint(instanceId: number): WorkflowCheckpoint | null {
    this.ensureTables()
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
      createdAt: row.created_at
    }
  }

  getLatestStableCheckpointForNode(instanceId: number, nodeId: WorkflowNodeId): WorkflowCheckpoint | null {
    this.ensureTables()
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
      createdAt: row.created_at
    }
  }

  getCheckpointById(instanceId: number, checkpointId: number): WorkflowCheckpoint | null {
    this.ensureTables()
    const row = this.db.prepare(`
      SELECT * FROM workflow_checkpoints
      WHERE instance_id = ? AND id = ?
      LIMIT 1
    `).get(instanceId, checkpointId) as any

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

  validateVersionConsistency(instanceId: number, checkpointIds: number[]): { consistent: boolean; issues: string[]; versions: number[] } {
    this.ensureTables()

    if (checkpointIds.length === 0) {
      return { consistent: true, issues: [], versions: [] }
    }

    const issues: string[] = []
    const versions: number[] = []

    for (const checkpointId of checkpointIds) {
      const checkpoint = this.getCheckpointById(instanceId, checkpointId)
      if (!checkpoint) {
        issues.push(`检查点 ID ${checkpointId} 不存在`)
        continue
      }
      versions.push(checkpoint.version)
    }

    if (versions.length === 0) {
      return { consistent: false, issues, versions: [] }
    }

    // Check if all versions are the same
    const uniqueVersions = new Set(versions)
    if (uniqueVersions.size > 1) {
      const versionRange = `${Math.min(...versions)}-${Math.max(...versions)}`
      issues.push(
        `检查点版本不一致（版本范围: ${versionRange}），可能存在分支执行`,
      )
    }

    return {
      consistent: issues.length === 0,
      issues,
      versions,
    }
  }

  updateProjectStatus(projectId: number, status: string): void {
    this.db.prepare('UPDATE novel_projects SET status = ?, updated_at = ? WHERE id = ?').run(status, Date.now(), projectId)
  }

  /**
   * 事务性更新实例和项目状态，确保一致性
   */
  updateInstanceAndProjectStatus(instanceId: number, projectId: number, status: string, now: number = Date.now()): void {
    const tx = this.db.transaction(() => {
      this.db.prepare('UPDATE workflow_instances SET status = ?, updated_at = ? WHERE id = ?').run(status, now, instanceId)
      this.db.prepare('UPDATE novel_projects SET status = ?, updated_at = ? WHERE id = ?').run(status, now, projectId)
    })
    tx()
  }

  private mapInstance(row: any): WorkflowInstance {
    return {
      id: row.id,
      projectId: row.project_id,
      definitionId: row.definition_id,
      version: row.version,
      status: row.status,
      currentNodeId: row.current_node_id,
      currentLoopStack: JSON.parse(row.current_loop_stack_json || '[]'),
      workflowContext: JSON.parse(row.workflow_context_json),
      currentCheckpointId: row.current_checkpoint_id,
      lastJudgeDecision: row.last_judge_decision_json ? JSON.parse(row.last_judge_decision_json) : null,
      lastReason: row.last_reason,
      updatedAt: row.updated_at,
    }
  }
}
